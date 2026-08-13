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
  generateBtn.disabled = busy;
  generateBtn.textContent = busy ? "Generating…" : "Generate";
}

let toastTimer = null;

function showToast(message) {
  let toast = document.querySelector("[data-toast]");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("data-toast", "");
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("toast--visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("toast--visible");
  }, 3200);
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
  if (generating) return;
  if (!ready) {
    showToast("Model isn’t ready yet — still downloading. Try again in a moment.");
    return;
  }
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

const COOKIE_CONSENT_KEY = "cookie-consent";
const COOKIE_COPY = {
  label: "Cookie consent",
  text: "This site uses Microsoft Clarity analytics. Analytics cookies are set only if you allow them.",
  accept: "Allow",
  decline: "Decline",
};

function loadClarityScript() {
  if (typeof window.clarity === "function") return;

  (function (c, l, a, r, i, t, y) {
    c[a] =
      c[a] ||
      function () {
        (c[a].q = c[a].q || []).push(arguments);
      };
    t = l.createElement(r);
    t.async = 1;
    t.src = "https://www.clarity.ms/tag/" + i;
    y = l.getElementsByTagName(r)[0];
    y.parentNode.insertBefore(t, y);
  })(window, document, "clarity", "script", "y0q0uw7c9x");
}

function signalClarityConsent(granted) {
  if (typeof window.clarity !== "function") return;
  const value = granted ? "granted" : "denied";
  window.clarity("consentv2", {
    ad_Storage: value,
    analytics_Storage: value,
  });
}

function readCookieConsent() {
  try {
    const value = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (value === "granted" || value === "denied") return value;
  } catch (_) {
    /* ignore */
  }
  return null;
}

function writeCookieConsent(value) {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, value);
  } catch (_) {
    /* ignore */
  }
}

function hideCookieConsentBanner() {
  document.querySelector("[data-cookie-consent]")?.remove();
}

function chooseCookieConsent(granted) {
  writeCookieConsent(granted ? "granted" : "denied");
  signalClarityConsent(granted);
  hideCookieConsentBanner();
}

function showCookieConsentBanner() {
  if (document.querySelector("[data-cookie-consent]")) return;

  const banner = document.createElement("div");
  banner.className = "cookie-consent";
  banner.setAttribute("data-cookie-consent", "");
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-modal", "false");
  banner.setAttribute("aria-label", COOKIE_COPY.label);
  banner.setAttribute("aria-describedby", "cookie-consent-text");
  banner.innerHTML = `
    <p class="cookie-consent__text" id="cookie-consent-text">${COOKIE_COPY.text}</p>
    <div class="cookie-consent__actions">
      <button type="button" class="cookie-consent__btn cookie-consent__btn--accept">${COOKIE_COPY.accept}</button>
      <button type="button" class="cookie-consent__btn cookie-consent__btn--decline">${COOKIE_COPY.decline}</button>
    </div>
  `;

  banner
    .querySelector(".cookie-consent__btn--accept")
    .addEventListener("click", () => chooseCookieConsent(true));
  banner
    .querySelector(".cookie-consent__btn--decline")
    .addEventListener("click", () => chooseCookieConsent(false));

  document.body.appendChild(banner);
}

function initCookieConsent() {
  const existing = readCookieConsent();
  if (existing === "granted" || existing === "denied") {
    signalClarityConsent(existing === "granted");
    return;
  }
  showCookieConsentBanner();
}

loadClarityScript();
initCookieConsent();
