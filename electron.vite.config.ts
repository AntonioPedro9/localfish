import { resolve } from "node:path";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";

const sharedAlias = {
  "@shared": resolve(__dirname, "src/shared"),
};

const productionBuild = {
  minify: true,
};

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: sharedAlias },
    build: productionBuild,
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: sharedAlias },
    build: productionBuild,
  },
  renderer: {
    resolve: {
      alias: {
        ...sharedAlias,
        "@": resolve(__dirname, "src/renderer/src"),
      },
    },
    plugins: [react()],
    build: productionBuild,
  },
});
