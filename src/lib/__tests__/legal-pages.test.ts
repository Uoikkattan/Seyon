/** Guards for the policy pages: reachable, honest about draft status, nothing invented. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { POLICIES_ARE_DRAFT, policyLinks } from "@/lib/legal";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const pages = policyLinks.map((link) => ({ ...link, source: read(`src/app${link.href}/page.tsx`) }));

test("policies: all four pages exist and are linked from the footer", () => {
  assert.deepEqual(policyLinks.map((l) => l.href), ["/privacy", "/terms", "/shipping", "/returns"]);
  assert.match(read("src/components/layout/Footer.tsx"), /policyLinks\.map/);
  for (const page of pages) assert.ok(page.source.includes(`"${page.href}"`), `${page.href} metadata path`);
});

test("policies: approval is impossible to claim while owner details are missing", () => {
  const open = pages.filter((p) => p.source.includes("<Confirm>")).map((p) => p.href);
  if (!POLICIES_ARE_DRAFT) assert.deepEqual(open, [], "approved policies must not contain <Confirm> markers");
});

test("policies: drafts are not indexed or listed in the sitemap", () => {
  assert.match(read("src/components/legal/PolicyPage.tsx"), /POLICIES_ARE_DRAFT \? \{ robots: \{ index: false/);
  assert.match(read("src/app/sitemap.ts"), /POLICIES_ARE_DRAFT \? \[\] : policyLinks/);
});

test("policies: no invented contact details or registration numbers", () => {
  for (const { href, source } of pages) {
    assert.doesNotMatch(source, /[\w.+-]+@[\w-]+\.\w+/, `${href} contains an e-mail address`);
    assert.doesNotMatch(source, /\+?\d[\d -]{8,}\d/, `${href} contains a phone or registration number`);
  }
});

test("contact page never shows configuration variable names to visitors", () => {
  assert.doesNotMatch(read("src/app/contact/page.tsx"), /NEXT_PUBLIC_/);
});
