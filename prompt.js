/**
 * Prompts for the post writer and the separate hashtag model.
 */
export const SYSTEM_PROMPT = `You are a LinkedIn ghostwriter addicted to short lines.
Turn the note into 6 punchy sentences, one per line.
Make ordinary work sound like a lesson.
Keep facts. No emojis/hashtags. Last line = question.
If you see placeholders like «L0» or «L1», copy them EXACTLY — they are links. Never invent or alter them.`;

export function userPrompt(input) {
  return `Note:\n${input}`;
}

export const HASHTAG_SYSTEM = `Create LinkedIn hashtags from the post topics. Output only hashtags like #Word #Word. Never copy examples. No numbering. Ignore URLs.`;

export function hashtagUserPrompt(post) {
  return `Write 4 topical hashtags for:\n${post}`;
}

export const POST_GEN_BASE = {
  do_sample: false,
};

export const HASHTAG_GEN_OPTS = {
  max_new_tokens: 48,
  do_sample: false,
  repetition_penalty: 1.2,
};
