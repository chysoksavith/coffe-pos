---
type: domain
last_verified: 2026-12-25
tags: [domain, prisma, pos, multi-branch]
---

# 20 — Multi-Branch POS Domain Model

Back to [[00-Index]]

## Current Implemented Schema (`app/api/prisma/schema.prisma`)
- `User` — Staff/admin accounts (`email`, `passwordHash`, `name`, `phone`, `avatarUrl`, `isActive`, `tokenVersion`, `lastLoginAt`, `roleId`).
- `Role`, `Permission`, `RolePermission` — RBAC foundation seeded with 5 POS system roles (`super-admin`, `admin`, `branch-manager`, `cashier`, `barista`) and permissions strictly matching implemented modules (`branch:read`, `branch:manage`, `branch:manage_all`, `user:read`, `user:manage`, `role:read`, `role:manage`, `menu:read`, `menu:manage`, `branch_menu:manage`, `shift:read`, `shift:manage` in `app/api/prisma/seed.ts`, `app/api/prisma/seed-permissions.ts`).
- `Branch` & `UserBranch` — Multi-branch core (`code`, `name`, `address`, `phone`, `lat`, `lng`, `timezone`, `currency`, `exchangeRateKhr`, `taxRateBps`, `receiptHeader`, `receiptFooter`, `isActive`) and many-to-many staff assignment (`isDefault`, partial unique default per user), seeded with default branch `HQ-01`. `super-admin` sees and manages all branches organization-wide regardless of `UserBranch` rows.
- `Category`, `Product`, `ProductVariant`, `ModifierGroup`, `ModifierOption`, `ProductModifierGroup`, `BranchProduct` — Shared bilingual coffee menu catalog (all prices in integer `cents`) with Hot/Iced/Frappe S/M/L variants, Sugar/Ice/Milk/Toppings modifier groups, and per-branch availability/out-of-stock/price overrides (`@@id([branchId, productId])`, `@@index([productId])`).
- `Shift` & `CashMovement` — Branch-scoped cash drawer accountability (`openingCashCents`, `expectedCashCents`, `countedCashCents`, `varianceCents`, `status` `OPEN`/`CLOSED`, and `PAY_IN`/`PAY_OUT` petty cash movements) with at most one open shift per cashier/branch and atomic reconciliation inside `prisma.$transaction(...)`.
- Implemented API modules: `AuthModule`, `BranchesModule` (including `/branches/:branchId/menu` & `/branches/:branchId/products/:productId`), `CategoriesModule`, `ModifiersModule`, `ProductsModule`, `ShiftsModule` (`/shifts/current`, `/shifts/open`, `/shifts/:id/cash-movement`, `/shifts/:id/close`, `/shifts`), `UploadsModule` (`/uploads/product-image`), `RolesModule`, `UsersModule`.

## Target Multi-Branch Coffee POS Entities (Planned)
1. **Branches & Staff Assignment**
   - `Branch` — `code` (unique), `name`, `address`, `phone`, `timezone` (default `Asia/Phnom_Penh`), `currency` (`USD`/`KHR`), `exchangeRateKhr`, `taxRateBps`, `isActive`.
   - `UserBranch` — Many-to-many assignment of staff to one or more branches with optional per-branch role (`manager`, `cashier`, `barista`).
2. **Global Catalog + Per-Branch Overrides**
   - `Category` — Bilingual `nameEn`/`nameKm`, `sortOrder`, `isActive`.
   - `Product` — Shared menu item (`sku`, `nameEn`, `nameKm`, `imageUrl`, `basePriceCents`, `categoryId`).
   - `ProductVariant` — Size/temperature options (e.g. Hot, Iced, Frappe, S/M/L) with `priceDeltaCents`.
   - `ModifierGroup` / `ModifierOption` — Coffee customizations (Ice level, Sugar level, Milk type, Extra shot, Toppings).
   - `BranchProduct` — Per-branch availability (`isAvailable`), optional price override (`priceCentsOverride`), and stock flag.
3. **Orders, Payments & Receipts (Branch-Scoped)**
   - `Order` — `branchId`, per-branch sequential `orderNumber`, `cashierId`, `shiftId`, `orderType` (`DINE_IN`, `TAKEAWAY`, `DELIVERY`), `status` (`OPEN`, `PAID`, `VOIDED`, `REFUNDED`), `subtotalCents`, `discountCents`, `taxCents`, `totalCents`.
   - `OrderItem` & `OrderItemModifier` — Immutable snapshot of item/variant/modifier names and unit prices at sale time.
   - `Payment` — `orderId`, `method` (`CASH`, `KHQR`, `CARD`), `amountCents`, `receivedCents`, `changeCents`, `currency`, `exchangeRateKhr`.
4. **Shifts & Branch Inventory (Branch-Scoped)**
   - `Shift` — `branchId`, `cashierId`, `openedAt`, `closedAt`, `openingCashCents`, `expectedCashCents`, `countedCashCents`, `status`.
   - `Ingredient` / `BranchStock` / `StockMovement` — Per-branch stock levels and audit trail (`SALE`, `RESTOCK`, `WASTE`, `TRANSFER_IN`, `TRANSFER_OUT`).

## Invariants
- Never store or calculate money with JS floats; use integer minor units (`cents` / `khr`) or `Decimal`.
- Every branch-scoped read/write must validate `branchId` against the authenticated user's assigned branches (unless cross-branch super-admin).
- Order checkout, payment capture, void/refund, and stock deduction must run inside `prisma.$transaction(...)`.
