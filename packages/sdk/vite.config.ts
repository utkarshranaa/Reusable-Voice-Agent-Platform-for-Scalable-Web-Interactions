import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  build: {
    lib: {
      entry: './src/index.ts',
      name: 'VoiceAgent',
      fileName: 'voice-agent',
      formats: ['es', 'umd'],
    },
    rollupOptions: {
      output: {
        globals: {
          // No external dependencies for browser SDK
        },
      },
    },
    target: 'esnext',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
      },
    },
  },
  plugins: [
    dts({
      insertTypesEntry: true,
    }),
  ],
});
