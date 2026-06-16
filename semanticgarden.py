from datasets import load_dataset

# loads only 2000 images, no full download
ds = load_dataset("poloclub/diffusiondb", "2k_random_1k", split="train")


