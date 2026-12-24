import { Worker } from "near-workspaces";
import { before, after, test, describe } from "node:test";
import { expect } from "chai";
import { readFile } from "fs/promises";

const GAS = "300000000000000";
const HALF_NEAR = "500000000000000000000000";
const STORAGE_DEPOSIT = "10000000000000000000000";

const rejection = (promise) =>
  promise.then(
    () => expect.fail("expected the call to fail"),
    (error) => error.toString(),
  );

describe("Usage credits", { only: true }, () => {
  /** @type {Worker} */ let worker;
  /** @type {import('near-workspaces').NearAccount} */ let contract;

  before(async () => {
    worker = await Worker.init();
    contract = await worker.rootAccount.devDeploy("out/fungible_token.wasm");
    await contract.call(contract, "new_default_meta", {
      owner_id: contract.accountId,
      total_supply: "1000000000000",
    });
    await contract.call(
      contract,
      "post_javascript",
      {
        javascript: await readFile(
          new URL("usage-credits.js", import.meta.url),
          "utf8",
        ),
      },
      { gas: GAS },
    );
  });

  after(async () => {
    await worker.tearDown();
  });

  const callJs = (account, function_name, args = {}, options = {}) =>
    account.call(
      contract,
      "call_js_func",
      { function_name, ...args },
      { gas: GAS, ...options },
    );

  const buy = (account, attachedDeposit = HALF_NEAR) =>
    callJs(account, "buy_tokens_for_near", {}, { attachedDeposit });

  const authorize = (account, max_amount_per_day) =>
    callJs(account, "authorize_deduction", {
      operator_account: contract.accountId,
      max_amount_per_day,
    });

  const deduct = (...deductions) => callJs(contract, "deduct", { deductions });

  const view = (function_name, account) =>
    contract.view("view_js_func", {
      function_name,
      user: account.accountId,
      operator_account: contract.accountId,
    });

  const balance = (account) =>
    contract.view("ft_balance_of", { account_id: account.accountId });

  /** A registered account holding 3 000 000 bought token units */
  const createCustomer = async (name) => {
    const account = await worker.rootAccount.createSubAccount(name);
    await account.call(
      contract,
      "storage_deposit",
      { account_id: account.accountId, registration_only: true },
      { attachedDeposit: STORAGE_DEPOSIT },
    );
    await buy(account);
    return account;
  };

  test("sells tokens for exactly 0.5 NEAR", async () => {
    const buyer = await createCustomer("buyer");
    expect(await balance(buyer)).to.equal("3000000");

    expect(await rejection(buy(buyer, "1"))).to.contain("Must attach 0.5 NEAR");
    expect(await balance(buyer)).to.equal("3000000");
  });

  test("deducts a batch, and skips the entries it can't charge", async () => {
    const [charged, capped, poor] = await Promise.all(
      ["charged", "capped", "poor"].map(createCustomer),
    );
    await authorize(charged, "1000");
    await authorize(capped, "1000");
    await authorize(poor, "9000000");
    const treasury = BigInt(await balance(contract));

    expect(
      await deduct(
        { user: capped.accountId, amount: "1001" },
        { user: poor.accountId, amount: "3000001" },
        { user: "stranger.near", amount: "1" },
        { user: charged.accountId, amount: "-1" },
        { user: charged.accountId, amount: "abc" },
        { user: charged.accountId, amount: "250", description: "usage" },
      ),
    ).to.deep.equal([
      {
        user: capped.accountId,
        status: "skipped",
        reason: "daily cap exceeded",
      },
      {
        user: poor.accountId,
        status: "skipped",
        reason: "insufficient balance",
      },
      { user: "stranger.near", status: "skipped", reason: "no authorisation" },
      {
        user: charged.accountId,
        status: "skipped",
        reason: "non-positive amount",
      },
      { user: charged.accountId, status: "skipped", reason: "invalid amount" },
      { user: charged.accountId, status: "deducted", amount: "250" },
    ]);

    expect(await balance(charged)).to.equal("2999750");
    expect(await balance(capped)).to.equal("3000000");
    expect(await balance(poor)).to.equal("3000000");
    expect(BigInt(await balance(contract)) - treasury).to.equal(250n);
    expect(await view("view_spent_since_reset", charged)).to.equal("250");
    expect(await view("view_spent_since_reset", capped)).to.equal("0");
  });

  test("deducts once per day, also after authorising again", async () => {
    const user = await createCustomer("daily");
    await authorize(user, "1000");
    await deduct({ user: user.accountId, amount: "100" });
    await authorize(user, "2000");

    const [again] = await deduct({ user: user.accountId, amount: "100" });
    expect(again.reason).to.equal("already deducted today");
    expect(await balance(user)).to.equal("2999900");
    expect((await view("view_authorisation", user)).max_per_day).to.equal(
      "2000",
    );
  });

  test("only the contract account can deduct", async () => {
    const user = await createCustomer("target");
    await authorize(user, "1000");

    expect(
      await rejection(
        callJs(user, "deduct", {
          deductions: [{ user: user.accountId, amount: "1" }],
        }),
      ),
    ).to.contain("only the contract account may deduct");
    expect(await balance(user)).to.equal("3000000");
  });

  test("stops deducting when the authorisation is revoked", async () => {
    const user = await createCustomer("revoker");
    expect(await view("view_authorisation", user)).to.equal(null);
    await authorize(user, "1000");
    await callJs(user, "revoke_deduction", {
      operator_account: contract.accountId,
    });
    expect(await view("view_authorisation", user)).to.equal(null);

    const [result] = await deduct({ user: user.accountId, amount: "1" });
    expect(result.reason).to.equal("no authorisation");
    expect(await balance(user)).to.equal("3000000");
  });
});
