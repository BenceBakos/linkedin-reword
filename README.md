# LinkedIn Reword

Tiny client-side demo: paste any text, run a small language model **in your browser**, get a LinkedIn-style post back. Nothing is sent to a server.

## Run locally

```bash
npm install   # only needed for the local static server + offline experiments
npm start     # http://localhost:5173
```

Open the URL, wait for the model download (~370MB first visit, then cached), click **Generate**. Tap the output to copy.

## Model + prompt

| Piece | Choice |
| --- | --- |
| Runtime | [Transformers.js](https://huggingface.co/docs/transformers.js) (WebGPU, WASM fallback for phones) |
| Post model | Hardware-tiered: **135M** (low/mobile-WASM) or **360M** (mid/high) — see `public/hardware.js` |
| Hashtag model | Separate **Qwen2.5-0.5B** (`q4`) — lazy-loaded on weaker devices after the post is ready |
| Decode | Greedy (`do_sample: false`) |
| Prompts | `public/prompt.js` |
| Format | Blank-line “broetry” spacing + hashtag parse/append (`public/format.js`) |

Tier signals: WebGPU, `navigator.deviceMemory`, CPU cores, mobile UA. Low tier trades quality for speed/memory; hashtag weights download on first generate unless RAM looks comfortable enough to preload.

## GitHub Pages

Publish the `public/` folder (GitHub → Settings → Pages → Deploy from a branch → `/docs` after copying, or use an Action that uploads `public/`). All inference stays on-device; Pages only hosts static files.
