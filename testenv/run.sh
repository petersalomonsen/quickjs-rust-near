#!/bin/bash
# Runs unit tests that are compiled to WebAssembly.
# near-sdk imports the host functions from the module "env", and ./src/testenv.rs exports
# them from the same file. Merging it under the name "env" connects the two.
set -e
MERGED=$(mktemp)
trap 'rm -f "$MERGED"' EXIT
wasm-merge -g --all-features "$1" env -o "$MERGED"
shift
wasmtime "$MERGED" "$@"
