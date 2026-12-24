# A customizable Fungible Token contract

This example contains the standard Fungible Token contract which you can read more about in https://docs.near.org/build/primitives/ft.

The added JavaScript engine makes it for example possible to add custom transfer functions.

The JavaScript functions can move tokens with `env.ft_transfer_internal`, store data with `env.set_data`, and be called with a function access key, without attaching a deposit. See the [e2e](./e2e/) folder for examples.

## Usage credits

[usage-credits.js](./e2e/usage-credits.js) lets users buy tokens with NEAR, and pay for usage of a service with them. Instead of signing every payment, the user sets a daily limit once, and the service charges what has been used, up to that limit.

```mermaid
sequenceDiagram
    participant User
    participant Contract
    participant Service

    User->>Contract: call_js_func(buy_tokens_for_near) with 0.5 NEAR
    Contract->>User: 3 tokens
    User->>Contract: call_js_func(authorize_deduction, {operator_account, max_amount_per_day})

    loop Once per day
        Service->>Contract: call_js_func(deduct, {deductions: [{user, amount}, ...]})
        Contract->>Contract: Transfer from each user, skip those it can't charge
        Contract->>Service: Result for each user
    end

    User->>Contract: call_js_func(revoke_deduction, {operator_account})
```

The service signs as the contract account, for which a function access key is sufficient. This is how [Ariz credits](https://github.com/arizas/arizcredits) works.

# Deploying and creating your token

Build the contract by running the script [build.sh](./build.sh).

Then you can deploy the contract, using [near-cli-rs](https://github.com/near/near-cli-rs), with the command below (replace with your own account and preferred signing method).

```bash
near contract deploy mytoken.testnet use-file out/fungible_token.wasm without-init-call network-config testnet sign-with-keychain send
```

To mint the Fungible Token you can call the `new` function on the contract. Here is an example:

```bash
near contract call-function as-transaction mytoken.testnet new json-args '{"owner_id": "mytoken.testnet", "total_supply": "999999999999", "metadata": { "spec": "ft-1.0.0","name": "My token","symbol": "MYTOKEN","decimals": 6}}' prepaid-gas '100.0 Tgas' attached-deposit '0 NEAR' sign-as mytoken.testnet network-config testnet sign-with-keychain send
```

# Posting Javascript to the contract

You can post your custom Javascript to the contract by calling the `post_javascript` function. You don't need a full access key to do this, a function access key owned by the contract account is sufficient. Here is an example posting the JavaScript file [usage-credits.js](./e2e/usage-credits.js).

```bash
near contract call-function as-transaction mytoken.testnet post_javascript json-args "$(jq -Rs '{javascript: .}' < e2e/usage-credits.js)" prepaid-gas '100.0 Tgas' attached-deposit '0 NEAR' sign-as mytoken.testnet network-config testnet sign-with-keychain send
```

# Interacting with the contract

## Preparing, transferring Fungible Tokens to the user account

Before an account can receive fungible tokens, it has to be registered with the contract. The user account can register itself.

```bash
near contract call-function as-transaction mytoken.testnet storage_deposit json-args '{"account_id": "user.testnet"}' prepaid-gas '100.0 Tgas' attached-deposit '0.01 near' sign-as user.testnet network-config testnet sign-with-keychain send
```

Now we can transfer 1,000,000,000 tokens to `user.testnet` using the following command:

```bash
near contract call-function as-transaction mytoken.testnet ft_transfer json-args '{"receiver_id": "user.testnet", "amount": "1000000000"}' prepaid-gas '100.0 Tgas' attached-deposit '1 yoctonear' sign-as mytoken.testnet network-config testnet sign-with-keychain send
```

And we can also see that the token balance for `user.testnet` is `1000000000` by running the following command:

```bash
near contract call-function as-read-only mytoken.testnet ft_balance_of json-args '{"account_id": "user.testnet"}' network-config testnet now
```

## Authorising and charging for usage

The user allows the contract account to charge up to 1,000,000 tokens per day:

```bash
near contract call-function as-transaction mytoken.testnet call_js_func json-args '{"function_name": "authorize_deduction", "operator_account": "mytoken.testnet", "max_amount_per_day": "1000000"}' prepaid-gas '100.0 Tgas' attached-deposit '0 NEAR' sign-as user.testnet network-config testnet sign-with-keychain send
```

The contract account can then charge the user, together with other users in the same call:

```bash
near contract call-function as-transaction mytoken.testnet call_js_func json-args '{"function_name": "deduct", "deductions": [{"user": "user.testnet", "amount": "2500", "description": "usage"}]}' prepaid-gas '300.0 Tgas' attached-deposit '0 NEAR' sign-as mytoken.testnet network-config testnet sign-with-keychain send
```

The result tells what happened to each entry:

```json
[{ "user": "user.testnet", "status": "deducted", "amount": "2500" }]
```

To see how much the user has authorised, and how much has been charged today:

```bash
near contract call-function as-read-only mytoken.testnet view_js_func json-args '{"function_name": "view_authorisation", "user": "user.testnet", "operator_account": "mytoken.testnet"}' network-config testnet now
```

The user can stop further charges at any time by calling `revoke_deduction` with the same `operator_account`.
