/**
 * In-browser inference worker (Transformers.js).
 * - Adapts post model + backend to device (speed/memory)
 * - Runs a separate hashtag LLM (Qwen2.5-0.5B)
 * - On constrained devices: swap models (dispose post → load hashtags)
 *   so peak RAM stays closer to one model at a time
 */
import {
  pipeline,
  env,
  TextStreamer,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";
import { toLinkedInFormat, parseHashtags, appendHashtags, protectLinks, restoreLinks, ensureLinks } from "./format.js";
import {
  SYSTEM_PROMPT,
  userPrompt,
  HASHTAG_SYSTEM,
  hashtagUserPrompt,
  POST_GEN_BASE,
  HASHTAG_GEN_OPTS,
} from "./prompt.js";
import { profileHardware } from "./hardware.js";

env.allowLocalModels = false;
env.useBrowserCache = true;

let profile = null;
let postGenerator = null;
let hashtagGenerator = null;

function progressHandler(labelPrefix) {
  return (data) => {
    if (!data) return;
    if (data.status === "progress" && data.file) {
      const pct = data.progress != null ? Math.round(data.progress) : null;
      const label =
        pct != null
          ? `${labelPrefix}: ${data.file} (${pct}%)`
          : `${labelPrefix}: ${data.file}…`;
      self.postMessage({ type: "progress", progress: label });
    } else if (data.status === "ready") {
      self.postMessage({
        type: "progress",
        progress: `${labelPrefix}: compiling…`,
      });
    }
  };
}

async function loadPipeline(model, device, labelPrefix) {
  return pipeline("text-generation", model.id, {
    dtype: model.dtype,
    device,
    progress_callback: progressHandler(labelPrefix),
  });
}

async function disposeQuiet(pipe) {
  if (!pipe) return;
  try {
    if (typeof pipe.dispose === "function") await pipe.dispose();
  } catch {
    // ignore — best-effort free
  }
}

async function ensurePostModel() {
  if (postGenerator) return;
  const { post, device } = profile;
  self.postMessage({
    type: "progress",
    progress: `Loading post model ${post.label}…`,
  });
  postGenerator = await loadPipeline(post, device, "Post");
}

async function ensureHashtagModel() {
  if (hashtagGenerator) return;
  const { hashtag, device } = profile;
  self.postMessage({
    type: "progress",
    progress: `Loading hashtag model ${hashtag.label} (~${hashtag.sizeHintMB}MB first visit)…`,
  });
  hashtagGenerator = await loadPipeline(hashtag, device, "Hashtags");
}

async function init() {
  self.postMessage({ type: "progress", progress: "Profiling hardware…" });
  profile = await profileHardware();
  const { post, device, tier, preloadHashtags, reason, mobile, cores, deviceMemory } =
    profile;

  self.postMessage({
    type: "progress",
    progress: `Tier ${tier} (${reason}) → loading ${post.label} on ${device} (~${post.sizeHintMB}MB)…`,
  });

  postGenerator = await loadPipeline(post, device, "Post");

  if (preloadHashtags) {
    try {
      await ensureHashtagModel();
    } catch (err) {
      self.postMessage({
        type: "progress",
        progress: `Hashtag model deferred (${err?.message || err})`,
      });
    }
  }

  const memLabel = deviceMemory != null ? `${deviceMemory}GB` : "RAM ?";
  const tagState = hashtagGenerator
    ? `${profile.hashtag.label} ready`
    : `${profile.hashtag.label} on demand`;

  self.postMessage({
    type: "ready",
    message: `Ready · post ${post.label} @ ${device} · tags ${tagState} · ${memLabel}, ${cores} cores${mobile ? ", mobile" : ""}`,
    profile: {
      tier,
      device,
      post: post.label,
      hashtag: profile.hashtag.label,
      reason,
    },
  });
}

async function generatePost(input) {
  const { text: protectedInput, links } = protectLinks(input);

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt(protectedInput) },
  ];

  let streamed = "";
  const streamer = new TextStreamer(postGenerator.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (token) => {
      streamed += token;
      self.postMessage({ type: "token", text: token });
    },
  });

  const result = await postGenerator(messages, {
    ...POST_GEN_BASE,
    max_new_tokens: profile.post.maxNewTokens,
    streamer,
  });

  const raw = result[0].generated_text.at(-1)?.content ?? streamed;
  const formatted = toLinkedInFormat(raw);
  const withLinks = restoreLinks(formatted, links);
  return ensureLinks(withLinks, links);
}

async function generateHashtags(post) {
  await ensureHashtagModel();

  self.postMessage({ type: "progress", progress: "Generating hashtags…" });

  const result = await hashtagGenerator(
    [
      { role: "system", content: HASHTAG_SYSTEM },
      { role: "user", content: hashtagUserPrompt(post) },
    ],
    {
      ...HASHTAG_GEN_OPTS,
      max_new_tokens: profile.hashtag.maxNewTokens,
    },
  );

  const raw = result[0].generated_text.at(-1)?.content ?? "";
  return parseHashtags(raw);
}

async function generate(input) {
  if (!profile) throw new Error("Model not loaded");
  await ensurePostModel();

  self.postMessage({ type: "progress", progress: "Rewording post…" });
  const post = await generatePost(input);
  self.postMessage({ type: "post", text: post });

  // Constrained devices: free post weights before loading Qwen
  const swapForHashtags = !profile.preloadHashtags;
  if (swapForHashtags && postGenerator) {
    self.postMessage({
      type: "progress",
      progress: "Freeing post model to load hashtag LLM…",
    });
    await disposeQuiet(postGenerator);
    postGenerator = null;
  }

  let tags = [];
  try {
    tags = await generateHashtags(post);
  } catch (err) {
    self.postMessage({
      type: "progress",
      progress: `Hashtags skipped: ${err?.message || err}`,
    });
  }

  const finalText = appendHashtags(post, tags);
  self.postMessage({
    type: "done",
    text: finalText,
    hashtags: tags,
  });
}

self.onmessage = async (event) => {
  const { type, input } = event.data || {};
  try {
    if (type === "init") {
      await init();
    } else if (type === "generate") {
      await generate(input);
    }
  } catch (err) {
    self.postMessage({
      type: "error",
      message: err?.message || String(err),
    });
  }
};
