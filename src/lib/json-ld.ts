/**
 * Serialises a JSON-LD object for embedding inside <script type="application/ld+json">.
 * JSON.stringify alone does not escape "<", so a value containing "</script>" would end
 * the tag early and allow script injection. The escaped form remains valid JSON.
 */
const BACKSLASH = String.fromCharCode(92);
const UNSAFE = [60, 62, 38, 0x2028, 0x2029]; // < > & and the two JS line separators

export function serializeJsonLd(data: unknown): string {
  let out = JSON.stringify(data);
  for (const code of UNSAFE) {
    const escaped = BACKSLASH + "u" + code.toString(16).padStart(4, "0");
    out = out.split(String.fromCharCode(code)).join(escaped);
  }
  return out;
}
