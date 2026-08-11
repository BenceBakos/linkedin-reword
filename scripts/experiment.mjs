/**
 * Offline prompt + model experiments (Node). Run: npm run experiment
 *
 * Usage:
 *   npm run experiment -- [modelFilter] [promptKey]
 *   npm run experiment -- Qwen fewshot
 *   npm run experiment -- Smol135 fewshot
 */
import { pipeline } from "@huggingface/transformers";

const SAMPLE =
  "We shipped a tiny feature that lets people copy text with one tap. Took two days. Users love it. Also fixed a bug where the button did nothing on iOS.";

const FEWSHOT_EXAMPLE_IN =
  "I quit my job to learn piano. Three months in I can play one song badly. Best decision I made this year.";

const FEWSHOT_EXAMPLE_OUT = `I quit my job to learn piano.

Three months later, I can play one song.

Badly.

And it is still the best decision I made this year.

Not because I am good.

Because I finally chose curiosity over comfort.

What would you start if titles did not matter?`;

const PROMPTS = {
  fewshot: {
    system: `You are a LinkedIn ghostwriter. Rewrite the user's text as a LinkedIn post.

Style:
- One punchy hook line
- Then one short sentence per line, with a blank line between lines
- Slightly dramatic / overconfident professional tone
- Keep the original facts
- End with one short engagement question
- No emojis, no hashtags, no signature, no preamble
- Output ONLY the post`,
    user: (text) =>
      `Example input:\n${FEWSHOT_EXAMPLE_IN}\n\nExample output:\n${FEWSHOT_EXAMPLE_OUT}\n\nNow rewrite this input the same way:\n${text}`,
  },

  tight: {
    system: `Rewrite text into LinkedIn "broetry".

Rules you must never break:
1. Blank line after every sentence
2. No emojis
3. No hashtags
4. No names or job titles
5. No "Here is the post"
6. Stop after the final question

Output only the post.`,
    user: (text) => `Text:\n${text}`,
  },

  v3: {
    system:
      "You are a LinkedIn ghostwriter. Output only the reworded LinkedIn post. No explanations.",
    user: (text) =>
      `Turn this into a viral LinkedIn post.

Style checklist:
1) Hook that sounds profound but is slightly ridiculous
2) Single-sentence paragraphs separated by blank lines
3) Fake humility + fake wisdom
4) End with "Agree?" or a soft engagement question
5) Keep the original facts; only change wording/structure
6) No emojis, no hashtags
7) Reply with the post body only

Input:
${text}`,
  },
};

const MODELS = [
  {
    id: "onnx-community/SmolLM2-135M-Instruct-ONNX",
    dtype: "q4",
    label: "Smol135",
  },
  {
    id: "onnx-community/SmolLM2-360M-Instruct-ONNX",
    dtype: "q4",
    label: "Smol360",
  },
  {
    id: "onnx-community/Qwen2.5-0.5B-Instruct",
    dtype: "q4",
    label: "Qwen",
  },
];

const whichModel = process.argv[2];
const whichPrompt = process.argv[3] || "fewshot";

async function runOne(model, promptKey) {
  console.log(`\n========== ${model.label} + ${promptKey} ==========`);
  const t0 = Date.now();
  const generator = await pipeline("text-generation", model.id, {
    dtype: model.dtype,
  });
  console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  const p = PROMPTS[promptKey];
  const messages = [
    { role: "system", content: p.system },
    { role: "user", content: p.user(SAMPLE) },
  ];

  const t1 = Date.now();
  const out = await generator(messages, {
    max_new_tokens: 220,
    temperature: 0.55,
    top_p: 0.85,
    do_sample: true,
    repetition_penalty: 1.15,
  });
  const text = out[0].generated_text.at(-1).content;
  console.log(`generated in ${((Date.now() - t1) / 1000).toFixed(1)}s\n`);
  console.log(text);
  console.log("\n---");
}

const models = whichModel
  ? MODELS.filter((m) => m.label.toLowerCase().includes(whichModel.toLowerCase()))
  : MODELS;

for (const model of models) {
  try {
    await runOne(model, whichPrompt);
  } catch (err) {
    console.error(`FAIL ${model.label} ${whichPrompt}:`, err.message || err);
  }
}
