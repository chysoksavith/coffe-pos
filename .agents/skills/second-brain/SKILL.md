---
name: second-brain
description: >-
  Query and maintain the Coffe POS Obsidian Second Brain in vault/. Use at the
  start of a task to load minimal project context from vault/00-Index.md, or
  after architectural, schema, or UX decisions to keep vault notes current.
---

# Second Brain (Obsidian Vault) Workflow

1. **Read Index First:** Open `vault/00-Index.md` instead of scanning the repo.
2. **Follow Only Needed Links:** Read only the `[[note]]` relevant to the task:
   - Backend/monorepo/commands -> `vault/10-Architecture.md`
   - Multi-branch POS schema/API -> `vault/20-POS-Domain-Model.md`
   - Nuxt 4 POS UI/layouts/i18n -> `vault/30-POS-Frontend.md`
   - Past choices -> `vault/40-Decisions-Log.md`
3. **Record New Decisions:** When changing DB schema, multi-branch isolation rules, API contracts, or POS UI architecture, append a 1-line dated entry to `vault/40-Decisions-Log.md` and update the affected note.
4. **Keep Notes Short:** Bullet points and exact paths only — never paste long code blocks into `vault/`.
