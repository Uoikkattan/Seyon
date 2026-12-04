import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXTS = [".ts", ".tsx", ".mjs", ".js"];

function tryFile(base) {
  if (path.extname(base) && fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  for (const ext of EXTS) if (fs.existsSync(base + ext)) return base + ext;
  for (const ext of EXTS) {
    const idx = path.join(base, "index" + ext);
    if (fs.existsSync(idx)) return idx;
  }
  return null;
}

// The project's .ts files are ES modules; say so instead of letting Node guess.
const asModule = (url) => (url.endsWith(".ts") ? { format: "module-typescript" } : {});

export async function resolve(specifier, context, nextResolve) {
  // "server-only" throws outside the Next.js server build; make it a no-op in tests.
  if (specifier === "server-only") {
    return { url: "data:text/javascript,export {}", shortCircuit: true };
  }
  let candidate = null;
  if (specifier.startsWith("@/")) {
    candidate = tryFile(path.join(ROOT, "src", specifier.slice(2)));
  } else if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file:")
  ) {
    candidate = tryFile(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier));
  }
  if (candidate) {
    const url = pathToFileURL(candidate).href;
    return { url, ...asModule(url), shortCircuit: true };
  }
  const resolved = await nextResolve(specifier, context);
  const ours = resolved.url.startsWith(pathToFileURL(path.join(ROOT, "src")).href);
  return ours ? { ...resolved, ...asModule(resolved.url) } : resolved;
}
