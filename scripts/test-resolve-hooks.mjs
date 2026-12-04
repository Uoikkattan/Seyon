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
  if (candidate) return { url: pathToFileURL(candidate).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
