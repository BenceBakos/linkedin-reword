/**
 * Quick trials: short-line rewrites + optional client formatter.
 * Usage: node scripts/trials.mjs [modelId]
 */
import { pipeline } from "@huggingface/transformers";

const SAMPLE =
  "We shipped a tiny feature that lets people copy text with one tap. Took two days. Users love it. Also fixed a bug where the button did nothing on iOS.";

const MODEL = process.argv[2] || "onnx-community/SmolLM2-360M-Instruct-ONNX";

/** Enforce LinkedIn broetry spacing from sentence-ish lines. */
export function toLinkedInFormat(raw) {
  let t = String(raw || "").trim();
  t = t.replace(/^Here(?:'s| is)[^:\n]*:\s*/i, "");
  t = t.replace(/^LinkedIn post:\s*/i, "");
  t = t.replace(/^OUTPUT:\s*/i, "");
  t = t.replace(/^["“]|["”]$/g, "");
  // Drop hashtags / emoji-heavy leftovers
  t = t
    .split("\n")
    .map((l) => l.replace(/#[\w]+/g, "").trim())
    .filter((l) => l && !/^[-*]\s*$/.test(l))
    .join("\n");

  // Prefer existing line breaks; else split on sentence boundaries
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

  // Collapse multi-sentence lines
  const lines = [];
  for (const part of parts) {
    const sub = part.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
    lines.push(...sub);
  }

  let out = lines.join("\n\n").trim();
  if (out && !/[?？]\s*$/.test(out)) {
    out += "\n\nThoughts?";
  }
  return out;
}

const PROMPT = {
  system: `You rewrite text into short LinkedIn-style lines.
Rules:
- 5 to 8 lines
- One short sentence per line
- Keep the original facts
- Slightly dramatic professional tone
- Last line must be a question
- No emojis, no hashtags, no intro, no labels`,
  user: (text) => `Rewrite:\n${text}`,
};

console.log("Loading", MODEL);
const tLoad = Date.now();
const generator = await pipeline("text-generation", MODEL, { dtype: "q4" });
console.log(`Ready in ${((Date.now() - tLoad) / 1000).toFixed(1)}s\n`);

const messages = [
  { role: "system", content: PROMPT.system },
  { role: "user", content: PROMPT.user(SAMPLE) },
];

for (const [name, opts] of [
  ["greedy", { max_new_tokens: 160, do_sample: false }],
  [
    "sample",
    {
      max_new_tokens: 160,
      do_sample: true,
      temperature: 0.5,
      top_p: 0.9,
      repetition_penalty: 1.2,
    },
  ],
]) {
  const t0 = Date.now();
  const out = await generator(messages, opts);
  const raw = out[0].generated_text.at(-1).content;
  console.log(`\n===== ${name} raw (${((Date.now() - t0) / 1000).toFixed(1)}s) =====\n`);
  console.log(raw);
  console.log(`\n----- ${name} formatted -----\n`);
  console.log(toLinkedInFormat(raw));
}
