/**
 * UI + worker bridge. Model runs in a Web Worker so the page stays responsive.
 */
const statusEl = document.getElementById("status");
const inputEl = document.getElementById("input");
const generateBtn = document.getElementById("generate");
const clearBtn = document.getElementById("clear");
const outputEl = document.getElementById("output");

const SAMPLE =
  "We shipped a tiny feature that lets people copy text with one tap. Took two days. Users love it. Also fixed a bug where the button did nothing on iOS. Demo: https://example.com/copy-tap";

inputEl.value = SAMPLE;

let ready = false;
let generating = false;
let streaming = false;

const worker = new Worker(new URL("./worker.js", import.meta.url), {
  type: "module",
});

function setStatus(msg) {
  statusEl.textContent = msg;
}

function setBusy(busy) {
  generating = busy;
  generateBtn.disabled = !ready || busy;
  generateBtn.textContent = busy ? "Generating…" : "Generate";
}

worker.onmessage = (event) => {
  const { type, message, text, progress } = event.data;

  switch (type) {
    case "progress":
      setStatus(progress || message || "Loading…");
      break;
    case "ready":
      ready = true;
      setStatus(message || "Model ready.");
      setBusy(false);
      break;
    case "token":
      if (!streaming) {
        streaming = true;
        outputEl.textContent = "";
      }
      outputEl.textContent += text;
      break;
    case "post":
      streaming = false;
      outputEl.textContent = text || outputEl.textContent;
      setStatus("Post ready — adding hashtags…");
      break;
    case "done":
      streaming = false;
      outputEl.textContent = text || outputEl.textContent;
      setBusy(false);
      setStatus("Done. Tap the output to copy.");
      break;
    case "error":
      streaming = false;
      setBusy(false);
      setStatus(`Error: ${message}`);
      break;
    default:
      break;
  }
};

worker.onerror = (err) => {
  setBusy(false);
  setStatus(`Worker error: ${err.message || err}`);
};

worker.postMessage({ type: "init" });

generateBtn.addEventListener("click", () => {
  if (!ready || generating) return;
  const input = inputEl.value.trim();
  if (!input) {
    setStatus("Enter some text first.");
    return;
  }
  outputEl.textContent = "";
  streaming = false;
  setBusy(true);
  setStatus("Rewording…");
  worker.postMessage({ type: "generate", input });
});

clearBtn.addEventListener("click", () => {
  inputEl.value = "";
  outputEl.textContent = "";
  streaming = false;
  outputEl.classList.remove("copied");
  inputEl.focus();
  setStatus(ready ? "Cleared." : statusEl.textContent);
});

async function copyOutput() {
  const text = outputEl.textContent.trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    outputEl.classList.add("copied");
    setStatus("Copied to clipboard.");
    setTimeout(() => outputEl.classList.remove("copied"), 800);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(outputEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try {
      document.execCommand("copy");
      setStatus("Copied to clipboard.");
    } catch {
      setStatus("Could not copy — select the text manually.");
    }
  }
}

outputEl.addEventListener("click", copyOutput);
outputEl.addEventListener("touchend", (e) => {
  e.preventDefault();
  copyOutput();
});
outputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    copyOutput();
  }
});
