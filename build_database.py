"""
Created by Claude
build_database.py — one-time preprocessing for the semantic garden.

Loads the DiffusionDB 1k subset, embeds every image with CLIP, fits PCA to
reduce 512-D embeddings to 2D coordinates, and saves everything to disk.
Run once (overnight is fine). After this, the Flask server can load the
saved artifacts instantly at startup instead of re-encoding 1000 images.

Run:
    python build_database.py

Outputs (created under data/):
    embeddings.npz   numpy archive with:
                       embeddings   (1000, 512)   unit-normalised CLIP image vectors
                       coords_2d    (1000, 2)     PCA-reduced 2D coordinates
                       prompts      (1000,)       text prompts (object array of strings)
    pca.pkl          pickled sklearn PCA model — used at runtime to project
                     a new drawing's embedding into the same 2D space.

Expected runtime: ~5-15 min download (first run only) + ~3-8 min encoding on CPU.
"""

import os
import pickle
import time

import clip
import torch
import numpy as np
from datasets import load_dataset
from sklearn.decomposition import PCA


# === Config ===
N_IMAGES   = 1000
OUTPUT_DIR = "data"
DEVICE     = "cpu"
MODEL_NAME = "ViT-B/32"


# === Setup ===
os.makedirs(OUTPUT_DIR, exist_ok=True)


# === Load CLIP ===
print(f"Loading CLIP {MODEL_NAME} on {DEVICE}...")
model, preprocess = clip.load(MODEL_NAME, device=DEVICE)
model.eval()
print("CLIP loaded.")


# === Load DiffusionDB ===
# First run downloads ~600 MB into ~/.cache/huggingface/. Cached after that.
print(f"\nLoading DiffusionDB ({N_IMAGES} images)... (this may take a while on first run)")
ds = load_dataset(
    "poloclub/diffusiondb",
    "2m_random_1k",
    split=f"train[:{N_IMAGES}]",
    trust_remote_code=True,
)
print(f"Dataset loaded: {len(ds)} items")


# === Encode every image ===
def encode_image(pil_image):
    image_tensor = preprocess(pil_image).unsqueeze(0).to(DEVICE)
    with torch.no_grad():
        emb = model.encode_image(image_tensor)
    emb = emb / emb.norm(dim=-1, keepdim=True)
    return emb.cpu().numpy()[0]


print(f"\nEncoding {len(ds)} images with CLIP...")
t0 = time.time()
embeddings = np.zeros((len(ds), 512), dtype=np.float32)
prompts    = []

for i in range(len(ds)):
    image = ds[i]["image"].convert("RGB")
    embeddings[i] = encode_image(image)
    prompts.append(ds[i]["prompt"])

    # progress every 50 images so you can see it's alive
    if (i + 1) % 50 == 0 or (i + 1) == len(ds):
        elapsed = time.time() - t0
        rate    = (i + 1) / elapsed
        eta_s   = (len(ds) - i - 1) / rate if rate > 0 else 0
        print(f"  {i + 1:>4}/{len(ds)}  ({rate:.1f} img/sec, ~{eta_s:.0f}s remaining)")

print(f"Done encoding. Total: {time.time() - t0:.0f}s")


# === Fit PCA: 512-D -> 2-D ===
print("\nFitting PCA (512 -> 2)...")
pca = PCA(n_components=2)
coords_2d = pca.fit_transform(embeddings)
print(f"Variance explained — PC1: {pca.explained_variance_ratio_[0]:.2%}, "
      f"PC2: {pca.explained_variance_ratio_[1]:.2%}")


# === Save artifacts ===
print(f"\nSaving to {OUTPUT_DIR}/")

emb_path = os.path.join(OUTPUT_DIR, "embeddings.npz")
np.savez(
    emb_path,
    embeddings=embeddings,
    coords_2d=coords_2d,
    prompts=np.array(prompts, dtype=object),
)
print(f"  {emb_path}  ({len(prompts)} entries)")

pca_path = os.path.join(OUTPUT_DIR, "pca.pkl")
with open(pca_path, "wb") as f:
    pickle.dump(pca, f)
print(f"  {pca_path}")

print("\nDone. The Flask server can load these at startup instead of re-encoding.")
