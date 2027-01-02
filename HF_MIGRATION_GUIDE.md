# Hugging Face Dataset Migration Guide (`Option B`)

This repository (`Ajikora/zeroera-asset-archive`) is already near GitHub's 1 GB soft limit. Going forward, store heavy media (Touch Interaction MP4s, SubCard interaction WebPs, BGM/voice MP3s, 723+ UI sprites, Story CGs, and NPC Spine packs) in a free public Hugging Face Dataset repository:

- Base URL: `https://huggingface.co/datasets/<username>/zeroera-assets/resolve/main/<path>`
- Direct browser CORS works out of the box (no credit card or billing required).
- Keep only the lightweight frontend code and wiki-embedded Spine/Live2D rigs on GitHub/jsDelivr (required by Miraheze's CSP).

## One-Command Upload

1. Log in to Hugging Face (or create a write token at https://huggingface.co/settings/tokens/new?displayName=zeroera-assets-sync&repoPermissions=repo.write):
   ```bash
   hf auth login
   ```
2. Run the prepared upload script:
   ```bash
   bash drafts/rollout20/upload_to_hf.sh <username>/zeroera-assets
   ```
3. Point `assets.json` entries for offloaded categories to `https://huggingface.co/datasets/<username>/zeroera-assets/resolve/main/...` and bump `MANIFEST_VER` in `index.html`.
