import { Sandbox, DEFAULT_PRIVATE_KEY, DEFAULT_PUBLIC_KEY } from "near-sandbox";
import { connect, keyStores, KeyPair } from "near-api-js";
import { before, after, test, describe } from "node:test";
import { expect } from "chai";
import { readFile } from "fs/promises";

const MAINNET_RPC =
  process.env.NEAR_RPC_URL || "https://rpc.mainnet.fastnear.com";
const NEAR = 10n ** 24n;
const GAS = 300_000_000_000_000n;
const ACCOUNTS = ["near", "web4factory.near", "user.near"];

/** The contract deployed on mainnet right now, so that we know if it breaks. */
async function fetchMainnetContract(account_id) {
  const response = await fetch(MAINNET_RPC, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "query",
      params: { request_type: "view_code", finality: "final", account_id },
    }),
  });
  const { result, error } = await response.json();
  if (!result)
    throw new Error(`No code for ${account_id}: ${JSON.stringify(error)}`);
  return Buffer.from(result.code_base64, "base64");
}

/**
 * Replaces the default genesis accounts, since the sandbox gives "near" a random
 * key there. "test.near" is the validator.
 */
function createGenesis() {
  const accounts = [
    { account_id: "test.near", amount: 1_000_000n, locked: 50_000_000n },
    ...ACCOUNTS.map((account_id) => ({
      account_id,
      amount: 1_000n,
      locked: 0n,
    })),
  ];
  return {
    total_supply: accounts
      .reduce((sum, { amount, locked }) => sum + (amount + locked) * NEAR, 0n)
      .toString(),
    records: accounts.flatMap(({ account_id, amount, locked }) => [
      {
        Account: {
          account_id,
          account: {
            amount: (amount * NEAR).toString(),
            locked: (locked * NEAR).toString(),
            code_hash: "11111111111111111111111111111111",
            storage_usage: 0,
            version: "V1",
          },
        },
      },
      {
        AccessKey: {
          account_id,
          public_key: DEFAULT_PUBLIC_KEY,
          access_key: { nonce: 0, permission: "FullAccess" },
        },
      },
    ]),
  };
}

const FACTORIES = {
  "deployed on mainnet": () => fetchMainnetContract("web4factory.near"),
  "built from this repository": () =>
    readFile(
      new URL(
        "../minimumweb4/target/wasm32-unknown-unknown/release/jsinrust_web4_factory.wasm",
        import.meta.url,
      ),
    ),
};

for (const [name, getFactoryWasm] of Object.entries(FACTORIES))
  describe(`web4factory.near ${name}`, () => {
    let sandbox, connection, keyStore;

    before(async () => {
      const [nearWasm, factoryWasm] = await Promise.all([
        fetchMainnetContract("near"),
        getFactoryWasm(),
      ]);

      // Has to be recent enough to run the "near" contract from mainnet
      sandbox = await Sandbox.start({
        version: "2.15.3",
        config: { additionalGenesis: createGenesis() },
      });

      keyStore = new keyStores.InMemoryKeyStore();
      for (const accountId of ACCOUNTS) {
        await keyStore.setKey(
          "sandbox",
          accountId,
          KeyPair.fromString(DEFAULT_PRIVATE_KEY),
        );
      }
      connection = await connect({
        networkId: "sandbox",
        nodeUrl: sandbox.rpcUrl,
        keyStore,
      });

      const near = await connection.account("near");
      await near.deployContract(nearWasm);
      await near.functionCall({
        contractId: "near",
        methodName: "new",
        args: {},
        gas: GAS,
      });
      const factory = await connection.account("web4factory.near");
      await factory.deployContract(factoryWasm);
    });

    after(() => sandbox?.tearDown());

    test("creates an account that serves a page from posted JavaScript", async () => {
      const user = await connection.account("user.near");
      const factory = await connection.account("web4factory.near");
      const newKey = KeyPair.fromRandom("ed25519");
      const balance = async (account) => BigInt((await account.state()).amount);
      const userBefore = await balance(user);
      const factoryBefore = await balance(factory);
      const { receipts_outcome } = await user.functionCall({
        contractId: "web4factory.near",
        methodName: "create",
        args: {
          new_account_id: "myweb4.near",
          full_access_key: newKey.getPublicKey().toString(),
        },
        gas: GAS,
        attachedDeposit: 9n * NEAR,
      });
      expect(
        receipts_outcome
          .map(({ outcome }) => outcome.status.Failure)
          .filter(Boolean),
      ).to.deep.equal([]);

      // The user pays for the new account, not the factory
      expect(userBefore - (await balance(user)) > 9n * NEAR).to.equal(true);
      expect((await balance(factory)) >= factoryBefore).to.equal(true);

      // The user gets full access to the new account
      await keyStore.setKey("sandbox", "myweb4.near", newKey);
      const web4 = await connection.account("myweb4.near");
      await web4.functionCall({
        contractId: "myweb4.near",
        methodName: "post_javascript",
        args: {
          javascript: `export function web4_get() {
          env.value_return(JSON.stringify({
            contentType: "text/html; charset=UTF-8",
            body: env.base64_encode("hello"),
          }));
        }`,
        },
        gas: GAS,
      });

      const { contentType, body } = await web4.viewFunction({
        contractId: "myweb4.near",
        methodName: "web4_get",
        args: { request: { path: "/" } },
      });
      expect(contentType).to.equal("text/html; charset=UTF-8");
      expect(Buffer.from(body, "base64").toString()).to.equal("hello");
    });
  });
