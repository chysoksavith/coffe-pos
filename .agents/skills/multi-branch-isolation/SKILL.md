---
name: multi-branch-isolation
description: >-
  Security and data-integrity checklist for multi-branch Coffee POS endpoints
  and queries: strict branchId scoping, staff branch access checks, per-branch
  order numbering, cash-drawer shift safety, and dual-currency (USD/KHR) math.
---

# Multi-Branch Isolation & POS Integrity

Use when writing or reviewing any branch-scoped API module, report, or POS checkout flow.

## 1. Branch Scoping Rules
- **Never trust raw client `branchId`:** Verify the authenticated user is assigned to that branch (`UserBranch`) OR has explicit cross-branch admin permission (e.g. `branch:manage_all`).
- **Scope every query by `branchId`:** Include `branchId` in `where` clauses for reads, updates, voids, refunds, and deletes — not just `id` alone.
- **Unique per branch:** Order numbers / receipt numbers and branch product overrides must be unique per `(branchId, ...)` rather than colliding across branches.

## 2. Financial & Shift Integrity
- **Server-side totals:** Recompute line subtotals, modifiers, discounts, taxes, and grand totals on the server from DB prices inside `prisma.$transaction(...)`.
- **Idempotent payments:** Guard order checkout/payment against duplicate submissions and prevent paying/voiding an already settled or voided order.
- **Shift & Cash Drawer:** Tie cash orders to the branch's active open `Shift`; enforce at most one open shift per cashier/register at a time.
- **Branch Timezone Reporting:** Compute daily sales cutoffs using the branch's configured timezone (default `Asia/Phnom_Penh`), not raw UTC midnight.
