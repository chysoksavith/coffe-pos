# AGENTS.md — Coffe POS Workspace Root

Coordination layer and single source of truth for all AI agents working across `coffe-pos/`.

**Product Scope:** Multi-branch Coffee Shop Point of Sale (POS) web application supporting branch management, staff/cashier roles, coffee menu with variants/modifiers (size, ice, sugar, toppings), fast order & payment checkout (USD/KHR), receipts, shift/cash-drawer tracking, branch inventory, and multi-branch sales reporting.

---

## 0. Workspace Map & Guides

| Directory | Stack | Guide / Entry |
| :--- | :--- | :--- |
| `app/api/` | NestJS 12 (`nodenext` ESM) + Prisma 7 (`@prisma/adapter-pg`) + PostgreSQL (`coffe`) | [app/api/src/main.ts](app/api/src/main.ts) |
| `app/web/` | Nuxt 4 + Vue 3.5 + Tailwind v4 + DaisyUI v5 (`light`) + Font Awesome 7 + Chart.js | [app/web/app/pages/index.vue](app/web/app/pages/index.vue) |
| `vault/` | Obsidian Second Brain (architecture, multi-branch POS domain model, `File-Map.md`, decisions) | [vault/00-Index.md](vault/00-Index.md) |

---

## 1. Mandatory Architectural Invariants

1. **API (`app/api/`)**:
   - **ESM (`nodenext`)**: Relative TS imports in `app/api/src/` MUST end in `.js`.
   - **Prisma 7**: Generated client lives in `app/api/src/generated/prisma/` via `@prisma/adapter-pg`; inject `PrismaService` from `app/api/src/prisma/`.
   - **Thin Controllers**: `Controller` (DTO validation) → `Service` (business logic + Prisma).
   - **Multi-Branch Isolation**: Every branch-scoped record (`Order`, `Shift`, `BranchProduct`, `StockMovement`, etc.) MUST be scoped by `branchId`. Derive or validate `branchId` from the authenticated user's assigned branch(es) — never trust an unchecked client-supplied `branchId` unless the user has cross-branch super-admin permission.
   - **RBAC Permissions & Postman Sync**: Whenever creating a new CRUD module or protected endpoint, add its permission keys to `app/api/prisma/seed-permissions.ts` (keep only permissions for implemented endpoints) and run `pnpm --dir app/api db:seed`, then add the endpoints to `postman/coffe-pos.postman_collection.json` and run `pnpm postman:sync`.
   - **Money & Order Integrity**: Store monetary values in integer minor units (e.g. `cents` / `khr`) or `Decimal`, never JS floats. Always recompute order totals server-side inside a `prisma.$transaction(...)` when creating orders, payments, voids, or refunds.
2. **Web (`app/web/`)**:
   - **Light & Dark Theme Support**: Default to `light` in `app/web/nuxt.config.ts` and `app/web/app/assets/css/main.css` (`themes: light --default, dark --prefersdark;`), and always use DaisyUI semantic color tokens (`bg-base-100`, `text-base-content`, `border-base-300`) so both themes stay clean via `useTheme()` / `<UiThemeSwitcher>`.
   - **Full-Width Dashboard Forms & Pages**: All admin/dashboard pages and CRUD forms in `app/web/` MUST use full width (`w-full`) inside the layout content area — never narrow them with `max-w-*` containers.
   - **Standard Confirmation Modals**: Never use native browser `confirm()`, `alert()`, or `prompt()` dialogs — always use the reusable `<UiConfirmModal>` component (`app/web/app/components/ui/ConfirmModal.vue`) for delete and destructive confirmations.
   - **Reuse UI & Composables**: Reuse shared UI/form components in `app/web/app/components/ui/` and `app/web/app/components/form/` instead of duplicating raw inputs or buttons. Check `app/web/app/composables/` before creating new helpers.
   - **Bilingual UI (EN / Khmer) & Translation Reuse**: Use `useI18n()` (`t(...)`) for all UI text in `app/web/`—never hardcode visible labels. Reuse existing keys in `app/web/app/locales/en.ts` and `app/web/app/locales/km.ts` (e.g. `common.*`) when a label already exists; only add new keys to both files when needed. Keep `Kantumruy Pro` for Khmer (`html[lang="km"]`).
3. **Ponytail Simplicity & Anti-Bloat**:
   - **Smallest complete change**: Check if it already exists in `app/api/` or `app/web/`, or in installed dependencies, before writing new abstractions.
   - **Zero unrequested dependencies**: NEVER run `pnpm add` / `npm install` without explicit user permission.
   - **YAGNI / Root-cause / Delete over add**: Fix shared logic once; remove dead code immediately.
   - **Clean Function Comments**: Add a brief, one-line comment on functions/methods explaining what they do; keep comments clean and avoid over-explaining obvious lines.

---

## 2. Second Brain & Targeted Verification Gate

- **Second Brain**: Read `vault/00-Index.md` and `vault/File-Map.md` before scanning directories. Sync `vault/` notes only when adding or structurally changing Prisma models, API contracts, POS workflows, or architectural decisions (use `.agents/skills/second-brain-sync/SKILL.md`).
- **Targeted Verification** (run only checks matching touched files):

| Area Touched | Targeted Verification Command |
| :--- | :--- |
| **API (`app/api/`)** | `pnpm --dir app/api build && pnpm --dir app/api lint && pnpm --dir app/api test` |
| **Web (`app/web/`)** | `pnpm --dir app/web build` |
| **Second Brain (`vault/`)** | `python3 scripts/validate_vault.py` |
