# Reverse Prompting

Claude directs, the human draws. Drawings are also embedded with CLIP and visualised against 1000 DiffusionDB images.

## First-time setup

```bash
# 1. Create + activate the venv
python3 -m venv .venv
source .venv/bin/activate

# 2. Install Python deps
pip install -r requirements.txt

# 3. Put your Anthropic key in .env
echo 'CLAUDE_API_KEY=sk-ant-...' > .env

# 4. One-time CLIP + PCA preprocessing (downloads DiffusionDB, ~20 min)
python build_database.py
```

## Run it

Two terminals, both with the venv activated (`source .venv/bin/activate`).

```bash
# Terminal 1 — Flask backend (CLIP + PCA + scatter plot)
python flask_server.py

# Terminal 2 — static server for the HTML/JS
python3 -m http.server 8000
```

Browser: `http://localhost:8000/`

## Ports

- `8000` — static server (HTML/JS)
- `5050` — Flask (CLIP / PCA)

Avoid `5000` — macOS uses it for AirPlay Receiver.

## Files

| | |
|---|---|
| `index.html` + `drawing.js` + `prompting.js` + `style.css` | Frontend |
| `flask_server.py` | CLIP + PCA backend |
| `build_database.py` | One-time DiffusionDB preprocessing |
| `cliptest.py` / `project_drawing.py` | Standalone test scripts |
| `data/embeddings.npz` + `data/pca.pkl` | Precomputed artifacts (created by `build_database.py`) |
| `.env` | Your API key (gitignored) |
| `reverse-prompting-spec.md` | Design spec |
| `references/` | Notebooks and exemplar code |
| `future-src/` | Original React + tldraw scaffold (not used by MVP) |
