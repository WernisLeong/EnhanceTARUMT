import os
import io
import base64
import requests
from datetime import datetime
from typing import List, Dict, Any, Optional
import numpy as np
from PIL import Image

from database.connection import db
from models.lost_found import LostFoundItem, LostFoundImage, ItemMatchResult
from ai_test.feature_extractor import ResNet50FeatureExtractor
from ai_test.matcher import ImageSimilarityMatcher

class AiMatchingService:

    _extractor: Optional[ResNet50FeatureExtractor] = None
    _matcher: Optional[ImageSimilarityMatcher] = None
    _embedding_cache: Dict[str, np.ndarray] = {}

    @classmethod
    def get_extractor(cls) -> ResNet50FeatureExtractor:

        if cls._extractor is None:
            print("[AiMatchingService] Initializing ResNet50 Feature Extractor...")
            cls._extractor = ResNet50FeatureExtractor()
        return cls._extractor

    @classmethod
    def get_matcher(cls) -> ImageSimilarityMatcher:

        if cls._matcher is None:
            cls._matcher = ImageSimilarityMatcher(extractor=cls.get_extractor())
        return cls._matcher

    @classmethod
    def load_pil_image(cls, source: str) -> Optional[Image.Image]:

        if not source or not isinstance(source, str):
            return None

        source = source.strip()
        try:

            if source.startswith('data:image/'):
                parts = source.split(',', 1)
                if len(parts) == 2:
                    raw_bytes = base64.b64decode(parts[1])
                    return Image.open(io.BytesIO(raw_bytes)).convert("RGB")

            elif source.startswith('http://') or source.startswith('https://'):
                headers = {'User-Agent': 'TARUMT-AI-Matcher/1.0'}
                resp = requests.get(source, headers=headers, timeout=5)
                if resp.status_code == 200:
                    return Image.open(io.BytesIO(resp.content)).convert("RGB")
                else:
                    print(f"[AiMatchingService Warning] HTTP {resp.status_code} fetching image: {source[:60]}")
                    return None

            elif os.path.exists(source):
                return Image.open(source).convert("RGB")

            else:
                try:
                    raw_bytes = base64.b64decode(source)
                    return Image.open(io.BytesIO(raw_bytes)).convert("RGB")
                except Exception:
                    pass

        except Exception as e:
            print(f"[AiMatchingService Warning] Error decoding image source: {e}")
            return None

        return None

    @classmethod
    def get_embedding_for_image(cls, source: str, cache_key: Optional[str] = None) -> Optional[np.ndarray]:

        key = cache_key or source
        if key in cls._embedding_cache:
            return cls._embedding_cache[key]

        pil_img = cls.load_pil_image(source)
        if pil_img is None:
            return None

        try:
            extractor = cls.get_extractor()
            embedding = extractor.extract_from_image(pil_img)
            cls._embedding_cache[key] = embedding
            return embedding
        except Exception as err:
            print(f"[AiMatchingService Warning] Feature extraction failed: {err}")
            return None

    @classmethod
    def generate_match_id(cls) -> str:

        all_matches = ItemMatchResult.query.all()
        nums = []
        for m in all_matches:
            sid = str(m.match_id or '').strip()
            if sid.startswith('M'):
                try:
                    nums.append(int(sid[1:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1
        return f"M{next_num:08d}"

    @classmethod
    def find_matches_for_lost_item(
        cls,
        lost_item: LostFoundItem,
        similarity_threshold: float = 0.50
    ) -> List[Dict[str, Any]]:

        lost_item_id = lost_item.item_id
        print(f"\n[AiMatchingService] Triggering AI visual search for Lost Item #{lost_item_id} ('{lost_item.title}')...")

        lost_images = [img.image_url for img in lost_item.images if img.image_url]
        if not lost_images and getattr(lost_item, 'image_url', None):
            lost_images = [lost_item.image_url]

        if not lost_images:
            print("[AiMatchingService] No images provided for lost item; skipping AI matching.")
            return []

        lost_embeddings = []
        for img_src in lost_images:
            emb = cls.get_embedding_for_image(img_src, cache_key=img_src)
            if emb is not None:
                lost_embeddings.append(emb)

        if not lost_embeddings:
            print("[AiMatchingService Warning] Could not extract valid embedding from lost item images.")
            return []

        if lost_item.status != 'Pending':
            print(f"[AiMatchingService] Lost Item #{lost_item_id} status is '{lost_item.status}' (not Pending); skipping AI matching.")
            return []

        found_candidates = LostFoundItem.query.filter(
            LostFoundItem.item_type == 'Found',
            LostFoundItem.status == 'Pending',
            LostFoundItem.item_id != lost_item_id
        ).all()

        print(f"[AiMatchingService] Scanning {len(found_candidates)} candidate Found Items across {len(lost_embeddings)} lost photo(s)...")

        matcher = cls.get_matcher()
        matches = []

        for found_item in found_candidates:
            found_id = found_item.item_id
            found_imgs = [img.image_url for img in found_item.images if img.image_url]
            if not found_imgs and getattr(found_item, 'image_url', None):
                found_imgs = [found_item.image_url]

            if not found_imgs:
                continue

            best_score = -1.0
            for l_emb in lost_embeddings:
                for f_img_src in found_imgs:
                    f_emb = cls.get_embedding_for_image(f_img_src, cache_key=f_img_src)
                    if f_emb is not None:
                        score = matcher.calculate_cosine_similarity(l_emb, f_emb)
                        if score > best_score:
                            best_score = score

            if best_score >= similarity_threshold:
                pct = round(best_score * 100, 1)
                verdict = (
                    "High Match" if best_score >= 0.80
                    else ("Potential Match" if best_score >= 0.65 else "Moderate Match")
                )

                existing_match = ItemMatchResult.query.filter_by(
                    lost_item_id=lost_item_id,
                    found_item_id=found_id
                ).first()

                match_id = existing_match.match_id if existing_match else cls.generate_match_id()
                match_status = "Potential" if best_score >= 0.65 else "Low Similarity"

                if existing_match:
                    existing_match.similarity_score = float(best_score)
                    existing_match.match_status = match_status
                else:
                    new_match = ItemMatchResult(
                        match_id=match_id,
                        lost_item_id=lost_item_id,
                        found_item_id=found_id,
                        similarity_score=float(best_score),
                        match_status=match_status
                    )
                    db.session.add(new_match)

                found_dict = found_item.to_dict()
                matches.append({
                    "match_id": match_id,
                    "found_item_id": found_id,
                    "found_item": found_dict,
                    "similarity_score": round(best_score, 4),
                    "similarity_percentage": f"{pct:.1f}%",
                    "percentage_num": pct,
                    "match_verdict": verdict
                })

        try:
            db.session.commit()
        except Exception as e:
            db.session.rollback()
            print(f"[AiMatchingService Warning] Failed to commit match results to DB: {e}")

        matches.sort(key=lambda m: m["similarity_score"], reverse=True)

        for idx, m in enumerate(matches, start=1):
            m["rank"] = idx

        print(f"[AiMatchingService] Found {len(matches)} match(es) with similarity >= {similarity_threshold * 100:.0f}%.")
        return matches

    @classmethod
    def find_matches_for_found_item(
        cls,
        found_item: LostFoundItem,
        similarity_threshold: float = 0.50
    ) -> List[Dict[str, Any]]:

        found_id = found_item.item_id
        print(f"\n[AiMatchingService] Triggering AI visual search for Found Item #{found_id} ('{found_item.title}')...")

        found_imgs = [img.image_url for img in found_item.images if img.image_url]
        if not found_imgs and getattr(found_item, 'image_url', None):
            found_imgs = [found_item.image_url]

        if not found_imgs:
            print("[AiMatchingService] No images provided for found item; skipping AI matching.")
            return []

        found_embeddings = []
        for img_src in found_imgs:
            emb = cls.get_embedding_for_image(img_src, cache_key=img_src)
            if emb is not None:
                found_embeddings.append(emb)

        if not found_embeddings:
            print("[AiMatchingService Warning] Could not extract valid embedding from found item images.")
            return []

        if found_item.status != 'Pending':
            print(f"[AiMatchingService] Found Item #{found_id} status is '{found_item.status}' (not Pending); skipping AI matching.")
            return []

        lost_candidates = LostFoundItem.query.filter(
            LostFoundItem.item_type == 'Lost',
            LostFoundItem.status == 'Pending',
            LostFoundItem.item_id != found_id
        ).all()

        print(f"[AiMatchingService] Scanning {len(lost_candidates)} candidate Lost Items across {len(found_embeddings)} found photo(s)...")

        matcher = cls.get_matcher()
        matches = []

        for lost_item in lost_candidates:
            lost_id = lost_item.item_id
            lost_imgs = [img.image_url for img in lost_item.images if img.image_url]
            if not lost_imgs and getattr(lost_item, 'image_url', None):
                lost_imgs = [lost_item.image_url]

            if not lost_imgs:
                continue

            best_score = -1.0
            for f_emb in found_embeddings:
                for l_img_src in lost_imgs:
                    l_emb = cls.get_embedding_for_image(l_img_src, cache_key=l_img_src)
                    if l_emb is not None:
                        score = matcher.calculate_cosine_similarity(f_emb, l_emb)
                        if score > best_score:
                            best_score = score

            if best_score >= similarity_threshold:
                pct = round(best_score * 100, 1)
                verdict = (
                    "High Match" if best_score >= 0.80
                    else ("Potential Match" if best_score >= 0.65 else "Moderate Match")
                )

                existing_match = ItemMatchResult.query.filter_by(
                    lost_item_id=lost_id,
                    found_item_id=found_id
                ).first()

                match_id = existing_match.match_id if existing_match else cls.generate_match_id()
                match_status = "Potential" if best_score >= 0.65 else "Low Similarity"

                if existing_match:
                    existing_match.similarity_score = float(best_score)
                    existing_match.match_status = match_status
                else:
                    new_match = ItemMatchResult(
                        match_id=match_id,
                        lost_item_id=lost_id,
                        found_item_id=found_id,
                        similarity_score=float(best_score),
                        match_status=match_status
                    )
                    db.session.add(new_match)

                lost_dict = lost_item.to_dict()
                matches.append({
                    "match_id": match_id,
                    "counterpart_item_id": lost_id,
                    "counterpart_item": lost_dict,
                    "found_item_id": found_id,
                    "lost_item_id": lost_id,
                    "similarity_score": round(best_score, 4),
                    "similarity_percentage": f"{pct:.1f}%",
                    "percentage_num": pct,
                    "match_verdict": verdict,
                    "match_status": match_status
                })

        try:
            db.session.commit()
        except Exception as e:
            db.session.rollback()
            print(f"[AiMatchingService Warning] Failed to commit match results to DB: {e}")

        matches.sort(key=lambda m: m["similarity_score"], reverse=True)
        for idx, m in enumerate(matches, start=1):
            m["rank"] = idx

        print(f"[AiMatchingService] Found {len(matches)} match(es) for Found Item.")
        return matches

    @classmethod
    def search_matches_by_image(
        cls,
        image_source: str,
        target_type: str = 'Found',
        similarity_threshold: float = 0.50
    ) -> List[Dict[str, Any]]:
        """
        Direct AI visual search for Mobile apps.
        Compares an uploaded image (base64 or URL) against all pending items of target_type in the database.
        """
        if not image_source:
            return []

        query_emb = cls.get_embedding_for_image(image_source)
        if query_emb is None:
            print("[AiMatchingService Warning] Failed to generate embedding for query image.")
            return []

        candidates = LostFoundItem.query.filter(
            LostFoundItem.item_type == target_type,
            LostFoundItem.status == 'Pending'
        ).all()

        print(f"[AiMatchingService] Direct AI visual search against {len(candidates)} {target_type} item(s)...")

        matcher = cls.get_matcher()
        matches = []

        for item in candidates:
            item_imgs = [img.image_url for img in item.images if img.image_url]
            if not item_imgs and getattr(item, 'image_url', None):
                item_imgs = [item.image_url]

            if not item_imgs:
                continue

            best_score = -1.0
            for img_src in item_imgs:
                emb = cls.get_embedding_for_image(img_src, cache_key=img_src)
                if emb is not None:
                    score = matcher.calculate_cosine_similarity(query_emb, emb)
                    if score > best_score:
                        best_score = score

            if best_score >= similarity_threshold:
                pct = round(best_score * 100, 1)
                verdict = (
                    "High Match" if best_score >= 0.80
                    else ("Potential Match" if best_score >= 0.65 else "Moderate Match")
                )
                matches.append({
                    "item_id": item.item_id,
                    "item": item.to_dict(),
                    "similarity_score": round(best_score, 4),
                    "similarity_percentage": f"{pct:.1f}%",
                    "percentage_num": pct,
                    "match_verdict": verdict
                })

        matches.sort(key=lambda m: m["similarity_score"], reverse=True)
        for idx, m in enumerate(matches, start=1):
            m["rank"] = idx

        return matches
