---
trigger: always_on
---

# Coffe POS Workspace Rules

- **Second Brain First:** Check `vault/00-Index.md` before broad file searches. Update `vault/40-Decisions-Log.md` when making architectural or schema changes.
- **Token Economy:** Search with `rg -n` first; read only needed line ranges.
- **ESM Imports in API:** Relative TS imports in `app/api/src/` must use `.js` extensions (`nodenext`).
- **Multi-Branch Isolation:** Every branch-scoped query and mutation MUST enforce `branchId` access checks against the authenticated user's assigned branch(es); never trust an unverified client `branchId`.
- **RBAC Permissions & Postman Sync:** Whenever adding a new CRUD module or protected API endpoint, register its permission keys in `app/api/prisma/seed-permissions.ts` (only keep permissions for implemented features), run `pnpm --dir app/api db:seed`, update `postman/coffe-pos.postman_collection.json`, and run `pnpm postman:sync`.
- **POS Money & Transactions:** Never use JS floating-point math for money; store integer minor units (cents / KHR) or `Decimal` and wrap order checkout, payment, void, refund, and stock deduction in `prisma.$transaction(...)`.
- **Light & Dark Theme Support:** Support both `light` (default) and `dark` DaisyUI themes via `useTheme()` / `<UiThemeSwitcher>` using semantic DaisyUI tokens (`bg-base-100`, `text-base-content`, `border-base-300`).
- **Full-Width Dashboard Forms:** Always make admin/dashboard CRUD forms and pages full width (`w-full`) — never restrict them with `max-w-*`.
- **Standard Confirmation Modals:** Never use browser `confirm()`, `alert()`, or `prompt()` popups; always use `<UiConfirmModal>` (`app/web/app/components/ui/ConfirmModal.vue`) for delete/destructive confirmations.
- **Bilingual UI (EN / Khmer):** All visible UI labels in `app/web/` must use `useI18n()` (`t(...)`) with keys in both `app/web/app/locales/en.ts` and `app/web/app/locales/km.ts` (`Kantumruy Pro` font for Khmer). Reuse existing translation keys when the same label already exists instead of duplicating keys.
- **Clean Function Comments:** Add a brief, one-line comment on functions/methods explaining their purpose; keep comments clean and avoid over-detailing obvious code.
