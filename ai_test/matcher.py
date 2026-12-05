from typing import List, Dict, Any, Optional
import numpy as np
try:
    from feature_extractor import ResNet50FeatureExtractor
except ImportError:
    from ai_test.feature_extractor import ResNet50FeatureExtractor

class ImageSimilarityMatcher:

    DEFAULT_HIGH_CONFIDENCE = 0.80
    DEFAULT_POTENTIAL_MATCH = 0.65

    def __init__(self, extractor: Optional[ResNet50FeatureExtractor] = None):

        if extractor is None:
            self.extractor = ResNet50FeatureExtractor()
        else:
            self.extractor = extractor

    @staticmethod
    def calculate_cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:

        norm_a = np.linalg.norm(vec_a)
        norm_b = np.linalg.norm(vec_b)

        if norm_a == 0 or norm_b == 0:
            return 0.0

        cos_sim = float(np.dot(vec_a, vec_b) / (norm_a * norm_b))

        return max(-1.0, min(1.0, cos_sim))

    def classify_verdict(self, score: float,
                         high_threshold: float = DEFAULT_HIGH_CONFIDENCE,
                         moderate_threshold: float = DEFAULT_POTENTIAL_MATCH) -> str:

        if score >= high_threshold:
            return "High Match"
        elif score >= moderate_threshold:
            return "Potential Match"
        else:
            return "Low Similarity"

    def match_one_to_many(self,
                          lost_image_path: str,
                          found_image_paths: List[str],
                          high_threshold: float = DEFAULT_HIGH_CONFIDENCE,
                          moderate_threshold: float = DEFAULT_POTENTIAL_MATCH) -> List[Dict[str, Any]]:

        lost_embedding = self.extractor.extract_from_path(lost_image_path)

        candidates = []

        for path in found_image_paths:
            try:
                found_embedding = self.extractor.extract_from_path(path)
                score = self.calculate_cosine_similarity(lost_embedding, found_embedding)
                verdict = self.classify_verdict(score, high_threshold, moderate_threshold)

                percentage = max(0.0, score) * 100.0

                import os
                candidates.append({
                    "found_image_name": os.path.basename(path),
                    "found_image_path": path,
                    "cosine_similarity": round(score, 4),
                    "similarity_percentage": f"{percentage:.2f}%",
                    "match_verdict": verdict
                })
            except Exception as err:
                print(f"[Matcher Warning] Skipping '{path}' due to error: {err}")

        candidates.sort(key=lambda item: item["cosine_similarity"], reverse=True)

        for idx, item in enumerate(candidates, start=1):
            item["rank"] = idx

        return candidates
