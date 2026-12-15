import { createApp } from "./app";

// Entry bundled by esbuild into api/_lib/handler.mjs at build time (see
// package.json "build:api"). Bundling resolves the @shared/* path alias and
// extensionless imports that Node ESM cannot load on its own.
export default createApp();
