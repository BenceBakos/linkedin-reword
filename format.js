/**
 * Light post-process so ultra-small models still land on LinkedIn "broetry" spacing.
 * Also protects / restores URLs so links stay intact.
 */

/** http(s) and bare www. URLs; trailing sentence punctuation is stripped. */
const URL_RE =
  /\b(?:https?:\/\/|www\.)[^\s<>\[\](){}'"<>]+/gi;

const TRAILING_PUNCT_RE = /[.,;:!?…)\]}'"”’]+$/;

export function extractLinks(text) {
  const found = [];
  const seen = new Set();
  const src = String(text || "");
  for (const match of src.matchAll(URL_RE)) {
    let url = match[0].replace(TRAILING_PUNCT_RE, "");
    if (!url) continue;
    const key = url.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(url);
  }
  return found;
}

/**
 * Swap real URLs for stable placeholders the tiny model is less likely to mangle.
 * Returns { text, links } where links[i] maps to «L{i}».
 */
export function protectLinks(text) {
  const links = extractLinks(text).slice().sort((a, b) => b.length - a.length);
  let out = String(text || "");
  // Map back to original extraction order for «L{i}» stability
  const ordered = extractLinks(text);
  const indexByUrl = new Map(ordered.map((u, i) => [u, i]));
  for (const url of links) {
    const i = indexByUrl.get(url);
    const token = `«L${i}»`;
    out = out.split(url).join(token);
  }
  return { text: out, links: ordered };
}

export function restoreLinks(text, links) {
  let out = String(text || "");
  const list = Array.isArray(links) ? links : [];
  list.forEach((url, i) => {
    for (const token of [`«L${i}»`, `<L${i}>`, `[L${i}]`, `[[L${i}]]`]) {
      out = out.split(token).join(url);
    }
  });
  return out;
}

/**
 * If the model dropped or mangled a source URL, append missing ones
 * as their own lines (before a trailing question).
 */
export function ensureLinks(post, originalLinks) {
  const links = Array.isArray(originalLinks) ? originalLinks : [];
  if (!links.length) return String(post || "");

  let out = String(post || "");
  const present = new Set(
    extractLinks(out).map((u) => u.toLowerCase()),
  );
  const missing = links.filter((u) => !present.has(u.toLowerCase()));
  if (!missing.length) return out;

  const questionMatch = out.match(/\n\n([^\n]*\?\s*)$/);
  if (questionMatch) {
    const q = questionMatch[1];
    const body = out.slice(0, -questionMatch[0].length).trimEnd();
    out = `${body}\n\n${missing.join("\n\n")}\n\n${q}`;
  } else {
    out = `${out.trimEnd()}\n\n${missing.join("\n\n")}`;
  }
  return out;
}

/**
 * Light post-process so ultra-small models still land on LinkedIn "broetry" spacing.
 * The model does the rewording; this only cleans and spaces.
 */
export function toLinkedInFormat(raw) {
  let t = String(raw || "").trim();

  t = t.replace(/^Here(?:'s| is)(?:\s+a)?(?:\s+\w+)?(?:\s+version)?[^:\n]*:\s*/i, "");
  t = t.replace(/^(?:LinkedIn\s+)?(?:post|output|rewrite)\s*:\s*/i, "");
  t = t.replace(/^["“]|["”]$/g, "");

  t = t
    .split("\n")
    .map((l) =>
      l
        .replace(/#[\w]+/g, "")
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
        .trim(),
    )
    .filter((l) => l && !/^(sentence|line)\s*\d+\s*:?\s*$/i.test(l))
    .map((l) => l.replace(/^(?:sentence|line)\s*\d+\s*:\s*/i, "").trim())
    .filter(Boolean)
    .join("\n");

  // Don't split on dots inside placeholders or URLs
  const shielded = [];
  t = t.replace(/«L\d+»/g, (m) => {
    const key = `§§${shielded.length}§§`;
    shielded.push(m);
    return key;
  });
  t = t.replace(URL_RE, (m) => {
    const key = `§§${shielded.length}§§`;
    shielded.push(m.replace(TRAILING_PUNCT_RE, ""));
    return key;
  });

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
      if (/^(here('s| is)|would you like|let me|as an ai)/i.test(s)) continue;
      lines.push(s);
    }
  }

  const deduped = [];
  for (const line of lines) {
    if (deduped.length && deduped[deduped.length - 1] === line) continue;
    deduped.push(line);
  }

  let out = deduped.join("\n\n").trim();
  shielded.forEach((val, i) => {
    out = out.split(`§§${i}§§`).join(val);
  });

  if (out && !/[?？]\s*$/.test(out)) {
    out += "\n\nThoughts?";
  }
  return out;
}

/** Pull `#Tags` out of noisy tiny-model output. */
export function parseHashtags(raw, { max = 5 } = {}) {
  const text = String(raw || "");
  const found = [];
  const seen = new Set();
  for (const match of text.matchAll(/#[A-Za-z][A-Za-z0-9]{1,32}/g)) {
    const tag = match[0];
    const key = tag.toLowerCase();
    // Skip placeholder junk tiny models invent
    if (/^#(?:tag\d*|word|one|two|three|four|five)$/i.test(tag)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(tag);
    if (found.length >= max) break;
  }
  return found;
}

export function appendHashtags(post, tags) {
  const list = Array.isArray(tags) ? tags.filter(Boolean) : [];
  if (!list.length) return post;
  return `${String(post || "").trimEnd()}\n\n${list.join(" ")}`;
}
