#!/bin/bash
# Build QuickJS, libjseval.c and nearsystem.c from source, with everything that affects the result fixed:
# used by ../build.rs with the `pinned-emscripten` feature.
#
# It needs only bash, curl, tar and xz, so that it works in the docker images for verifiable
# builds of NEAR contracts. Those have no emscripten, and emcc needs python, which they do not
# have either. Emcc is a wrapper around clang, so this calls the clang in the emscripten
# release, with the options that emcc gives it.
#
# usage: build-pinned.sh <output folder>
set -euo pipefail

QUICKJS_VERSION=2026-06-04
QUICKJS_SHA256=b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a

# Emscripten 5.0.7. From emscripten-releases-tags.json in https://github.com/emscripten-core/emsdk
EMSCRIPTEN_RELEASE=6cd98e86d7749ff98b82b7f2ae78eb4f01942788
case "$(uname -s)-$(uname -m)" in
Linux-x86_64)
    EMSCRIPTEN_FILE=linux/$EMSCRIPTEN_RELEASE/wasm-binaries.tar.xz
    EMSCRIPTEN_SHA256=f96cc4df9263e386d70ad37c731959886cb2a7e983b7a68bdc9ccf32402be1bd
    ;;
Darwin-arm64)
    EMSCRIPTEN_FILE=mac/$EMSCRIPTEN_RELEASE/wasm-binaries-arm64.tar.xz
    EMSCRIPTEN_SHA256=37554ed4c36abb1c802aa280f2c1ef9702e19e832a66c2fe6d940b65a2049b2c
    ;;
*)
    echo "No emscripten release is set for $(uname -s) $(uname -m) in build-pinned.sh" >&2
    exit 1
    ;;
esac

SOURCE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
cd "$1"

# download <url> <sha256> <files to unpack...>
download() {
    local url=$1 sha256=$2 actual
    shift 2
    echo "Downloading $url"
    curl --proto '=https' -fsSL --retry 5 -o download.tar.xz "$url"
    if command -v sha256sum > /dev/null; then
        actual=$(sha256sum download.tar.xz)
    else
        actual=$(shasum -a 256 download.tar.xz)
    fi
    if [ "${actual%% *}" != "$sha256" ]; then
        echo "Wrong checksum of $url: ${actual%% *}, expected $sha256" >&2
        rm download.tar.xz
        exit 1
    fi
    # -m: do not restore timestamps. That is not allowed in a folder that docker shares from a Mac,
    # which is where `near contract verify` builds.
    tar -xmJf download.tar.xz "$@"
    rm download.tar.xz
}

SYSROOT=install/emscripten/cache/sysroot
LIBRARIES=$SYSROOT/lib/wasm32-emscripten

if [ ! -f downloaded ]; then
    download "https://bellard.org/quickjs/quickjs-$QUICKJS_VERSION.tar.xz" \
        "$QUICKJS_SHA256" "quickjs-$QUICKJS_VERSION"
    # Only the parts that are needed, about 150 MB of more than 1 GB
    download "https://storage.googleapis.com/webassembly/emscripten-releases-builds/$EMSCRIPTEN_FILE" \
        "$EMSCRIPTEN_SHA256" \
        install/bin/clang install/bin/clang-23 install/bin/llvm-ar \
        install/lib/clang/23/include \
        $SYSROOT/include \
        $LIBRARIES/libc.a $LIBRARIES/libcompiler_rt.a \
        $LIBRARIES/libemmalloc.a $LIBRARIES/libstandalonewasm.a
    touch downloaded
fi

ROOT=$(pwd)

# Paths are relative, so that the folder of the build does not end up in the result
compile() {
    "$ROOT/install/bin/clang" -target wasm32-unknown-emscripten -fignore-exceptions \
        -mllvm -combiner-global-alias-analysis=false \
        -mllvm -enable-emscripten-sjlj \
        -mllvm -disable-lsr \
        --sysroot="$ROOT/$SYSROOT" \
        -Xclang -iwithsysroot/include/fakesdl -Xclang -iwithsysroot/include/compat \
        -w -Oz "$@"
}

mkdir -p lib
rm -f lib/*

cd "quickjs-$QUICKJS_VERSION"
for name in quickjs dtoa libregexp libunicode cutils; do
    # The options of the QuickJS Makefile
    compile -funsigned-char -fwrapv -D_GNU_SOURCE "-DCONFIG_VERSION=\"$QUICKJS_VERSION\"" \
        -c "$name.c" -o "$name.o" &
done
cp "$SOURCE/libjseval.c" "$SOURCE/nearsystem.c" .
compile -c libjseval.c -o libjseval.o &
compile -c nearsystem.c -o nearsystem.o &
wait

# wait does not tell if one of them failed, but then its file is missing
"$ROOT/install/bin/llvm-ar" rcsD "$ROOT/lib/libquickjs.a" \
    quickjs.o dtoa.o libregexp.o libunicode.o cutils.o
"$ROOT/install/bin/llvm-ar" rcsD "$ROOT/lib/libjseval.a" libjseval.o
"$ROOT/install/bin/llvm-ar" rcsD "$ROOT/lib/libnearsystem.a" nearsystem.o
rm ./*.o

cd "$ROOT"
cp $LIBRARIES/*.a lib/
