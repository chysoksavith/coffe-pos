---
name: pos-feature
description: >-
  End-to-end runbook to build or update multi-branch Coffee POS features
  (branches, menu/variants/modifiers, orders, payments, shifts, inventory,
  reports) across PostgreSQL (Prisma 7), NestJS API, and Nuxt 4 frontend.
---

# Multi-Branch Coffee POS Feature Runbook

1. **Domain Check:** Read `vault/20-POS-Domain-Model.md` and `vault/File-Map.md` before editing.
2. **Database (`app/api/prisma/schema.prisma`):**
   - Include `branchId` (with `@@index([branchId])`) on all branch-scoped models (orders, shifts, branch menu overrides, stock movements).
   - Store money as integer minor units (e.g. `cents` / `khr`) or `Decimal` — never floats.
   - Run `pnpm --dir app/api exec prisma migrate dev --name <name>` and `pnpm --dir app/api exec prisma generate`.
3. **NestJS API (`app/api/src/modules/`):**
   - Inject `PrismaService` (global via `PrismaModule`).
   - Use `.js` extensions on all relative TypeScript imports (`nodenext`).
   - Enforce `branchId` access control on every branch-scoped read/write; wrap multi-step checkout/payment/stock writes in `prisma.$transaction(...)`.
   - Register new CRUD permission keys in `app/api/prisma/seed-permissions.ts` (only keep permissions for implemented endpoints) and run `pnpm --dir app/api db:seed`.
   - Update `postman/coffe-pos.postman_collection.json` with new endpoints and run `pnpm postman:sync`.
   - Add focused Vitest unit tests (`*.spec.ts`) for calculations, state transitions, and branch isolation.
   - Verify: `pnpm --dir app/api build && pnpm --dir app/api lint && pnpm --dir app/api test`.
4. **Frontend (`app/web/app/`):**
   - Use `useApi()` and keep active branch context explicit in POS & admin flows.
   - Use Tailwind v4 + DaisyUI v5 light theme + Font Awesome, reusing shared `components/ui/` and `components/form/` primitives. Keep dashboard pages and CRUD forms full width (`w-full`, never `max-w-*`), and always use `<UiConfirmModal>` instead of browser `confirm()`/`alert()`.
   - Translate all visible labels in `locales/en.ts` and `locales/km.ts` via `useI18n()` (`t(...)`).
   - Verify: `pnpm --dir app/web build`.
5. **Sync Second Brain:** Update `vault/File-Map.md` / `vault/20-POS-Domain-Model.md` when adding models or endpoints, then run `python3 scripts/validate_vault.py`.
