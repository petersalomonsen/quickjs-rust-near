
import { prepareWASM } from './prepare-wasm.js';
import * as nearenv from './wasm-near-environment.js';

export async function getContractInstanceExports(wasmbinary) {
    const module = await WebAssembly.compile(await prepareWASM(wasmbinary));

    // As on chain, every call gets a new instance. Only what is stored in `nearenv` is kept.
    const exports = {};
    for (const { name, kind } of WebAssembly.Module.exports(module)) {
        if (kind !== 'function') continue;
        exports[name] = (...args) => {
            const memory = new WebAssembly.Memory({
                initial: 1024,
                maximum: 2048
            });
            nearenv.set_wasm_memory(memory);
            return new WebAssembly.Instance(module, { "env": nearenv }).exports[name](...args);
        };
    }

    return { nearenv, exports };
}
