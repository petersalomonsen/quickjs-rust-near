#!/bin/bash
# Build prebuilt/libquickjsnear.a: QuickJS, libjseval.c and what they need from the
# emscripten libraries, in one library. With the `prebuilt` feature, ../build.rs links it
# instead of compiling QuickJS, so that contracts elsewhere can depend on this crate without
# having emscripten or the QuickJS sources.
#
# When QuickJS, libjseval.c or the emscripten version changes, commit the one built by the
# "Prebuilt QuickJS library" job in ../.github/workflows/main.yml, which has the emscripten
# version. That job also checks that the committed library is what the sources give.
set -euo pipefail

cd "$(dirname "$0")"
QUICKJS_OPT="${QUICKJS_OPT:--Oz}" ./build.sh

if [ -d ../quickjs-2026-06-04 ]; then
    QUICKJS_ROOT=../quickjs-2026-06-04
else
    QUICKJS_ROOT=quickjs-2026-06-04
fi

if ! command -v emcc > /dev/null; then
    set +u
    if [ -f ../emsdk/emsdk_env.sh ]; then source ../emsdk/emsdk_env.sh; else source emsdk/emsdk_env.sh; fi
    set -u
fi

embuilder build libemmalloc libcompiler_rt libstandalonewasm libc

LLVM=$(em-config LLVM_ROOT)
LIBRARIES=$(em-config CACHE)/sysroot/lib/wasm32-emscripten
WORK=$(mktemp -d)

# Only the parts of the libraries that are needed, and without debug information
"$LLVM/wasm-ld" -r --strip-debug -o "$WORK/quickjsnear.o" \
    --whole-archive libjseval.a --no-whole-archive "$QUICKJS_ROOT/libquickjs.a" \
    -L"$LIBRARIES" -lemmalloc -lcompiler_rt -lstandalonewasm -lc

mkdir -p prebuilt
rm -f prebuilt/libquickjsnear.a
emar rcsD prebuilt/libquickjsnear.a "$WORK/quickjsnear.o"
rm "$WORK/quickjsnear.o"
rmdir "$WORK"

emcc --version | head -1 > prebuilt/emscripten-version.txt
ls -l prebuilt/libquickjsnear.a
