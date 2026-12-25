---
name: second-brain-sync
description: >-
  Keep vault/ in sync with Coffe POS code: which notes to update for Prisma
  models, API endpoints, POS frontend screens, and architectural decisions, plus
  scripts/validate_vault.py. Use when adding or structurally changing a model,
  API contract, POS workflow, or architecture decision — skip for minor bugfixes.
---

# Coffe POS Second Brain Sync

Enforces documentation integrity across `vault/`.

## 1. When to Sync `vault/`
Update `vault/` **in the same task** ONLY when introducing or structurally modifying a **Prisma model, API contract, POS workflow/UI pattern, or architectural decision**. Skip for minor bugfixes, styling tweaks, or copy edits.

| Changed Component | Target Vault Notes |
| :--- | :--- |
| **New/moved files in `app/api/` or `app/web/`** | `vault/File-Map.md` |
| **Prisma model / API contract** | `vault/20-POS-Domain-Model.md` (and `vault/File-Map.md`) |
| **POS UI / checkout / layout pattern** | `vault/30-POS-Frontend.md` |
| **Architecture / stack / UX decision** | `vault/40-Decisions-Log.md` (use `Templates/Decision.md`) |
| **New domain or major feature** | Create from `vault/Templates/Domain.md` or `Feature.md`; link in `vault/00-Index.md` |

## 2. Style & Verification
- Record concise facts, endpoints, schema fields, and gotchas—no code dumps.
- Link notes with `[[WikiLinks]]` and include `type:` and `last_verified: YYYY-MM-DD` in frontmatter.
- Run `python3 scripts/validate_vault.py` to verify zero broken links, missing paths, or unfilled placeholders.
