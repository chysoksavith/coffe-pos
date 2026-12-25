---
type: architecture
last_verified: 2026-12-25
tags: [architecture, stack, multi-branch]
---

# 10 — Architecture

Back to [[00-Index]]

## Monorepo Layout
- `app/api/` — **NestJS 12** (`"type": "module"`, `nodenext`), **Prisma 7** (`@prisma/adapter-pg`), **PostgreSQL** (`localhost:5432/coffe`), `argon2` auth, `sharp` image processing, Vitest, oxlint.
- `app/web/` — **Nuxt 4**, **Vue 3.5**, **Tailwind CSS v4** (`@tailwindcss/vite`), **DaisyUI v5** (`light --default`), **Font Awesome 7**, **Chart.js** (`vue-chartjs`), **Plus Jakarta Sans** & **Kantumruy Pro** Google Fonts, bilingual **EN / Khmer (`km`)** i18n.
- `vault/` — Obsidian Second Brain for product, multi-branch architecture, and decisions.
- `.agents/` — Workspace rules, pre-commit hook, and on-demand skills (`ponytail`, `pos-feature`, `multi-branch-isolation`, `second-brain`, `token-saver`).

## Commands
| Purpose | Command |
| :--- | :--- |
| Run API + Web | `pnpm dev` |
| API build / lint / test | `pnpm --dir app/api build && pnpm --dir app/api lint && pnpm --dir app/api test` |
| API e2e test | `pnpm --dir app/api test:e2e` |
| Web production build | `pnpm --dir app/web build` |
| Prisma generate | `pnpm --dir app/api exec prisma generate` |
| Prisma migrate | `pnpm --dir app/api exec prisma migrate dev --name <name>` |
| Database seed | `pnpm --dir app/api db:seed` |
| Vault health check | `python3 scripts/validate_vault.py` |

## Key Conventions
- `app/api/` uses ESM (`nodenext`): relative TS imports must end in `.js`.
- All branch-scoped data enforces `branchId` access checks against the authenticated user's assigned branch(es).
- `app/web/` forces light mode via `data-theme="light"` in `app/web/nuxt.config.ts` and `themes: light --default;` in `app/web/app/assets/css/main.css`.
- `app/web/` uses `useI18n()` (`t(...)`) with keys in `app/web/app/locales/en.ts` and `app/web/app/locales/km.ts` (`Kantumruy Pro` for `html[lang="km"]`).
