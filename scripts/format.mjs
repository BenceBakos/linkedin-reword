/**
 * Light post-process so ultra-small models still land on LinkedIn "broetry" spacing.
 * The model does the rewording; this only cleans and spaces.
 */
export function toLinkedInFormat(raw) {
  let t = String(raw || "").trim();

  t = t.replace(/^Here(?:'s| is)(?:\s+a)?(?:\s+\w+)?(?:\s+version)?[^:\n]*:\s*/i, "");
  t = t.replace(/^(?:LinkedIn\s+)?(?:post|output|rewrite)\s*:\s*/i, "");
  t = t.replace(/^["“]|["”]$/g, "");

  // Drop hashtag lines / pure emoji noise
  t = t
    .split("\n")
    .map((l) =>
      l
        .replace(/#[\w]+/g, "")
        .replace(
          /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,
          "",
        )
        .trim(),
    )
    .filter((l) => l && !/^(sentence|line)\s*\d+\s*:?\s*$/i.test(l))
    .map((l) => l.replace(/^(?:sentence|line)\s*\d+\s*:\s*/i, "").trim())
    .filter(Boolean)
    .join("\n");

  let parts = t
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length < 3) {
    parts = t
      .split(/(?<=[.!?])\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  const lines = [];
  for (const part of parts) {
    const sub = part
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const s of sub) {
      // Skip meta chatter tiny models sometimes emit
      if (/^(here('s| is)|would you like|let me|as an ai)/i.test(s)) continue;
      lines.push(s);
    }
  }

  // Deduplicate consecutive identical lines
  const deduped = [];
  for (const line of lines) {
    if (deduped.length && deduped[deduped.length - 1] === line) continue;
    deduped.push(line);
  }

  let out = deduped.join("\n\n").trim();
  if (out && !/[?？]\s*$/.test(out)) {
    out += "\n\nThoughts?";
  }
  return out;
}
