import marimo

__generated_with = "0.20.4"
app = marimo.App(width="medium")


@app.cell
def _():
    from transformers import ViTModel, ViTImageProcessor  # <-- changed
    import torch
    from PIL import Image
    import numpy as np
    from pathlib import Path

    model_name = "google/vit-base-patch16-224"
    feature_extractor = ViTImageProcessor.from_pretrained(model_name)  # <-- changed
    model = ViTModel.from_pretrained(model_name)
    model.eval()

    def extract_vit_features(image_paths, batch_size=32):
        all_features = []
    
        for i in range(0, len(image_paths), batch_size):
            batch_paths = image_paths[i:i+batch_size]
            images = [Image.open(p).convert("RGB") for p in batch_paths]
        
            # Preprocess
            inputs = feature_extractor(images=images, return_tensors="pt")
        
            # Forward pass — no gradients needed
            with torch.no_grad():
                outputs = model(**inputs)
        
            # CLS token = outputs.last_hidden_state[:, 0, :]
            # Shape: (batch_size, 768) for vit-base
            cls_embeddings = outputs.last_hidden_state[:, 0, :].numpy()
            all_features.append(cls_embeddings)
    
        return np.vstack(all_features)  # shape: (N, 768)

    image_paths = list(Path("only_drawings").glob("*.jpg"))
    features = extract_vit_features(image_paths)
    return (features,)


@app.cell
def _(features):
    import umap

    reducer = umap.UMAP(n_components=3, metric='cosine')
    embedding_3d = reducer.fit_transform(features)
    return (embedding_3d,)


@app.cell
def _(embedding_3d):
    import pandas as pd
    embedding_df = pd.DataFrame(embedding_3d, columns=["x", "y", "z"])
    embedding_df
    return (embedding_df,)


@app.cell
def _():
    import pyarrow as pa
    import pyarrow.ipc as ipc

    def save_as_arrow(df, filename):
        table = pa.Table.from_pandas(df, preserve_index=False)
        with ipc.new_file(f".//{filename}", table.schema) as writer:
            writer.write_table(table)


    return (save_as_arrow,)


@app.cell
def _(embedding_df, save_as_arrow):
    save_as_arrow(embedding_df, "drawings-embedding.arrow")
    return


@app.cell
def _():
    return


if __name__ == "__main__":
    app.run()
