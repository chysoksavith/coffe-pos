---
type: index
last_verified: 2026-12-25
tags: [moc, index, coffe-pos]
updated: 2026-12-25
---

# Coffe POS Second Brain (MOC)

> **Token-Saver Rule:** Read this index first instead of scanning the repo. Open only the linked note you need.

**Product:** **Coffe POS** — A multi-branch Coffee Shop Point of Sale web application supporting branch management, staff/cashier roles, coffee menu with variants and modifiers, fast checkout (USD/KHR), receipts, shift/cash-drawer tracking, branch inventory, and multi-branch sales reporting.

## Quick Map
- [[File-Map]] — Exact file paths for `app/api/` and `app/web/` (check before globbing)
- [[10-Architecture]] — Monorepo (`app/api/` + `app/web/`), ports, commands, tech stack
- [[20-POS-Domain-Model]] — Multi-branch Coffee POS domain blueprint, Prisma models, isolation rules, and financial invariants
- [[30-POS-Frontend]] — Nuxt 4 + DaisyUI v5 light mode, bilingual EN/Khmer i18n, POS terminal & admin UI conventions
- [[40-Decisions-Log]] — Key architecture & product decisions (do not re-litigate)
- [[50-Token-Budget-Playbook]] — How AI agents read/write code with minimal tokens
- [[60-Build-Roadmap]] — Phased multi-branch Coffee POS build roadmap

## Entry Points
- **Run both apps:** `pnpm dev` (from repo root)
- **API:** `app/api/src/main.ts` (`http://localhost:3001/api/v1`)
- **Frontend:** `app/web/app/pages/index.vue` (`http://localhost:3000`)
- **Database:** `app/api/prisma/schema.prisma` (PostgreSQL `coffe`)
