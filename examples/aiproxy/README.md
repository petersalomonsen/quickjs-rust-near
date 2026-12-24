# AI proxy (retired)

This was a web page and a proxy server for paying for an AI chat with fungible tokens. It ran on `arizcredits.near` until December 2026, and is no longer maintained.

The user deposited tokens when starting a conversation, the proxy forwarded the messages to an OpenAI compatible API while tracking the usage, and the user got the unspent tokens back when the conversation ended. The AI could also call tools for interacting with NEAR, for example creating an account with a website through the [web4 factory](../../factory/README.md).

The source code, with tests, is available at the tag [`aiproxy-final`](https://github.com/petersalomonsen/quickjs-rust-near/tree/aiproxy-final/examples/aiproxy).

For a maintained example of paying for usage with tokens, see [usage credits](../fungibletoken/README.md#usage-credits).
