Rust WebAssembly smart contracts for NEAR with Javascript runtime
================================================================

This project shows compiling and embedding [QuickJS](https://bellard.org/quickjs/) with https://github.com/near/near-sdk-rs for being able to execute custom JavaScript code inside a smart contract written in Rust. It contains examples of standard contracts like NFT and Fungible token, with JavaScript customization layers on top. There are also examples of a [web4](https://github.com/vgrichina/web4) contract.

Check out the youtube playlist with videos showing the project:

https://www.youtube.com/watch?v=JBZEr__pid0&list=PLv5wm4YuO4IwVNrSsYxeqKrtQZYRML03Z

The project [won an honorable mention](https://devpost.com/software/jsinrust-nearopenai) in the Native Track of the [REDACTED] Hackathon.

Also check out the [end-to-end](#end-to-end-tests-using-near-workspaces) tests for how to use the contracts from this project.

# Purpose / NEAR ecosystem impact

The purpose of the project is to provide an example and starting point for adding the Javascript layer in Rust smart contracts. Being able to execute custom Javascript code makes it possible to configure behaviour of Rust smart contracts in a dynamic way through code, and not just JSON configuration. My own motivation was to run Javascript music code inside a smart contract ( see the [WebAssembly Music](https://github.com/petersalomonsen/javascriptmusic) project), and then I also saw this [tweet](https://x.com/ilblackdragon/status/1561368373618941954) that the combination of Javascript and Rust WebAssembly was needed for other projects in the NEAR ecosystem too.

Since this project has examples for various Rust standard smart contracts on NEAR, the desired impact for projects in the NEAR ecosystem is to use these in their smart contract implementations. The combination of a customizable javascript layer on top of a rock solid Rust smart contract aims to provide flexibility without sacrificing robustness. The project also shows you how to use testing framework to ensure full End to End tests of the use cases. An example of this is the [Fungible Token contract with usage credits](./examples/fungibletoken/README.md#usage-credits), where users buy tokens and authorise the contract account to charge them for usage.

# Devcontainer / github actions

All the pre-requisities for getting the project up and running can be found in the [.devcontainer](./.devcontainer) folder, which will be automaticall set up if using a github codespace.

The github actions also shows how to build and run all the examples.

# Architecture / structure

QuickJS is built with [Emscripten](https://emscripten.org/) to a static library. Another C library, which can be found in the [quickjslib](./quickjslib/) folder, is providing a simplified interface to QuickJS, which is then linked to the Rust code along with other relevant static libraries from the Emscripten distribution ( such as the C standard library, allocator, WASI etc. ).

`near-sdk` only uses the host functions of the blockchain when `--cfg near` is set. [`cargo near build`](https://github.com/near/cargo-near) sets it, and in this repository it is set in [.cargo/config.toml](./.cargo/config.toml), since the build scripts call `cargo build` directly. If you use this library from another project and build with plain `cargo`, set it there too. Do not set the `RUSTFLAGS` environment variable, since it replaces what is in `.cargo/config.toml`.

See the entire build process in [build.rs](./build.rs).

In the Rust part, there are contract implementations exposing functions for submitting JavaScript code. Both in the internal bytecode format of QuickJS, and pure JS source code.

# Pure functions: JavaScript that decides, Rust that enforces

A contract can let a script decide something without giving it any access to the contract. `compile_pure_function` and `call_pure_function` in [jslib.rs](./src/jslib.rs) run one JavaScript function with JSON as input and JSON as output:

```rust
// When the script is stored
let bytecode = jslib::compile_pure_function(script, "policy");

// When a decision is needed
let requirements = jslib::call_pure_function(&bytecode, &proposal_json)?;
```

```js
function policy(proposal) {
  if (proposal.kind === "transfer" && proposal.amount_near <= 100) {
    return { approvals: ["key", "identity"], delay_days: 0 };
  }
  return { approvals: ["key", "identity"], delay_days: 7 };
}
```

The script gets none of the NEAR host functions that `run_js` provides. It cannot read or write state, see the caller or the deposit, return a value from the contract call, or create promises. It can only read its input and write to the log with `print`. Every call starts from a fresh JavaScript runtime, so one call cannot affect the next. A function that throws, is missing or returns nothing gives an `Err` with the message.

This is meant for rules that should be changeable without redeploying the contract, such as a signing policy, while the Rust code keeps control of what the result is allowed to do. The function must be synchronous.

The contract has to check the result before acting on it, and treat an `Err`, or a result it does not recognize, as a refusal. It should also compile the script itself rather than accept bytecode, since QuickJS does not check that bytecode is safe to run.

# Verifiable builds, and using the crate from other projects

With the `pinned-emscripten` feature, the build downloads the emscripten and QuickJS versions given in [build-pinned.sh](./quickjslib/build-pinned.sh), checks their checksums, and compiles QuickJS from source. It does not use an installed emscripten, and works in the docker images for verifiable builds of NEAR contracts. This way anyone can rebuild a contract from source and compare it with the one on chain:

```bash
cargo near build reproducible-wasm
```

Contracts in other repositories can depend on the crate in the same way:

```toml
quickjs-rust-near = { git = "https://github.com/petersalomonsen/quickjs-rust-near", rev = "<commit>", features = ["library", "pinned-emscripten"] }
```

The emscripten download is about 300 MB. A build on a Mac can differ slightly from the one in docker, so use the one in docker for contracts that others should verify.

# quickjs-wasm: standalone JavaScript sandbox on npm

The QuickJS WebAssembly wrapper in [quickjslib](./quickjslib/) is also published on its own as [`quickjs-wasm`](https://www.npmjs.com/package/quickjs-wasm), for running untrusted JavaScript in an isolated sandbox in the browser or in Node - without any NEAR smart contract involved. The guest has no access to the host page or process: no `fetch`, no DOM, no filesystem, only the host functions you explicitly expose.

```bash
npm install quickjs-wasm
```

```javascript
import { createQuickJS } from "quickjs-wasm";

// one sandbox per untrusted script - run it, take the result, drop the instance
const quickjs = await createQuickJS();
quickjs.setMemoryLimit(12 * 1024 * 1024);

// third parameter is a timeout in milliseconds, so runaway code cannot hang the host
const result = quickjs.evalSource("40 + 2;", "<evalsource>", 1000);
```

It is built for short-lived, single-use JavaScript environments rather than as a long-lived engine shared by many scripts: there is no disposal API, and memory is reclaimed when the instance is dropped. That is also what gives each untrusted script a guaranteed clean slate, and it is how both users of the library work - NEAR instantiates the contract wasm per call, and WebAssembly Music creates a sandbox per song compilation. See [Intended use: one sandbox per execution](./quickjslib/README.md#intended-use-one-sandbox-per-execution).

See the [package README](./quickjslib/README.md) for the full API: compiling to bytecode, calling into modules, the async host function contract (`env.callHostAsync`), and the limits API. The [WebAssembly Music](https://github.com/petersalomonsen/javascriptmusic) project uses it to sandbox user submitted song scripts.

Releases are built and published from [this workflow](./.github/workflows/release-quickjs-wasm.yml) by pushing a `quickjs-wasm-v*` tag. The wasm build is reproducible ( pinned QuickJS and emsdk versions, verified byte-identical in CI ), and packages are published with [npm provenance](https://docs.npmjs.com/generating-provenance-statements) through trusted publishing.

# Unit tests running in WebAssembly

While it's common and more straightforward for NEAR smart contracts and many other Rust WebAssembly projects, to have their unit tests compiled to the native platform, this project runs the unit test in a WebAssembly runtime. The reason for this is because of the static libraries compiled from C, which are already targeting Wasm. One limitation when running tests inside the Wasm runtime is that you cannot catch panics, and so testing the error messages has to be done in the end-2-end tests

# End-to-end tests using near-workspaces

In the [e2e](./e2e/) folder and also within the [examples](./examples/) folders there are test files that demonstrates deployment and interaction with the contract using [near-workspaces-js](https://github.com/near/near-workspaces-js). All these tests are being run as part of the github actions pipeline, but you can also look at this for examples on how to use the contracts produced in this project.

# Local JS test environment

A simple mocking of NEAR interfaces for simulation of a smart contract directly in NodeJS or in the browser can be found in [localjstestenv](./localjstestenv/README.md).

# Example contracts

- [NFT](./examples/nft/README.md) - The standard NFT contract, customizable with JavaScript
- [Fungible Token](./examples/fungibletoken/README.md) - The standard FT contract, customizable with JavaScript
- [Minimum Web4](./examples/minimumweb4/README.md) - Implement the web4 interface in JavaScript to serve a website from the smart contract
- "[PureJS](./examples/purejs/README.md)" - Precompile the JS bytecode into the contract, and provide direct exports to the JS functions.
- [Web4 and a WebAssembly Music showcase](./web4/README.md) - JavaScript from WebAssembly Music running in the smart contract
- [Web4 factory](./factory/README.md) - Create a new account with the Minimum Web4 contract in one transaction

# Projects using this

- [WebAssembly Music](https://github.com/petersalomonsen/javascriptmusic) - runs music code in smart contracts, and song scripts in the `quickjs-wasm` sandbox
- [Ariz credits](https://github.com/arizas/arizcredits) - the Fungible Token contract at `arizcredits.near`, for paying for usage of Ariz Portfolio

# Past projects

- [AI proxy](./examples/aiproxy/README.md) - paid for an AI chat with fungible tokens. Retired, but the source code is still available
