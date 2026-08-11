/**
 * Final combo bake-off for SmolLM2-360M (phone-sized).
 */
import { pipeline } from "@huggingface/transformers";
import { toLinkedInFormat } from "./format.mjs";

const SAMPLE =
  "We shipped a tiny feature that lets people copy text with one tap. Took two days. Users love it. Also fixed a bug where the button did nothing on iOS.";

const MODEL = "onnx-community/SmolLM2-360M-Instruct-ONNX";

const VARIANTS = [
  {
    name: "A",
    system: `You rewrite text into short LinkedIn-style lines.
Rules:
- 5 to 8 lines
- One short sentence per line
- Keep the original facts
- Slightly dramatic professional tone
- Last line must be a question
- No emojis, no hashtags, no intro, no labels`,
    user: (t) => `Rewrite:\n${t}`,
  },
  {
    name: "B",
    system: `Rewrite the user's note as LinkedIn lines.
Each line = one short sentence.
Sound a bit too proud of a small win.
Keep facts. No emojis. No hashtags. No preamble.
End with a question.`,
    user: (t) => t,
  },
  {
    name: "C",
    system: `You are a LinkedIn ghostwriter addicted to short lines.
Turn the note into 6 punchy sentences, one per line.
Make ordinary work sound like a lesson.
Keep facts. No emojis/hashtags. Last line = question.`,
    user: (t) => `Note:\n${t}`,
  },
];

console.log("Loading", MODEL);
const generator = await pipeline("text-generation", MODEL, { dtype: "q4" });

for (const v of VARIANTS) {
  const messages = [
    { role: "system", content: v.system },
    { role: "user", content: v.user(SAMPLE) },
  ];
  const out = await generator(messages, {
    max_new_tokens: 160,
    do_sample: false,
  });
  const raw = out[0].generated_text.at(-1).content;
  console.log(`\n===== ${v.name} formatted =====\n`);
  console.log(toLinkedInFormat(raw));
  console.log("\n(raw:)", JSON.stringify(raw));
}
