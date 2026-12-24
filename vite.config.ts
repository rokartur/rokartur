import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import { discordEmbed, projectList } from "./src/crawlers.ts";

export default defineConfig({
  fmt: {},
  lint: {
    plugins: ["react", "typescript", "oxc"],
    rules: {
      "react/rules-of-hooks": "error",
      "react/only-export-components": ["warn", { allowConstantExport: true }],
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
  },
  plugins: lazyPlugins(() => [
    react(),
    tailwindcss(),
    {
      name: "html-for-crawlers",
      transformIndexHtml: (html) => ({
        html: html.replace("<!-- projects -->", () => projectList),
        tags: [
          {
            tag: "script",
            attrs: { id: "discord:component-embed", type: "application/json" },
            children: JSON.stringify(discordEmbed),
            injectTo: "head",
          },
        ],
      }),
    },
  ]),
});
