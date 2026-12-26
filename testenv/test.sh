#!/bin/bash
set -e

# testenv/run.sh, which is set as the runner in .cargo/config.toml, runs the tests in wasmtime
cargo test --target=wasm32-wasip1 --lib
