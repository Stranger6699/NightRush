import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  root: 'src',
  base: './',
  publicDir: '../public',
  plugins: [vue()],
  build: {
    target: 'es2022',
    outDir: '../dist',
    emptyOutDir: true,
    // The offline renderer loads the whole Three.js vendor chunk during shader warmup.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          vue: ['vue'],
          icons: ['@lucide/vue'],
          simulation: ['src/game/race.ts'],
          audio: ['src/audio/index.ts'],
          effects: ['src/graphics/effects.ts'],
        },
      },
    },
  },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
})
