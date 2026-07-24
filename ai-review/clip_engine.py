"""Shared lazy CLIP engine (open_clip ViT-B-32) with aggressive caching.

Performance model:
  * The model loads ONCE (lazy singleton, or eagerly via warmup() at startup).
  * The IMAGE is encoded ONCE per file (LRU cache keyed by path) — every
    zero-shot check afterwards (scene, category, safety, logo) is just a
    matrix multiply against cached text features: microseconds, not seconds.
  * TEXT prompts are encoded once per unique prompt-tuple and cached forever.

Degrades gracefully (returns None / empty results) when open_clip isn't
installed, so the pipeline never crashes.
"""
from __future__ import annotations

import time
from functools import lru_cache
from typing import Dict, List, Optional, Tuple

import utils

_model = None
_preprocess = None
_tokenizer = None
_failed = False


def _get() -> Tuple[Optional[object], Optional[object], Optional[object]]:
    global _model, _preprocess, _tokenizer, _failed
    if _model is not None:
        return _model, _preprocess, _tokenizer
    if _failed or not utils.module_available("open_clip"):
        return None, None, None
    try:
        import open_clip  # noqa: WPS433 - intentional lazy import
        import torch  # noqa: WPS433,F401

        started = time.time()
        model, _, preprocess = open_clip.create_model_and_transforms(
            "ViT-B-32", pretrained="laion2b_s34b_b79k"
        )
        model.eval()
        tokenizer = open_clip.get_tokenizer("ViT-B-32")
        _model, _preprocess, _tokenizer = model, preprocess, tokenizer
        utils.logger.info("CLIP loaded in %.1fs", time.time() - started)
        return _model, _preprocess, _tokenizer
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("CLIP unavailable: %s", exc)
        _failed = True
        return None, None, None


def available() -> bool:
    return _get()[0] is not None


def warmup() -> bool:
    """Force-load the model (called from the FastAPI startup hook)."""
    return available()


@lru_cache(maxsize=8)
def _image_features(path: str):
    """Encode an image once; reused by every zero-shot check in the review."""
    model, preprocess, _ = _get()
    if model is None:
        return None
    import torch

    image = preprocess(utils.load_pil(path).convert("RGB")).unsqueeze(0)
    with torch.no_grad():
        features = model.encode_image(image)
        features /= features.norm(dim=-1, keepdim=True)
    return features


@lru_cache(maxsize=64)
def _text_features(prompts: Tuple[str, ...]):
    """Encode a prompt set once; prompt sets are static so this hits forever."""
    model, _, tokenizer = _get()
    if model is None:
        return None
    import torch

    text = tokenizer(list(prompts))
    with torch.no_grad():
        features = model.encode_text(text)
        features /= features.norm(dim=-1, keepdim=True)
    return features


def classify(image_path: str, prompts: List[str]) -> Optional[Dict[str, float]]:
    """Zero-shot classification: softmax probability per prompt.

    Returns {prompt: probability} or None when CLIP is unavailable.
    """
    try:
        image_features = _image_features(image_path)
        text_features = _text_features(tuple(prompts))
        if image_features is None or text_features is None:
            return None
        import torch  # noqa: WPS433

        with torch.no_grad():
            probs = (100.0 * image_features @ text_features.T).softmax(dim=-1).squeeze(0)
        return {prompt: float(prob) for prompt, prob in zip(prompts, probs.tolist())}
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("CLIP classify failed: %s", exc)
        return None


def rank(image_path: str, labels: List[str], template: str = "a photo of {}", top_k: int = 3) -> List[str]:
    """Top-k labels by similarity (used for scene tags)."""
    result = classify(image_path, [template.format(label) for label in labels])
    if not result:
        return []
    ordered = sorted(zip(labels, result.values()), key=lambda pair: pair[1], reverse=True)
    return [label for label, _ in ordered[:top_k]]


def embedding(image_path: str) -> Optional[List[float]]:
    """L2-normalized image embedding as a plain float list (512-dim for
    ViT-B-32), for persistence and downstream cosine-similarity search.

    Independent of AI_PROFILE — the "fast" review profile skips CLIP for
    speed, but this is called from its own endpoint outside the review's hot
    path, so it lazy-loads CLIP on first call regardless of profile."""
    try:
        features = _image_features(image_path)
        if features is None:
            return None
        return features.squeeze(0).tolist()
    except Exception as exc:  # noqa: BLE001
        utils.logger.warning("CLIP embedding failed: %s", exc)
        return None


def clear_image_cache() -> None:
    """Drop cached image embeddings (paths are temp/one-shot per review)."""
    _image_features.cache_clear()
