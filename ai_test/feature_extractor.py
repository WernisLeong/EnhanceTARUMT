import os
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'

from typing import List
import numpy as np
from PIL import Image

from tensorflow.keras.applications.resnet50 import ResNet50, preprocess_input
from tensorflow.keras.preprocessing import image as keras_image

class ResNet50FeatureExtractor:

    FEATURE_DIM: int = 2048
    TARGET_SIZE: tuple = (224, 224)

    def __init__(self):

        print("[FeatureExtractor] Loading pre-trained ResNet50 (TensorFlow Keras, ImageNet weights)...")

        self.model = ResNet50(weights='imagenet', include_top=False, pooling='avg')

        actual_dim = self.model.output_shape[-1]
        if actual_dim != self.FEATURE_DIM:
            raise ValueError(f"Unexpected feature dimension: expected {self.FEATURE_DIM}, got {actual_dim}")

        print(f"[FeatureExtractor] Model successfully initialized. Feature vector dimension: {actual_dim}.")

    def extract_from_path(self, image_path: str) -> np.ndarray:

        if not os.path.exists(image_path):
            raise FileNotFoundError(f"Image file not found: {image_path}")

        try:

            img = keras_image.load_img(
                image_path,
                color_mode="rgb",
                target_size=self.TARGET_SIZE,
                interpolation="bilinear"
            )
        except Exception as e:
            raise RuntimeError(f"Error loading image {image_path}: {e}")

        return self._extract(img)

    def extract_from_image(self, pil_image: Image.Image) -> np.ndarray:

        resample_filter = getattr(Image.Resampling, 'BILINEAR', Image.BILINEAR)
        img = pil_image.convert("RGB").resize(self.TARGET_SIZE, resample=resample_filter)
        return self._extract(img)

    def _extract(self, pil_img: Image.Image) -> np.ndarray:

        x = keras_image.img_to_array(pil_img, dtype="float32")

        x = np.expand_dims(x, axis=0)

        x = preprocess_input(x)

        features = self.model.predict(x, verbose=0)

        if features is None or getattr(features, 'shape', None) != (1, self.FEATURE_DIM):
            raise ValueError(
                f"Invalid model output shape: expected (1, {self.FEATURE_DIM}), got {getattr(features, 'shape', None)}"
            )

        embedding = features[0].astype(np.float32)

        if not np.all(np.isfinite(embedding)):
            raise ValueError("Feature extractor produced non-finite values (NaN or Inf).")

        norm = float(np.linalg.norm(embedding))
        if norm <= 1e-12:
            raise ValueError("Zero or negligible embedding norm detected; unable to compute L2-normalized vector.")

        normalized_embedding = (embedding / norm).astype(np.float32)

        if normalized_embedding.shape != (self.FEATURE_DIM,):
            raise ValueError(f"Resulting embedding has invalid shape: {normalized_embedding.shape}")

        return normalized_embedding

    def extract_batch(self, image_paths: List[str]) -> List[np.ndarray]:

        embeddings = []
        for path in image_paths:
            embeddings.append(self.extract_from_path(path))
        return embeddings
