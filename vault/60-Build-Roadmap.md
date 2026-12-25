---
type: reference
last_verified: 2026-12-25
tags: [roadmap, pos, multi-branch]
---

# 60 — Build Roadmap

Back to [[00-Index]]

1. **Phase 1 — Auth, RBAC & Multi-Branch Core**
   - JWT Auth (`login`, `me`, password change), `Branch` CRUD, `UserBranch` assignment, branch-context guard/decorator, and branch switcher in Nuxt.
2. **Phase 2 — Coffee Menu & Per-Branch Catalog**
   - `Category`, `Product`, `ProductVariant` (size/temp), `ModifierGroup`/`ModifierOption` (ice, sugar, toppings), and `BranchProduct` (branch availability & price overrides).
3. **Phase 3 — POS Terminal, Checkout & Receipts**
   - Touch-friendly `/pos` order screen, modifier picker, cart, USD/KHR dual-currency payment (`CASH`, `KHQR`, `CARD`), per-branch sequential order numbers, printable receipt, void/refund flow.
4. **Phase 4 — Shifts & Cash Drawer**
   - Open/close cashier shift per branch, opening float, cash sales summary, counted cash variance report.
5. **Phase 5 — Branch Inventory & Transfers**
   - Ingredients/items stock per branch, restock/waste adjustments, inter-branch stock transfers, low-stock alerts.
6. **Phase 6 — Multi-Branch Reports & Analytics**
   - Branch comparison dashboard (Chart.js), daily/monthly revenue, top-selling drinks, payment method breakdown, CSV export.
