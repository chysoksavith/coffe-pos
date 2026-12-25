---
name: token-saver
description: >-
  Lean, fast, token-saving execution mode for Coffe POS. Use when the user asks
  to save tokens, work quickly on targeted edits, or avoid verbose exploration.
---

# Token-Saver Workflow

1. **Index Over Scan:** Read `vault/00-Index.md` before running directory listings.
2. **Grep Before Read:** Run `rg -n "<symbol>" app/api/ app/web/` to locate exact lines.
3. **Bounded Reads:** Always pass `StartLine` and `EndLine` (<= 100 lines) to `read_file`. Never read whole large files or `node_modules/`.
4. **No Duplicate Reads:** Never re-read a file already read in the current session unless modified externally.
5. **Parallelize:** Batch independent searches, reads, and edits in one turn.
6. **Verify Targeted:** Run only the relevant check (`pnpm --dir app/web build` for frontend, `pnpm --dir app/api test` for backend).
7. **Terse Output:** Report changed file links, key behavior, and observed command results in <= 8 bullets.
