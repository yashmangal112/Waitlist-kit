import { defineConfig } from "tsup";

export default defineConfig([
  // Library: ESM + CJS + types. `waitlist-kit` (browser-safe) and `waitlist-kit/admin` (server-side).
  {
    entry: { index: "src/index.ts", admin: "src/admin.ts" },
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    target: "es2020",
  },
  // <script src="https://unpkg.com/waitlist-kit"> -> window.WaitlistLib
  {
    entry: { index: "src/index.ts" },
    format: ["iife"],
    globalName: "WaitlistLib",
    minify: true,
    target: "es2018",
    outExtension: () => ({ js: ".global.js" }),
  },
  // CLI: npx waitlist-kit <command>
  {
    entry: { cli: "src/cli.ts" },
    format: ["esm"],
    platform: "node",
    target: "node18",
    banner: { js: "#!/usr/bin/env node" },
  },
]);
