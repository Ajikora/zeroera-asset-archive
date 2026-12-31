#!/usr/bin/env python3
"""Generate assets.json manifest for the ZeroERA Wiki Asset Lookup (GitHub Pages)."""

import json
import os
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.abspath(__file__))

SKIP_FILES = {
    ".DS_Store",
    ".gitignore",
    ".nojekyll",
    "README.md",
    "assets.json",
    "build_manifest.py",
    "index.html",
    "test_viewer.html",
}

SKIP_DIRS = {".git", ".github", "__pycache__"}

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".flac"}
VIDEO_EXTS = {".mp4", ".webm", ".mov"}
SPINE_EXTS = {".skel", ".atlas", ".json"}

CATEGORY_LABELS = {
    "fullart-skins": "Full Art & Skins",
    "tachie": "Tachie (Live Spine)",
    "favorcg": "Favor CG",
    "chibi-idle": "Chibi Idle",
    "chibi-animations": "Chibi Animations",
    "chibi": "Chibi (Base)",
    "chibi-skeletons": "Chibi Skeletons",
    "events": "Events",
    "story-bg": "Story Backgrounds",
    "gifts": "Affinity Gifts",
    "sprites": "UI & Sprites",
    "audio": "Voice & Audio",
    "videos": "Videos",
    "tachie-archive": "Tachie Archive",
}


def classify_ext(ext: str) -> str:
    ext = ext.lower()
    if ext in IMAGE_EXTS:
        return "image"
    if ext in AUDIO_EXTS:
        return "audio"
    if ext in VIDEO_EXTS:
        return "video"
    if ext in SPINE_EXTS:
        return "spine"
    return "other"


def build():
    items = []
    spine_bundles = {}

    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        rel_dir = os.path.relpath(dirpath, ROOT)

        # Track Spine bundles (folders with .atlas + .skel/.json)
        if rel_dir != ".":
            atlas = next((f for f in sorted(filenames) if f.lower().endswith(".atlas")), None)
            skel = next((f for f in sorted(filenames) if f.lower().endswith((".skel", ".json"))), None)
            if atlas and skel:
                parts = rel_dir.replace("\\", "/").split("/")
                if parts[0] in ("tachie", "chibi", "favorcg"):
                    spine_bundles[rel_dir.replace("\\", "/")] = {
                        "type": parts[0],
                        "char": parts[-1],
                        "skel": skel,
                        "atlas": atlas,
                    }

        for fname in sorted(filenames):
            if fname in SKIP_FILES or fname.startswith("."):
                continue
            full_path = os.path.join(dirpath, fname)
            rel_path = os.path.relpath(full_path, ROOT).replace("\\", "/")
            parts = rel_path.split("/")
            category = parts[0] if len(parts) > 1 else "root"
            subcategory = parts[1] if len(parts) > 2 else ""
            subpath = "/".join(parts[:-1])
            _, ext = os.path.splitext(fname)
            ext_lower = ext.lower()
            size = os.path.getsize(full_path)

            entry = {
                "p": rel_path,
                "n": fname,
                "c": category,
                "s": subcategory,
                "t": classify_ext(ext_lower),
                "e": ext_lower.lstrip("."),
                "b": size,
            }
            if subpath in spine_bundles:
                entry["sp"] = spine_bundles[subpath]
            items.append(entry)

    # Compute category counts
    cat_counts = {}
    for it in items:
        cat_counts[it["c"]] = cat_counts.get(it["c"], 0) + 1

    categories = []
    ordered_keys = list(CATEGORY_LABELS.keys()) + sorted(
        k for k in cat_counts if k not in CATEGORY_LABELS
    )
    for k in ordered_keys:
        if k in cat_counts:
            categories.append({
                "id": k,
                "label": CATEGORY_LABELS.get(k, k),
                "count": cat_counts[k],
            })

    manifest = {
        "repo": "Ajikora/zeroera-wiki-assets",
        "branch": "main",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total": len(items),
        "categories": categories,
        "items": items,
    }

    out_path = os.path.join(ROOT, "assets.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"), ensure_ascii=False)

    print(f"Wrote {out_path} ({len(items)} assets across {len(categories)} categories, {os.path.getsize(out_path):,} bytes)")
    for c in categories:
        print(f"  - {c['id']:18s} ({c['label']}): {c['count']}")


if __name__ == "__main__":
    build()
