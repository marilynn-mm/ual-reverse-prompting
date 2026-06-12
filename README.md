# Reverse Prompting

A prototype web app where Claude gives a terse drawing directive, you draw on a canvas, and Claude interprets your drawing in one sentence and issues the next directive. The human↔AI creative loop, inverted.

See [`reverse-prompting-spec.md`](./reverse-prompting-spec.md) for the design rationale and full behavior spec.

## Run it locally

1. Put your Anthropic API key in a `.env` file at the project root:
   ```
   CLAUDE_API_KEY=sk-ant-...
   ```
2. From this directory, start any static HTTP server:
   ```
   python3 -m http.server 8000
   ```
   or
   ```
   npx serve
   ```
3. Open `http://localhost:8000/` in Chrome or Safari.

The first directive appears after a second or two. Draw with the mouse on the white canvas, then click **Submit drawing**. Claude responds with a one-sentence interpretation of what you drew and the next directive. Repeat.

## Files

| | |
|---|---|
| `index.html` | The whole app — vanilla JS, no build step |
| `style.css` | Page styles |
| `.env` | Your API key (gitignored) |
| `reverse-prompting-spec.md` | Design / behavior spec |
| `future-src/` | Preserved React + tldraw scaffold from the original approach; not used by the MVP. Reference for a possible future two-view + stylus direction |

## Notes

- The API key lives in the browser at runtime — fine for local use, **not safe to host publicly** without a server proxy.
- Don't commit `.env`. It's already in `.gitignore`.
- Cost per round is roughly 2–3 cents (system prompt + up to 4 image messages + a short text reply).
