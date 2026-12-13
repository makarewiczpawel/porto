declare module '*.wasm' {
  const module: WebAssembly.Module;
  export default module;
}

declare module 'argon2id/lib/setup.js' {
  type Loader = (importObject: WebAssembly.Imports) => Promise<{ instance: WebAssembly.Instance; module: WebAssembly.Module }>;
  type Compute = (params: {
    password: Uint8Array;
    salt: Uint8Array;
    parallelism: number;
    passes: number;
    memorySize: number;
    tagLength: number;
  }) => Uint8Array;
  export default function setupWasm(simd: Loader, noSimd: Loader): Promise<Compute>;
}
