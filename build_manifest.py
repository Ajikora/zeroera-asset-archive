#!/usr/bin/env python3
"""Generate assets.json manifest for the ZeroERA Wiki Asset Lookup (GBFAL-style)."""

import json
import os
import re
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
    "live2d.html",
    "live2d-viewer.css",
    "live2d-viewer.js",
    "og-card.png",
    "spine-viewer.css",
    "spine-viewer.js",
    "sw.js",
    "test_viewer.html",
    "viewer.html",
}

SKIP_DIRS = {".git", ".github", "__pycache__", "thumbs", "lib"}

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".flac"}
VIDEO_EXTS = {".mp4", ".webm", ".mov"}
SPINE_EXTS = {".skel", ".atlas", ".json", ".moc3"}

CATEGORY_LABELS = {
    "fullart-skins": "Full Art & Skins",
    "favorcg-hq": "Favor CG (HQ)",
    "tachie": "Tachie (Live Spine)",
    "live2d": "Live2D Models",
    "favorcg": "Favor CG (Raw Atlas)",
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

# Canonical character definitions: id -> (Display Name, Wiki Page, aliases to match in paths)
CHARACTER_DEFS = [
    ("zero", "Zero", "Zero", ["zero", "zerosub1", "tachie2-zero"]),
    ("serval", "Serval", "Serval", ["serval", "servalsub1", "serval-skin", "serval-illustration"]),
    ("severin", "Severin", "Severin", ["severin", "severin-skin"]),
    ("axe", "Axe", "Axe", ["axe", "axesub1", "axe-skin"]),
    ("fang", "Fang", "Fang", ["fang", "fangsub1", "fang-skin", "fang_gumingshi"]),
    ("andoni", "Andoni", "Andoni", ["andoni", "andonisub1", "andoni-skin"]),
    ("coviello", "Coviello", "Coviello", ["coviello"]),
    ("heming", "Heming", "Heming", ["heming", "hemingsub1"]),
    ("igna", "Igna", "Igna", ["igna", "ignasub1"]),
    ("joshua", "Joshua", "Joshua", ["joshua", "joshuasub1"]),
    ("kpw-3", "KPW-3", "KPW-3", ["kpw-3", "kpw-3sub1"]),
    ("laimont", "Laimont", "Laimont", ["laimont", "laimontsub1", "laimont-skin"]),
    ("liufeng", "Liufeng", "Liufeng", ["liufeng", "liufengsub1"]),
    ("mikololo", "Mikololo", "Mikololo", ["mikololo", "mikololoshop"]),
    ("oday", "Oday", "Oday", ["oday", "odaysub1", "oday-skin"]),
    ("opray", "Opray", "Opray", ["opray", "opraysub1"]),
    ("paracel", "Paracel", "Paracel", ["paracel", "scorpion", "scorpionsub1", "paracel-skin"]),
    ("piece", "Piece", "Piece", ["piece", "piecesub1", "piece-skin"]),
    ("ricochet", "Ricochet", "Ricochet", ["ricochet", "ricochetsub1"]),
    ("rtw-5", "RTW-5", "RTW-5", ["rtw-5", "rtw-5sub1"]),
    ("rydon", "Rydon", "Rydon", ["rydon", "rydonsub1", "rydon-skin"]),
    ("sacador", "Sacador", "Sacador", ["sacador", "sacadorsub1", "sacador-skin"]),
    ("tyr", "Tyr", "Tyr", ["tyr"]),
    ("cangqi", "Cang Qi", "Cang Qi", ["cangqi"]),
]

# Story CGs that feature playable characters (multi-character mapping + Character Art tag)
STORY_CG_META = {
    "story-bg/avg_cg_013.webp": {
        "chs": ["laimont", "zero", "opray"],
        "tags": ["Character Art", "Story CG"],
    },
    "story-bg/avg_cg_014.webp": {
        "chs": ["severin"],
        "tags": ["Character Art", "Story CG"],
    },
    "story-bg/avg_cg_015.webp": {
        "chs": ["oday", "severin"],
        "tags": ["Character Art", "Story CG"],
    },
    "story-bg/avg_cg_016.webp": {
        "chs": ["severin"],
        "tags": ["Character Art", "Story CG"],
    },
}

# Build lookup map from token -> char_id
TOKEN_TO_CHAR = {}
for cid, _, _, aliases in CHARACTER_DEFS:
    for a in aliases:
        TOKEN_TO_CHAR[a.lower()] = cid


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


def detect_character(rel_path: str) -> str:
    """Match a repo-relative path to a canonical character id, or '' if general."""
    parts = rel_path.replace("\\", "/").split("/")
    cat = parts[0]
    fname_base = os.path.splitext(parts[-1])[0].lower()

    # Check folder segments first (most reliable)
    for seg in parts[1:-1]:
        seg_l = seg.lower()
        if seg_l in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[seg_l]
        # favorcg-axe-01 -> axe
        m = re.match(r"^favorcg-([a-z0-9-]+)-\d+$", seg_l)
        if m and m.group(1) in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[m.group(1)]
        # Tachie_Sacador, Tachie_LaimontSub1, Tachie_ScorpionSub1 -> sacador / laimont / paracel
        m2 = re.match(r"^tachie_([a-z0-9-]+)$", seg_l)
        if m2 and m2.group(1) in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[m2.group(1)]

    # Check filename patterns for flat folders (fullart-skins, chibi-idle, fight-head, skin-display, chibi-skeletons)
    if cat in ("fullart-skins", "favorcg-hq", "chibi-idle", "chibi-skeletons", "sprites", "events"):
        # Fight_Role_Head_AXE_1 -> axe
        m = re.match(r"^fight_role_head_([a-z0-9-]+)_\d+$", fname_base)
        if m and m.group(1) in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[m.group(1)]
        # SDeckHead_Igna -> igna
        m = re.match(r"^sdeckhead_([a-z0-9-]+)$", fname_base)
        if m and m.group(1) in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[m.group(1)]
        # Prefix match: AXESub1_FullArt-T, Serval_idle, etc.
        prefix = fname_base.split("_")[0]
        if prefix in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[prefix]
        # Strip trailing sub1
        if prefix.endswith("sub1") and prefix[:-4] in TOKEN_TO_CHAR:
            return TOKEN_TO_CHAR[prefix[:-4]]
        # Skin display or skeleton filenames containing character name
        for tok, cid in sorted(TOKEN_TO_CHAR.items(), key=lambda x: -len(x[0])):
            if len(tok) >= 3 and re.search(rf"(^|[_\-]){re.escape(tok)}($|[_\-\d])", fname_base):
                return cid

    return ""


def build():
    items = []
    spine_bundles = {}
    live2d_bundles = {}

    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        rel_dir = os.path.relpath(dirpath, ROOT)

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
            model3 = next((f for f in sorted(filenames) if f.lower().endswith(".model3.json")), None)
            moc3 = next((f for f in sorted(filenames) if f.lower().endswith(".moc3")), None)
            if model3 and moc3:
                parts = rel_dir.replace("\\", "/").split("/")
                if parts[0] == "live2d":
                    mname = parts[-1]
                    th_rel = f"thumbs/live2d/{mname}.webp"
                    live2d_bundles[rel_dir.replace("\\", "/")] = {
                        "model": mname,
                        "file": model3,
                        "moc": moc3,
                        "thumb": th_rel if os.path.exists(os.path.join(ROOT, th_rel)) else "",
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
            char_id = detect_character(rel_path)

            entry = {
                "p": rel_path,
                "n": fname,
                "c": category,
                "s": subcategory,
                "t": classify_ext(ext_lower),
                "e": ext_lower.lstrip("."),
                "b": size,
            }
            story_meta = STORY_CG_META.get(rel_path)
            if story_meta:
                entry["chs"] = list(story_meta["chs"])
                if not char_id and story_meta["chs"]:
                    entry["ch"] = story_meta["chs"][0]
                if story_meta.get("tags"):
                    entry["tags"] = list(story_meta["tags"])
            elif char_id:
                entry["ch"] = char_id
            if subpath in spine_bundles:
                entry["sp"] = spine_bundles[subpath]
            if subpath in live2d_bundles:
                entry["l2d"] = live2d_bundles[subpath]
            if entry["t"] == "image":
                thumb_rel = "thumbs/" + os.path.splitext(rel_path)[0] + ".webp"
                if os.path.exists(os.path.join(ROOT, thumb_rel)):
                    entry["th"] = thumb_rel
            items.append(entry)

    # Build character index metadata
    char_map = {}
    for cid, name, wiki, _ in CHARACTER_DEFS:
        char_map[cid] = {
            "id": cid,
            "name": name,
            "wiki": wiki,
            "portrait": "",
            "chibi": "",
            "count": 0,
            "audioCount": 0,
            "hasSpine": False,
            "hasTidemark": False,
        }

    for it in items:
        cids = it.get("chs") or ([it["ch"]] if it.get("ch") else [])
        for cid in cids:
            if not cid or cid not in char_map:
                continue
            cm = char_map[cid]
            cm["count"] += 1
            if it["t"] == "audio":
                cm["audioCount"] += 1
            if it["p"].startswith("sprites/fight-head/") and not cm["portrait"]:
                cm["portrait"] = it["p"]
            if it["c"] == "chibi-idle" and "sub1" not in it["n"].lower() and not cm["chibi"]:
                cm["chibi"] = it["p"]
            if (it["c"] == "tachie" and "sp" in it) or (it["c"] == "live2d" and "l2d" in it):
                cm["hasSpine"] = True
            if it["c"] == "fullart-skins":
                cm["hasTidemark"] = True

    characters = [cm for cm in char_map.values() if cm["count"] > 0]

    # Category counts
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
        "repo": "Ajikora/zeroera-asset-archive",
        "branch": "main",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total": len(items),
        "characters": characters,
        "categories": categories,
        "items": items,
    }

    out_path = os.path.join(ROOT, "assets.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"), ensure_ascii=False)

    print(f"Wrote {out_path} ({len(items)} assets, {len(characters)} characters, {os.path.getsize(out_path):,} bytes)")
    for cm in characters:
        print(f"  {cm['name']:10s} | total={cm['count']:3d} | audio={cm['audioCount']:2d} | portrait={bool(cm['portrait'])} | chibi={bool(cm['chibi'])}")


if __name__ == "__main__":
    build()
