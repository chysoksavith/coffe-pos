# Coffe POS — Step-by-Step Core Features Roadmap

A practical, step-by-step build checklist for taking **Coffe POS** from foundation to a full production multi-branch Coffee Shop Point of Sale system.

---

## Completed Foundation

- [x] **Monorepo & Infra:** NestJS 12 (`app/api`), Prisma 7 + PostgreSQL (`coffe`), Nuxt 4 + DaisyUI v5 Light Mode (`app/web`), bilingual EN/Khmer i18n (`useI18n`), Postman auto-sync (`pnpm postman:sync`).
- [x] **Auth & Login UX:** JWT login (`rememberMe` 7d/1d), register, `/auth/me`, change password, default landing to `/login`, `AuthCard` + `UserMenu`.
- [x] **RBAC (Roles & Permissions):** `User`, `Role`, `Permission`, `RolePermission` tables, `JwtAuthGuard`, `PermissionsGuard`, dedicated full-width `/admin/roles/create` & `/admin/roles/:id` pages, `<UiConfirmModal>` delete confirmation.
- [x] **Staff / Users Management:** Paginated `/admin/users`, search/filter with reusable searchable `<FormSelect>`, create staff, inline role assignment, active/disabled toggle, password reset.
- [x] **Dashboard Shell:** Collapsible `AdminSidebar` with tooltips, permission-gated navigation, and `/admin` overview.

---

## Step 1 — Multi-Branch Core & Staff Assignment

Enable operating multiple coffee shop branches with strict data isolation.

- **Database (`schema.prisma`):**
  - `Branch` — `code` (unique, e.g. `PP-01`), `name`, `address`, `phone`, `timezone` (`Asia/Phnom_Penh`), `currency` (`USD`/`KHR`), `exchangeRateKhr` (e.g. `4100`), `taxRateBps` (basis points, e.g. `1000` = 10%), `receiptHeader`, `receiptFooter`, `isActive`.
  - `UserBranch` — `(userId, branchId)` assignment + optional `isDefault` flag.
- **API (`modules/branches/`):**
  - `GET /branches`, `GET /branches/:id`, `POST /branches`, `PATCH /branches/:id`, `DELETE /branches/:id` (soft-deactivate).
  - `PUT /users/:id/branches` — assign staff to one or more branches.
  - Shared `BranchAccessGuard` / helper to enforce `branchId` scoping on every branch-scoped query (`branch:manage_all` for super-admin/HQ).
- **Permissions to seed:** `branch:read`, `branch:manage`, `branch:manage_all`.
- **Frontend (`app/web/`):**
  - `/admin/branches`, `/admin/branches/create`, `/admin/branches/:id` (full-width forms).
  - Active **Branch Switcher** dropdown in the top navbar (`useActiveBranch()` composable).
  - Multi-branch assignment in `/admin/users`.

---

## Step 2 — Coffee Menu Catalog & Per-Branch Overrides

Build the shared menu catalog with coffee-specific variants (Hot/Iced/Frappe, S/M/L) and modifiers (Ice, Sugar, Milk, Extra Shot, Toppings).

- **Database (`schema.prisma`):**
  - `Category` — `nameEn`, `nameKm`, `icon`, `sortOrder`, `isActive`.
  - `Product` — `sku` (unique), `nameEn`, `nameKm`, `description`, `imageUrl`, `basePriceCents`, `categoryId`, `isActive`.
  - `ProductVariant` — `productId`, `nameEn`, `nameKm` (e.g. `Iced M`, `Hot L`), `priceDeltaCents`, `isDefault`, `sortOrder`.
  - `ModifierGroup` — `nameEn`, `nameKm` (e.g. `Sugar Level`, `Ice Level`, `Toppings`), `isRequired`, `minSelect`, `maxSelect`.
  - `ModifierOption` — `groupId`, `nameEn`, `nameKm` (e.g. `50% Sugar`, `Oat Milk`), `priceDeltaCents`, `sortOrder`.
  - `ProductModifierGroup` — links products to modifier groups.
  - `BranchProduct` — `(branchId, productId)` with `isAvailable`, optional `priceCentsOverride`, `outOfStock`.
- **API (`modules/categories/`, `modules/products/`, `modules/modifiers/`, `modules/uploads/`):**
  - CRUD for categories, products (with variants + attached modifier groups), modifier groups/options.
  - Product image upload endpoint (local / Cloudflare R2 via `sharp` resize).
  - Branch menu endpoint: `GET /branches/:branchId/menu` (merged catalog + branch overrides) & `PATCH /branches/:branchId/products/:productId`.
- **Permissions to seed:** `menu:read`, `menu:manage`.
- **Frontend (`app/web/`):**
  - `/admin/categories`, `/admin/products` (+ `/create`, `/:id`), `/admin/modifiers`.
  - Per-branch menu availability & price override screen (`/admin/branch-menu`).

---

## Step 3 — Cash Drawer & Shifts

Track cashier shifts and cash accountability before taking real POS orders.

- **Database (`schema.prisma`):**
  - `Shift` — `branchId`, `cashierId`, `openedAt`, `closedAt`, `openingCashCents`, `expectedCashCents`, `countedCashCents`, `varianceCents`, `notes`, `status` (`OPEN`, `CLOSED`).
  - `CashMovement` — `shiftId`, `type` (`PAY_IN`, `PAY_OUT`), `amountCents`, `reason`, `createdById`.
- **API (`modules/shifts/`):**
  - `GET /shifts/current` — get active open shift for the current cashier + branch.
  - `POST /shifts/open` — enforce at most one open shift per cashier/branch.
  - `POST /shifts/:id/cash-movement` — record petty cash pay-in/pay-out.
  - `POST /shifts/:id/close` — compute `expectedCashCents` from opening float + cash payments - cash refunds +/- cash movements, save `countedCashCents` & `varianceCents` inside `prisma.$transaction(...)`.
  - `GET /shifts` — paginated shift history & Z-report summary.
- **Permissions to seed:** `shift:read`, `shift:manage`.
- **Frontend (`app/web/`):**
  - Open Shift / Close Shift modal & drawer reconciliation view (`/admin/shifts`).
  - Shift status indicator in the POS terminal top bar.

---

## Step 4 — POS Terminal, Checkout & Receipts

The core cashier experience optimized for speed on desktop and tablet.

- **Database (`schema.prisma`):**
  - `Order` — `branchId`, `orderNumber` (unique per branch/day, e.g. `PP01-20261225-0001`), `cashierId`, `shiftId`, `orderType` (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), `status` (`OPEN`, `PAID`, `VOIDED`, `REFUNDED`), `prepStatus` (`PENDING`, `PREPARING`, `READY`, `COMPLETED`), `subtotalCents`, `discountCents`, `taxCents`, `totalCents`, `notes`.
  - `OrderItem` — immutable snapshot of `productId`, `productNameEn`, `productNameKm`, `variantName`, `unitPriceCents`, `quantity`, `lineTotalCents`.
  - `OrderItemModifier` — immutable snapshot of `modifierName`, `priceDeltaCents`.
  - `Payment` — `orderId`, `method` (`CASH`, `KHQR`, `CARD`), `currency` (`USD`, `KHR`), `exchangeRateKhr`, `amountCents`, `receivedCents`, `changeCents`, `referenceNo`.
- **API (`modules/orders/`):**
  - `POST /orders` — server-side total recalculation from DB prices + variant + modifiers + tax inside `prisma.$transaction(...)`, idempotency key support.
  - `POST /orders/:id/pay` — capture payment (supports split USD/KHR or single payment, computes exact change in USD & KHR).
  - `POST /orders/:id/void` & `POST /orders/:id/refund` — manager-permissioned void/refund with reason.
  - `GET /orders` & `GET /orders/:id` — branch-scoped order history and receipt payload.
- **Permissions to seed:** `order:read`, `order:create`, `order:void`.
- **Frontend (`app/web/`):**
  - Dedicated `/pos` full-screen terminal layout:
    - Left: Category tabs + searchable product grid with images & prices.
    - Right: Live cart with quantity `+/-`, variant/modifier picker modal, order type selector (`Dine-In` / `Takeaway` / `Delivery`), discount input, and dual-currency USD/KHR total.
    - Checkout modal: `CASH` (quick tendered buttons + auto change in USD & KHR), `KHQR`, `CARD`.
    - Printable 80mm thermal receipt view (`window.print()` CSS `@media print`).

---

## Step 5 — Barista Queue (KDS) & Order Management

Keep front-of-house cashiers and baristas synced during rush hour.

- **API (`modules/orders/`):**
  - `GET /orders/queue` — active paid orders where `prepStatus IN (PENDING, PREPARING, READY)` for the branch.
  - `PATCH /orders/:id/prep-status` — transition `PENDING -> PREPARING -> READY -> COMPLETED`.
- **Permissions to seed:** `order:prepare` (assigned to `barista`, `cashier`, `branch-manager`, `admin`).
- **Frontend (`app/web/`):**
  - `/pos/queue` — clean card board showing drink tickets with size, ice, sugar, toppings, and one-tap status buttons (`Start` → `Ready` → `Complete`).
  - `/admin/orders` — searchable order history, receipt preview/reprint, and void/refund actions.

---

## Step 6 — Branch Inventory & Stock Transfers

Track coffee beans, milk, cups, syrups, and branch-to-branch transfers.

- **Database (`schema.prisma`):**
  - `Ingredient` — `sku`, `nameEn`, `nameKm`, `unit` (`g`, `ml`, `pcs`), `lowStockThreshold`, `isActive`.
  - `BranchStock` — `(branchId, ingredientId)` with `quantityOnHand` (integer or `Decimal`).
  - `StockMovement` — `branchId`, `ingredientId`, `type` (`RESTOCK`, `SALE`, `WASTE`, `ADJUSTMENT`, `TRANSFER_IN`, `TRANSFER_OUT`), `quantityDelta`, `unitCostCents`, `note`, `createdById`.
- **API (`modules/inventory/`):**
  - CRUD for ingredients.
  - `GET /branches/:branchId/stock` — current stock levels + low-stock filter.
  - `POST /branches/:branchId/stock/adjust` — restock, waste, or manual count adjustment inside `prisma.$transaction(...)`.
  - `POST /inventory/transfers` — atomic transfer from `fromBranchId` to `toBranchId`.
- **Permissions to seed:** `inventory:read`, `inventory:manage`.
- **Frontend (`app/web/`):**
  - `/admin/inventory` — ingredient master, branch stock levels with low-stock badges, restock/waste form, and stock transfer page.

---

## Step 7 — Multi-Branch Reports & Analytics

Give owners and branch managers clear daily and monthly visibility.

- **API (`modules/reports/`):**
  - `GET /reports/summary` — revenue, order count, average ticket, discounts, voids, and payment method breakdown (filtered by date range + branch, using branch timezone `Asia/Phnom_Penh`).
  - `GET /reports/top-products` — best-selling drinks and categories.
  - `GET /reports/branches` — branch-by-branch sales comparison (`branch:manage_all`).
  - `GET /reports/export` — CSV download for accounting.
- **Permissions to seed:** `report:read`.
- **Frontend (`app/web/`):**
  - `/admin/reports` — Chart.js revenue trend, payment method pie/bar chart, branch comparison table, top products table, date-range & branch filters, CSV export button.
  - Upgrade `/admin` overview with today's live sales & open shifts widgets.

---

## Step 8 — Promotions, Customers & Production Polish (Optional)

- **Discounts & Promos:** Percentage/fixed promos, happy-hour rules, voucher codes.
- **Customer Loyalty:** Phone-number lookup at POS, stamp/points balance per cup.
- **Audit & Activity Logs:** Track sensitive POS actions (voids, refunds, shift variances, role/price changes).
- **Production Hardening:** Rate-limit tuning, automated PostgreSQL backups, Docker/CI deployment pipeline.

---

## Per-Feature Delivery Checklist (Follow for Every Step)

1. Update `app/api/prisma/schema.prisma` (integer cents/KHR, `branchId` + `@@index([branchId])`) and run `prisma migrate dev` + `prisma generate`.
2. Add new permission keys in `app/api/prisma/seed-permissions.ts` and run `pnpm --dir app/api db:seed`.
3. Build NestJS module (`.js` relative imports, `JwtAuthGuard` + `PermissionsGuard`, `prisma.$transaction(...)` for money/stock) + Vitest unit tests (`pnpm --dir app/api build && pnpm --dir app/api lint && pnpm --dir app/api test`).
4. Add endpoints to `postman/coffe-pos.postman_collection.json` and run `pnpm postman:sync`.
5. Build full-width (`w-full`) light-mode Nuxt pages using shared UI/form components (`<UiButton>`, `<UiConfirmModal>`, `<FormInput>`, `<FormSelect>`, `<FormCheckbox>`) with EN + Khmer translations in `en.ts` and `km.ts`, then verify `pnpm --dir app/web build`.
6. Sync `vault/File-Map.md` and `vault/20-POS-Domain-Model.md`, then run `python3 scripts/validate_vault.py`.
