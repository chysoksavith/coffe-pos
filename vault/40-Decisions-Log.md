---
type: decision
last_verified: 2026-12-25
tags: [decisions, adr]
---

# 40 — Decisions Log

Back to [[00-Index]]

- **2026-12-25 — Multi-Branch Coffee POS Architecture:** Scoped `coffe-pos` as a multi-branch Coffee POS using shared global catalog (`Category`/`Product`/`Modifiers`) with per-branch overrides (`BranchProduct`) and strict `branchId` isolation for orders, shifts, inventory, and reporting.
- **2026-12-25 — Kafe-Aligned Stack & Agent Harness:** Matched `kafe` monorepo structure (`app/api/` NestJS 12 + Prisma 7 + PostgreSQL `coffe`; `app/web/` Nuxt 4 + Tailwind v4 + DaisyUI v5 + Font Awesome + Chart.js) and added `.agents/` skills (`ponytail`, `pos-feature`, `multi-branch-isolation`, `second-brain`, `token-saver`) + `vault/`.
- **2026-12-25 — Bilingual EN / Khmer UI (`useI18n`):** Standardized on `useI18n()` with `app/web/app/locales/en.ts` and `app/web/app/locales/km.ts`, using `Plus Jakarta Sans` + `Kantumruy Pro` for Khmer (`html[lang="km"]`).
- **2026-12-25 — Security Hardening, JWT Revocation & RBAC Scope Split:** Added `User.tokenVersion` + `POST /auth/logout` for instant session revocation on logout/password reset/impersonation exit; blocked non-`super-admin` privilege escalation in `UsersService`, `RolesService`, and `AuthService`; gated public `/auth/register` behind `ALLOW_PUBLIC_REGISTER=true`; split `branch_menu:manage` from global `menu:manage` so branch managers only edit their own branch overrides while `super-admin` has unrestricted cross-branch visibility; preserved variant/option CUIDs via diff-by-ID updates.
