import marimo

__generated_with = "0.20.4"
app = marimo.App(width="medium")


@app.cell
def _():
    import torch
    import numpy as np
    import pandas as pd
    from pathlib import Path
    from PIL import Image
    from tqdm import tqdm
    from transformers import CLIPModel, CLIPProcessor
    import umap

    return CLIPModel, CLIPProcessor, Image, Path, np, pd, torch, tqdm, umap


@app.cell
def _(CLIPModel, CLIPProcessor, torch):
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")

    model_name = "openai/clip-vit-base-patch32"
    processor = CLIPProcessor.from_pretrained(model_name)
    model = CLIPModel.from_pretrained(model_name).to(device)
    model.eval()
    return device, model, processor


@app.cell
def _(Path):
    image_paths = [
        p for p in Path("only_drawings").rglob("*")
        if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    ]
    return (image_paths,)


@app.cell
def _(Image, device, image_paths, model, np, processor, torch, tqdm):
    def extract_clip_features(image_paths, batch_size=64):
        all_features = []

        for i in tqdm(range(0, len(image_paths), batch_size)):
            batch_paths = image_paths[i:i+batch_size]
            images = [Image.open(p).convert("RGB") for p in batch_paths]
            inputs = processor(images=images, return_tensors="pt", padding=True)

            with torch.no_grad():
                outputs = model.vision_model(pixel_values=inputs["pixel_values"].to(device))
                features = outputs.pooler_output
                features = features / features.norm(dim=-1, keepdim=True)

            all_features.append(features.cpu().numpy())

        return np.vstack(all_features)

    features = extract_clip_features(image_paths)
    return (features,)


@app.cell
def _(features, umap):
    reducer = umap.UMAP(
        n_components=3,
        n_neighbors=30,
        min_dist=0.0,
        metric='cosine',
        random_state=42,
        verbose=True
    )
    embedding = reducer.fit_transform(features)
    return (embedding,)


@app.cell
def _(embedding, pd):
    df = pd.DataFrame(embedding, columns=["x", "y", "z"])
    return (df,)


@app.cell
def _():
    import pyarrow as pa
    import pyarrow.ipc as ipc

    def save_as_arrow(df, filename):
        table = pa.Table.from_pandas(df, preserve_index=False)
        with ipc.new_file(f"./{filename}", table.schema) as writer:
            writer.write_table(table)

    return (save_as_arrow,)


@app.cell
def _(df, save_as_arrow):
    save_as_arrow(df, "drawings-embedding-clip.arrow")
    return


@app.cell
def _():
    return


if __name__ == "__main__":
    app.run()
