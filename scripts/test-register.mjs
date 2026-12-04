// Registers a resolver so `node --test` can run the project's TypeScript tests
// (extensionless relative imports, the "@/" alias, and the Next.js-only
// "server-only" marker package). No runtime dependencies.
import { register } from "node:module";

register("./test-resolve-hooks.mjs", import.meta.url);
