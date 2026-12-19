import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("Owner Studio is fail-closed and layered on the database admin role", () => {
  const dal = read("src/lib/auth/dal.ts");
  assert.match(dal, /process\.env\.SEYON_OWNER_EMAILS/);
  assert.match(dal, /ownerEmails\.length === 2/);
  assert.match(dal, /new Set\(ownerEmails\)\.size === 2/);
  assert.match(dal, /validAllowlist/);
  assert.match(dal, /user\.role !== "admin"/);
  assert.match(dal, /redirect\("\/account\?notice=not-authorised"\)/);
});

test("every Owner Studio mutation re-checks the owner gate", () => {
  const actions = read("src/app/owner/actions.ts");
  for (const name of [
    "ownerSaveProductAction",
    "ownerDeleteProductAction",
    "ownerSetPublishedAction",
    "ownerDeleteProductImageAction",
    "ownerMakePrimaryImageAction",
    "ownerMoveImageAction",
    "ownerRegisterProductImageAction",
  ]) {
    const body = actions.slice(actions.indexOf(`export async function ${name}`));
    assert.match(body.slice(0, body.indexOf("\nexport async function", 1) > 0 ? body.indexOf("\nexport async function", 1) : body.length), /await requireOwner\(\)/, name);
  }
});

test("Owner Studio uses the existing product model and public publication gate", () => {
  const page = read("src/app/owner/products/page.tsx");
  const actions = read("src/app/owner/actions.ts");
  assert.match(page, /from\("products"\)/);
  assert.match(page, /is_published/);
  assert.match(actions, /setPublishedAction/);
  assert.match(read("src/lib/catalog-source.ts"), /eq\("is_published", true\)/);
});
