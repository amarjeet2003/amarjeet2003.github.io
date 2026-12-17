import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        target: 'es2020',
        // three.js ships as its own lazy chunk for the hero, so it is expected to be large
        chunkSizeWarningLimit: 700,
    },
});
