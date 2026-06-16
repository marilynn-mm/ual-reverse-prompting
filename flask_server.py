"""
flask_server.py — Flask backend for the semantic garden.

Loads CLIP + saved DB at startup. Serves:
    POST /embed   receives an image (multipart), encodes with CLIP, projects via PCA,
                  finds K nearest neighbors, returns a rendered PNG of the scatter plot.
    GET  /health  sanity check.

Run:
    python flask_server.py
"""

import io
import pickle

import clip
import torch
import numpy as np
import matplotlib
matplotlib.use("Agg")               # non-interactive backend — required when running on a server (no GUI window)
import matplotlib.pyplot as plt
from PIL import Image
from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
from sklearn.decomposition import PCA   # needed for unpickling the saved PCA object


# === Constants ===
DEVICE      = "cpu"
K_NEIGHBORS = 5
PORT        = 5050


# === Flask + CORS ===
app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}}, supports_credentials=False)


# Belt-and-suspenders: explicitly add CORS headers to every response.
# Some flask-cors versions silently fail to add the header on certain content types.
@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"]  = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


# === Load CLIP (once at startup) ===
print("Loading CLIP...")
model, preprocess = clip.load("ViT-B/32", device=DEVICE)
model.eval()
print("  CLIP ready.")


# === Load saved artifacts (once at startup) ===
print("Loading saved DB + PCA...")
data        = np.load("data/embeddings.npz", allow_pickle=True)
embeddings  = data["embeddings"]   # (1000, 512)
coords_2d   = data["coords_2d"]    # (1000, 2)
prompts     = data["prompts"]      # (1000,) object array of strings

with open("data/pca.pkl", "rb") as f:
    pca = pickle.load(f)
print(f"  loaded {len(embeddings)} DB images.")


# === Helpers ===

def encode_image(pil_image):
    """PIL image -> normalized (512,) numpy vector."""
    image_tensor = preprocess(pil_image).unsqueeze(0).to(DEVICE)
    with torch.no_grad():
        emb = model.encode_image(image_tensor)
    emb = emb / emb.norm(dim=-1, keepdim=True)
    return emb.cpu().numpy()[0]


def render_plot(drawing_xy, neighbor_indices, neighbor_sims):
    """Render the scatter plot and return an in-memory PNG buffer."""
    fig, ax = plt.subplots(figsize=(10, 10))

    # layer 1: 1000 DB points, faint background
    ax.scatter(coords_2d[:, 0], coords_2d[:, 1],
               s=15, alpha=0.25, c="#aaa", label="DiffusionDB (1000)")

    # layer 2: K nearest neighbors highlighted with prompt labels
    n_coords = coords_2d[neighbor_indices]
    ax.scatter(n_coords[:, 0], n_coords[:, 1],
               s=90, c="#7f77dd", edgecolors="white", linewidths=1.2,
               zorder=5, label=f"{len(neighbor_indices)} nearest")

    for idx, sim in zip(neighbor_indices, neighbor_sims):
        nx, ny  = coords_2d[idx]
        full    = str(prompts[idx])
        snippet = full[:35] + ("..." if len(full) > 35 else "")
        ax.annotate(
            f"{snippet}\n(sim {sim:.2f})", (nx, ny),
            xytext=(8, 8), textcoords="offset points",
            fontsize=8, color="#222",
            bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="#bbb", alpha=0.85),
        )

    # layer 3: the new drawing, big and red on top
    x, y = drawing_xy
    ax.scatter(x, y, s=300, c="red", edgecolors="white", linewidths=1.5,
               zorder=10, label="your drawing")

    ax.set_title("Your drawing among its nearest CLIP neighbors")
    ax.set_xlabel("PC1")
    ax.set_ylabel("PC2")
    ax.legend(loc="best")
    ax.grid(alpha=0.3)
    plt.tight_layout()

    # save to in-memory PNG buffer (no disk write)
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=100)
    plt.close(fig)   # critical: free the figure or matplotlib will leak memory across requests
    buf.seek(0)
    return buf


# === Routes ===

@app.route("/embed", methods=["POST"])
def embed():
    """Multipart upload with field 'image'. Returns image/png."""
    if "image" not in request.files:
        return jsonify({"error": "no image file in 'image' field"}), 400

    image_file = request.files["image"]
    img = Image.open(io.BytesIO(image_file.read())).convert("RGB")

    emb = encode_image(img)

    # project into 2D using the fitted PCA
    new_coords = pca.transform(emb.reshape(1, -1))[0]
    x, y = float(new_coords[0]), float(new_coords[1])

    # K nearest neighbors by cosine similarity (dot product on unit vectors)
    sims  = embeddings @ emb
    top_k = np.argsort(sims)[-K_NEIGHBORS:][::-1]
    top_k_sims = sims[top_k]

    buf = render_plot((x, y), top_k, top_k_sims)
    return send_file(buf, mimetype="image/png")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "db_size": int(len(embeddings))})


# === Run ===
if __name__ == "__main__":
    print(f"\nFlask server starting on http://localhost:{PORT}")
    print(f"  POST /embed   submit an image, get a PNG of the scatter plot")
    print(f"  GET  /health  sanity check\n")
    app.run(port=PORT, debug=False)
