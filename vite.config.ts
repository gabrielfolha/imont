import { defineConfig } from 'vite';

// base relativa: o jogo roda em https://<usuario>.github.io/<repo>/
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
