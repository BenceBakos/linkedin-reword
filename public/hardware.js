/**
 * Pick backend + model tier from coarse device signals.
 * Goal: faster/smaller on phones & low RAM; better quality when the machine can take it.
 */
export const POST_MODELS = {
  low: {
    id: "onnx-community/SmolLM2-135M-Instruct-ONNX",
    label: "SmolLM2-135M",
    sizeHintMB: 170,
    dtype: "q4",
    maxNewTokens: 96,
  },
  mid: {
    id: "onnx-community/SmolLM2-360M-Instruct-ONNX",
    label: "SmolLM2-360M",
    sizeHintMB: 370,
    dtype: "q4",
    maxNewTokens: 160,
  },
  high: {
    id: "onnx-community/SmolLM2-360M-Instruct-ONNX",
    label: "SmolLM2-360M",
    sizeHintMB: 370,
    dtype: "q4",
    maxNewTokens: 200,
  },
};

/** Dedicated hashtag model — separate from the post writer. */
export const HASHTAG_MODEL = {
  id: "onnx-community/Qwen2.5-0.5B-Instruct",
  label: "Qwen2.5-0.5B",
  sizeHintMB: 750,
  dtype: "q4",
  maxNewTokens: 48,
};

function isMobileUA() {
  const ua = globalThis.navigator?.userAgent || "";
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

async function detectWebGPU() {
  try {
    if (!globalThis.navigator?.gpu) return false;
    const adapter = await navigator.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

/**
 * @returns {Promise<{
 *   tier: 'low'|'mid'|'high',
 *   device: 'webgpu'|'wasm',
 *   mobile: boolean,
 *   deviceMemory: number|null,
 *   cores: number,
 *   post: typeof POST_MODELS.mid,
 *   hashtag: typeof HASHTAG_MODEL,
 *   preloadHashtags: boolean,
 *   reason: string,
 * }>}
 */
export async function profileHardware() {
  const mobile = isMobileUA();
  const cores = globalThis.navigator?.hardwareConcurrency || 4;
  const deviceMemory =
    typeof globalThis.navigator?.deviceMemory === "number"
      ? navigator.deviceMemory
      : null;
  const webgpu = await detectWebGPU();
  const device = webgpu ? "webgpu" : "wasm";

  let tier = "mid";
  let reason = "default";

  // Low: prioritize speed / memory — phones without WebGPU, or ≤4GB RAM, or few cores on WASM
  if (
    (mobile && !webgpu) ||
    (deviceMemory != null && deviceMemory <= 4) ||
    (!webgpu && cores <= 4 && mobile)
  ) {
    tier = "low";
    reason = mobile && !webgpu ? "mobile-wasm" : "low-memory-or-cores";
  } else if (webgpu && (deviceMemory == null || deviceMemory >= 8) && cores >= 8 && !mobile) {
    tier = "high";
    reason = "webgpu-desktop";
  } else {
    tier = "mid";
    reason = webgpu ? "webgpu" : "balanced";
  }

  // Only preload the heavy hashtag model on strong WebGPU desktops.
  // Everyone else loads it on first generate (keeps first paint / ready fast).
  const preloadHashtags = tier === "high" && device === "webgpu";

  return {
    tier,
    device,
    mobile,
    deviceMemory,
    cores,
    post: POST_MODELS[tier],
    hashtag: HASHTAG_MODEL,
    preloadHashtags,
    reason,
  };
}
