import { globSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import * as openApi from "./server/openapi-bundle.js";

// Local development has no /api/docs function, so bundle the contract here.
function bundledOpenApi(): Plugin {
  const id = "virtual:saais-openapi";
  const resolvedId = `\0${id}`;
  const contractDir = path.resolve(import.meta.dirname, "contract");
  let serve = false;
  return {
    name: "saais-bundled-openapi",
    configResolved(config) {
      serve = config.command === "serve" && config.isProduction === false;
    },
    resolveId(source) {
      if (source === id) return resolvedId;
    },
    async load(source) {
      if (source !== resolvedId) return;
      if (!serve) return 'export default "";';
      for (const filename of globSync("**/*.yaml", { cwd: contractDir })) {
        this.addWatchFile(path.join(contractDir, filename));
      }
      openApi.clearBundledOpenApiCache();
      const yaml = await openApi.loadBundledOpenApiYaml(
        path.join(contractDir, "openapi.yaml"),
      );
      return `export default ${JSON.stringify(yaml)};`;
    },
    handleHotUpdate({ file, server, modules }) {
      const relativePath = path.relative(contractDir, file);
      if (
        path.isAbsolute(relativePath) ||
        relativePath.startsWith("..") ||
        !relativePath.endsWith(".yaml")
      )
        return;
      const bundle = server.moduleGraph.getModuleById(resolvedId);
      if (bundle && !modules.includes(bundle)) return [...modules, bundle];
    },
  };
}

function deployedRevision(): Plugin {
  return {
    name: "saais-deployed-revision",
    apply: "build",
    transformIndexHtml() {
      const sha = process.env.VITE_VERCEL_GIT_COMMIT_SHA;
      if (!sha || !/^[a-f0-9]{40}$/.test(sha)) return;
      return [
        {
          tag: "meta",
          attrs: { name: "saais-revision", content: sha },
          injectTo: "head",
        },
      ];
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [bundledOpenApi(), deployedRevision(), react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
    // Unbounded workers (plus coverage) starve Radix-heavy jsdom tests and cause
    // spurious timeouts, on many-core CI runners and slower laptops alike.
    maxWorkers: process.env.CI ? 4 : "50%",
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
