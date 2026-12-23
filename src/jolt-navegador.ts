import iniciar from 'jolt-physics/wasm';
import enderecoWasm from 'jolt-physics/jolt-physics.wasm.wasm?url';
import type { Jolt } from './fisica/jolt';

/** Carrega o .wasm pelo endereço que o Vite gerou, relativo à página (funciona em subpasta). */
export const carregarJolt = (): Promise<Jolt> => iniciar({ locateFile: () => enderecoWasm }) as Promise<Jolt>;
