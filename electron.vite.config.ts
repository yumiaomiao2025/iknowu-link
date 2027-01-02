import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

export default defineConfig({
  main: {
    build: {
      minify: "esbuild",
      sourcemap: false,
    },
  },
  preload: {
    build: {
      minify: "esbuild",
      sourcemap: false,
      rollupOptions: {
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs",
        },
      },
    },
  },
  renderer: {
    plugins: [react()],
    build: {
      minify: "esbuild",
      cssMinify: true,
      sourcemap: false,
      target: "es2022",
    },
  },
});
