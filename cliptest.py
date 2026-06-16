# 1. Imports
# 2. Load CLIP model + preprocess
# 3. Load 10 images from DiffusionDB
# 4. Encode all 10 images (normalized inside encode_image)
# 5. Fit PCA: reduce 512-D embeddings to 2D coordinates
# 6. Print coordinates + variance explained
# 7. Scatter plot the 10 points


# === IMPORTS ===

import os
import clip
import torch
import numpy as np
from PIL import Image
from sklearn.decomposition import PCA
import matplotlib.pyplot as plt



# === LOAD THE MODEL ===
# clip.load returns (model, preprocess)
# preprocess is a torchvision transform that converts a PIL image into the (3, 224, 224) tensor CLIP expects

device = "cpu"
model, preprocess = clip.load("ViT-B/32", device=device)
model.eval()


# === LOAD DATABASE ===
# Local flower images — already on disk, no download wait.
# To swap to DiffusionDB later, see the commented load_dataset call below.

IMAGE_DIR = "references/flower_dataset"
filenames = sorted(os.listdir(IMAGE_DIR))[:10]
print(f"loaded {len(filenames)} images from {IMAGE_DIR}")

# from datasets import load_dataset
# ds = load_dataset("poloclub/diffusiondb", "2m_random_1k", split="train[:10]", trust_remote_code=True)


# === CREATE EMBEDDINGS ===

def encode_image(pil_image):
    """
    Encode a single image with CLIP.
    Returns a normalized 1-D numpy vector of shape (512,).
    """
    # preprocess image to be normalized tensor
    # unsqueeze(0) adds a batch dimension since the model expects a batch
    image_tensor = preprocess(pil_image).unsqueeze(0).to(device)

    # torch.no_grad disables gradient tracking to saves memory and time 
    with torch.no_grad():
        emb = model.encode_image(image_tensor)   # shape: (1, 512)

    # normalize to unit length, so cosine similarity == dot product
    emb = emb / emb.norm(dim=-1, keepdim=True)

    # detach from autograd graph, move to CPU, convert to numpy
    return emb.cpu().numpy()[0]


# === ENCODE 10 IMAGES EXAMPLE ===

embeddings = []
for fname in filenames:
    path = os.path.join(IMAGE_DIR, fname)
    image = Image.open(path).convert("RGB")
    embeddings.append(encode_image(image))

# combine all batch outputs into a single matrix of shape (N_images, embedding_dim)
embeddings = np.vstack(embeddings)
print(f"embeddings shape: {embeddings.shape}")


# === PCA: ===

pca = PCA(n_components=2)
coords_2d = pca.fit_transform(embeddings)

print(f"\n2D coordinates shape: {coords_2d.shape}")
print(f"variance explained -- PC1: {pca.explained_variance_ratio_[0]:.2%}, "
      f"PC2: {pca.explained_variance_ratio_[1]:.2%}")

print("\n2D coordinates and filenames:")
for i in range(len(coords_2d)):
    x, y = coords_2d[i]
    print(f"  {i}: ({x:+.3f}, {y:+.3f})  --  {filenames[i]}")


# === SCATTER PLOT ===
# Numbered dots. Match each number back to the printed prompt above to interpret
# why two dots ended up close or far. Image-as-marker rendering can come later.

fig, ax = plt.subplots(figsize=(10, 10))
ax.scatter(coords_2d[:, 0], coords_2d[:, 1], s=400, alpha=0.6, color="#7f77dd")

for i in range(len(coords_2d)):
    x, y = coords_2d[i]
    ax.annotate(str(i), (x, y), fontsize=12, ha="center", va="center",
                color="white", fontweight="bold")

ax.set_title("Flower images in CLIP -> PCA space (10 samples)")
ax.set_xlabel(f"PC1 ({pca.explained_variance_ratio_[0]:.2%} variance)")
ax.set_ylabel(f"PC2 ({pca.explained_variance_ratio_[1]:.2%} variance)")
ax.grid(alpha=0.3)
plt.tight_layout()
plt.show()
