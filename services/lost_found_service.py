from datetime import datetime
from utils.timezone import utc_now, myt_now
from models.lost_found import LostFoundItem, LostFoundImage, ItemMatchResult
from database.connection import db
from services.activity_log_service import ActivityLogService
from services.firebase_service import FirebaseService

class LostFoundService:

    @staticmethod
    def generate_item_id():
        all_items = LostFoundItem.query.all()
        nums = []
        for item in all_items:
            sid = str(item.item_id or '').strip()
            if sid.startswith('LF'):
                try:
                    nums.append(int(sid[2:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1
        return f"LF{next_num:08d}"

    @staticmethod
    def generate_image_id(offset=0):
        all_images = LostFoundImage.query.all()
        nums = []
        for img in all_images:
            sid = str(img.image_id or '').strip()
            if sid.startswith('LFIMG'):
                try:
                    nums.append(int(sid[5:]))
                except (ValueError, TypeError):
                    pass
            elif sid.isdigit():
                nums.append(int(sid))
        next_num = max(nums, default=0) + 1 + offset
        return f"LFIMG{next_num:08d}"

    @staticmethod
    def create_item(item_data, current_user=None):
        title = (item_data.get('title') or '').strip()
        item_type = (item_data.get('item_type') or 'Lost').strip().capitalize()
        category = (item_data.get('category') or 'Personal Belongings').strip()
        location = (item_data.get('location') or '').strip()
        date_reported = (item_data.get('date_reported') or '').strip()
        description = (item_data.get('description') or '').strip()

        images_input = item_data.get('images') or []
        single_image = item_data.get('image_url')
        if not images_input and single_image:
            images_input = [single_image]

        if not title:
            return None, "Item title is required."
        if not location:
            return None, "Location is required."
        if not date_reported:
            date_reported = myt_now().strftime('%Y-%m-%d')
        else:
            try:
                parsed_date = datetime.strptime(date_reported[:10], '%Y-%m-%d').date()
                if parsed_date > myt_now().date():
                    return None, "Lost / Found date cannot be in the future."
            except ValueError:
                return None, "Invalid date format. Please use YYYY-MM-DD."

        user_id = item_data.get('user_id') or item_data.get('author_id')
        if not user_id and current_user:
            if isinstance(current_user, dict):
                user_id = current_user.get('user_id') or current_user.get('id') or current_user.get('role_id')
            else:
                user_id = getattr(current_user, 'user_id', None) or getattr(current_user, 'id', None) or getattr(current_user, 'role_id', None)

        item_id = item_data.get('item_id') or item_data.get('id') or LostFoundService.generate_item_id()

        new_item = LostFoundItem(
            item_id=item_id,
            user_id=user_id,
            item_type=item_type,
            title=title,
            category=category,
            description=description,
            location=location,
            date_reported=date_reported,
            status='Pending'
        )

        db.session.add(new_item)
        db.session.flush()

        # Only save valid images (do not insert dummy 1x1 green placeholders)
        valid_imgs = [
            u for u in images_input 
            if u and isinstance(u, str) and 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ' not in u
        ]

        for idx, img_url in enumerate(valid_imgs):
            img_id = LostFoundService.generate_image_id(offset=idx)
            lf_img = LostFoundImage(
                image_id=img_id,
                item_id=new_item.item_id,
                image_url=img_url
            )
            db.session.add(lf_img)
            db.session.flush()

        db.session.commit()

        item_dict = new_item.to_dict()

        ai_matches = []
        if item_type == 'Lost' and images_input:
            try:
                from services.ai_matching_service import AiMatchingService
                ai_matches = AiMatchingService.find_matches_for_lost_item(new_item, similarity_threshold=0.50)
            except Exception as e:
                print(f"[LostFoundService] AI image matching error: {e}")

        item_dict['ai_matches'] = ai_matches

        admin_name = current_user.get('name', 'Faculty Administrator') if isinstance(current_user, dict) else (getattr(current_user, 'name', 'Faculty Administrator') if current_user else 'Faculty Administrator')
        ActivityLogService.log_action(
            admin_name,
            'LOST_FOUND_CREATE',
            f"Created new Lost & Found {item_type} record ID #{new_item.item_id} ('{title}') at '{location}'."
        )
        FirebaseService.sync_status_update('lost_found_items', new_item.item_id, item_dict)
        return item_dict, None

    @staticmethod
    def get_all_items(item_type=None, status=None, limit=None):
        from sqlalchemy.orm import joinedload
        query = LostFoundItem.query.options(
            joinedload(LostFoundItem.user),
            joinedload(LostFoundItem.images)
        )
        if item_type and item_type.lower() != 'all':
            query = query.filter(LostFoundItem.item_type == item_type.capitalize())
        if status and status.lower() != 'all':
            from sqlalchemy import func
            query = query.filter(func.lower(LostFoundItem.status) == status.strip().lower())

        query = query.order_by(LostFoundItem.item_id.desc())
        if limit and limit > 0:
            query = query.limit(limit)

        items = query.all()
        return [i.to_dict(include_matched=False, include_images=False) for i in items]

    @staticmethod
    def _find_item(item_id):
        sid = str(item_id).strip()
        item = LostFoundItem.query.get(sid)
        if not item and sid.isdigit():
            padded = f"LF{int(sid):08d}"
            item = LostFoundItem.query.get(padded)
        return item

    @staticmethod
    def get_matches_for_item(item_or_id):
        """
        Returns all stored match results for an item from MySQL `item_match_results`
        and Firestore `lost_found_matches` (plus `matched_item_id` fallback).
        - For a Lost item: counterpart = Found item -> "Potential Match"
        - For a Found item: counterpart = Lost item -> "Potential Owner Match"
        Excludes Dismissed / Unmatched / Rejected matches and Deleted counterparts.
        """
        item = item_or_id if isinstance(item_or_id, LostFoundItem) else LostFoundService._find_item(item_or_id)
        if not item:
            return []

        item_id = str(item.item_id).strip()
        is_lost = str(item.item_type or '').strip().lower() == 'lost'
        item_status_low = str(item.status or '').strip().lower()

        # Closed items should not return match results
        if item_status_low == 'closed':
            return []

        excluded_match_statuses = {'dismissed', 'unmatched', 'rejected'}
        formatted_matches = []
        seen_counterparts = set()

        # 1. Query MySQL `item_match_results` (check both lost_item_id and found_item_id for safety)
        db_matches = ItemMatchResult.query.filter(
            db.or_(
                ItemMatchResult.lost_item_id == item_id,
                ItemMatchResult.found_item_id == item_id
            )
        ).order_by(ItemMatchResult.similarity_score.desc()).all()

        for m in db_matches:
            m_status_low = str(m.match_status or '').strip().lower()
            if m_status_low in excluded_match_statuses:
                continue

            row_is_lost = (str(m.lost_item_id).strip() == item_id)
            counterpart = m.found_item if row_is_lost else m.lost_item
            if not counterpart:
                continue
            if str(counterpart.status or '').strip().lower() == 'deleted':
                continue

            cp_id = str(counterpart.item_id).strip()
            if cp_id in seen_counterparts:
                continue

            score = m.similarity_score if m.similarity_score is not None else 0.0
            if score > 1.0:
                score = score / 100.0
            if score < 0.50 and m_status_low not in ('matched', 'confirmed', 'claimed'):
                continue

            seen_counterparts.add(cp_id)
            pct = round(score * 100, 1)

            if row_is_lost:
                verdict = "High Match" if score >= 0.80 else ("Potential Match" if score >= 0.65 else "Moderate Match")
                match_role = "Potential Match"
            else:
                verdict = "Potential Owner Match"
                match_role = "Potential Owner Match"

            formatted_matches.append({
                "match_id": m.match_id,
                "counterpart_item_id": cp_id,
                "counterpart_item": counterpart.to_dict(include_matched=False, include_images=True),
                "similarity_score": round(score, 4),
                "similarity_percentage": f"{pct:.1f}%",
                "percentage_num": pct,
                "match_status": m.match_status,
                "match_verdict": verdict,
                "match_role": match_role,
                "created_at": m.created_at.strftime('%Y-%m-%d %H:%M:%S') if m.created_at else None
            })

        # 2. Query Firestore collection `lost_found_matches` (check both lost_item_id & found_item_id)
        try:
            from services.firebase_service import FirebaseService
            fs = FirebaseService.get_firestore_client()
            if fs:
                fs_queries = [
                    ('lost_item_id', 'found_item_id', True),
                    ('found_item_id', 'lost_item_id', False),
                ]
                for query_field, counterpart_field, row_is_lost in fs_queries:
                    fs_docs = fs.collection('lost_found_matches').where(query_field, '==', item_id).stream()
                    for d in fs_docs:
                        data = d.to_dict() or {}
                        fs_status = str(data.get('status') or 'Potential').strip()
                        fs_status_low = fs_status.lower()
                        if fs_status_low in excluded_match_statuses or fs_status_low == 'closed':
                            continue

                        cp_id = str(data.get(counterpart_field) or '').strip()
                        if not cp_id or cp_id in seen_counterparts:
                            continue

                        cp_item = LostFoundService._find_item(cp_id)
                        if not cp_item:
                            continue
                        if str(cp_item.status or '').strip().lower() == 'deleted':
                            continue

                        seen_counterparts.add(cp_id)
                        raw_score = data.get('similarity_score')
                        if raw_score is not None:
                            score = float(raw_score)
                            if score > 1.0:
                                score = score / 100.0
                            pct = round(score * 100, 1)
                            sim_pct_str = f"{pct:.1f}%"
                        else:
                            score = None
                            pct = None
                            sim_pct_str = None

                        role = "Potential Match" if row_is_lost else "Potential Owner Match"
                        verdict = fs_status if fs_status_low not in ('potential', '') else role

                        formatted_matches.append({
                            "match_id": d.id,
                            "counterpart_item_id": cp_item.item_id,
                            "counterpart_item": cp_item.to_dict(include_matched=False, include_images=True),
                            "similarity_score": round(score, 4) if score is not None else None,
                            "similarity_percentage": sim_pct_str,
                            "percentage_num": pct,
                            "match_status": fs_status,
                            "match_verdict": verdict,
                            "match_role": role,
                            "created_at": data.get('updated_at')
                        })
        except Exception as e:
            print(f"[LostFoundService Warning] Firestore match merge: {e}")

        # 3. Fallback: include item.matched_item_id if linked directly and not already listed
        if item.matched_item_id:
            cp_id = str(item.matched_item_id).strip()
            if cp_id and cp_id not in seen_counterparts:
                cp_item = LostFoundService._find_item(cp_id)
                if cp_item and str(cp_item.status or '').strip().lower() != 'deleted':
                    seen_counterparts.add(cp_id)
                    role = "Match Result" if item_status_low in ('matched', 'claimed') else ("Potential Match" if is_lost else "Potential Owner Match")
                    verdict = "Claimed" if item_status_low == 'claimed' else ("Matched" if item_status_low == 'matched' else role)
                    formatted_matches.append({
                        "match_id": f"LINK_{item_id}_{cp_id}",
                        "counterpart_item_id": cp_item.item_id,
                        "counterpart_item": cp_item.to_dict(include_matched=False, include_images=True),
                        "similarity_score": None,
                        "similarity_percentage": None,
                        "percentage_num": None,
                        "match_status": item.status,
                        "match_verdict": verdict,
                        "match_role": role,
                        "created_at": None
                    })

        # 4. If item status is already Matched or Claimed, show ONLY its confirmed Match Result
        #    without "Potential Match" / "Potential Owner Match" labels or unrelated potential candidates
        if item_status_low in ('matched', 'claimed'):
            linked_id = str(item.matched_item_id or '').strip()
            if linked_id:
                linked_only = [m for m in formatted_matches if str(m.get("counterpart_item_id") or '').strip() == linked_id]
                if linked_only:
                    formatted_matches = linked_only
            final_verdict = "Claimed" if item_status_low == 'claimed' else "Matched"
            for m in formatted_matches:
                m["match_role"] = "Match Result"
                m["match_verdict"] = final_verdict

        formatted_matches.sort(key=lambda x: (x.get("similarity_score") if x.get("similarity_score") is not None else -1), reverse=True)
        for idx, m in enumerate(formatted_matches, start=1):
            m["rank"] = idx

        return formatted_matches

    @staticmethod
    def get_item_by_id(item_id, include_matches=True):
        item = LostFoundService._find_item(item_id)
        if not item:
            return None
        data = item.to_dict(include_matched=True, include_images=True)
        if include_matches:
            data['matching_results'] = LostFoundService.get_matches_for_item(item)
        return data

    @staticmethod
    def scan_ai_matches(item_id):
        item = LostFoundService._find_item(item_id)
        if not item:
            return None, "Item record not found."

        if item.status != 'Pending':
            return None, f"AI Visual Matching is only available for items with Pending status (Current status: {item.status})."

        from services.ai_matching_service import AiMatchingService
        try:
            if item.item_type == 'Lost':
                matches = AiMatchingService.find_matches_for_lost_item(item, similarity_threshold=0.50)
            else:
                matches = AiMatchingService.find_matches_for_found_item(item, similarity_threshold=0.50)
            return matches, None
        except Exception as e:
            return None, f"AI scanning failed: {e}"
