# LinkedIn Reword

**Live:** [linkedin-reword.bakosbence.com](https://linkedin-reword.bakosbence.com)

> Not every job deserves a flagship model with full thinking capabilities.
>
> Cleaning up your LinkedIn posts is one of those jobs.

Way before AI, humans distilled a LinkedIn voice so thoroughly that a few-hundred-million-parameter model — running **in your browser**, on [WebAssembly or WebGPU](https://huggingface.co/docs/transformers.js) — can rewrite your text in that style. No remote “thinking” cluster. If a constrained tab can do this, imagine what a native app and a bit more creativity in the [harness](https://bakosbence.com/blog/code-with-ai/) could do, instead of throwing heavier models at every problem.

Data centers are already bumping into [U.S. grid limits](https://www.belfercenter.org/research-analysis/ai-data-centers-us-electric-grid): [years-long interconnection queues](https://www.siliconreport.com/ai-datacenter-power-crunch-electricity-bottleneck-31b33b49), [turbines on backorder](https://www.reuters.com/markets/commodities/us-ai-boom-faces-electric-shock-2026-02-25/), chips that want more watts than substations can promise. Prompts matter as much as parameter counts.

Paste any text, generate a LinkedIn-style post, tap the output to copy. Links in your input stay intact. Hashtags come from a separate tiny model.

## Run locally

```bash
npm install   # local static server + optional offline experiments
npm start     # http://localhost:5173
```

Open the URL, wait for the model download on first visit (then cached), click **Generate**. Use **Clear** to empty input and output.

Static files live in `public/`. The site is also meant to be served from that folder (e.g. GitHub Pages or a reverse proxy to `linkedin-reword.bakosbence.com`).

## How it works

| Piece | Choice |
| --- | --- |
| Runtime | [Transformers.js](https://huggingface.co/docs/transformers.js) (WebGPU, WASM fallback for phones) |
| Post model | Hardware-tiered: **135M** (low/mobile-WASM) or **360M** (mid/high) — see `public/hardware.js` |
| Hashtag model | Separate **Qwen2.5-0.5B** (`q4`) — lazy-loaded / swapped in on weaker devices |
| Decode | Greedy (`do_sample: false`) |
| Prompts | `public/prompt.js` |
| Format | Blank-line “broetry” spacing, link protect/restore, hashtag parse — `public/format.js` |

Tier signals: WebGPU, `navigator.deviceMemory`, CPU cores, mobile UA. Inference stays on-device; hosting only serves static files.
