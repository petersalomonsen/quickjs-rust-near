# Factory contracts

This folder contains factory contracts that help creating new accounts and deploy the example contracts.

## Web4 factory

[minimumweb4](./minimumweb4/) is deployed to `web4factory.near`. Its only function is `create`, which takes a `new_account_id` and a `full_access_key`, and 9 NEAR to cover the storage of the new account. In one transaction it:

1. creates the top level account, for example `mysite.near`, through the `near` contract
2. deploys the [Minimum Web4](../examples/minimumweb4/README.md) contract to it

The key gets full access to the new account, and is used for posting the JavaScript that serves the website at `mysite.near.page`. There is no website at `web4factory.near.page`.

Because the contract is too big to be passed along when creating the account, the account is first created with a [tiny contract](./min_self_upgrade_contract.wat) that can only replace itself.

The [test](./e2e/factory.test.js) runs in a local sandbox, both with the factory that is deployed to `web4factory.near` on mainnet right now, and with the one built from this folder. The `near` contract is the one on mainnet. Run it with `yarn test-factory-e2e`.
