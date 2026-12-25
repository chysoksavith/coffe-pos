---
type: domain
last_verified: 2026-12-25
tags: [frontend, nuxt, daisyui, pos]
---

# 30 — POS Frontend Conventions

Back to [[00-Index]]

## Stack & Theme
- **Nuxt 4** (`app/web/nuxt.config.ts`) + **Tailwind CSS v4** + **DaisyUI v5** (`light --default`, primary `#6f4e37` coffee brown in `app/web/app/assets/css/main.css`).
- **Icons & Charts:** Font Awesome 7 (`fa-solid`, `fa-regular`) + Chart.js (`vue-chartjs`) for branch sales analytics.
- **Bilingual UI (EN / Khmer):** All visible labels use `useI18n()` (`app/web/app/composables/useI18n.ts`) with keys in `app/web/app/locales/en.ts` and `app/web/app/locales/km.ts`.

## Planned Frontend Surfaces
- **POS Cashier Terminal (`/pos`)**: Touch-friendly split layout (category bar + product grid on left, active cart + modifier modal + USD/KHR checkout on right, active branch indicator in header).
- **Kitchen / Barista Queue (`/kds`)**: Branch-scoped live order queue (`PREPARING` -> `READY` -> `COMPLETED`).
- **Admin & Multi-Branch Backoffice (`/admin`)**:
  - Branch switcher (single branch or "All Branches" for super-admins)
  - Dashboard (daily revenue, order count, top drinks, branch comparison charts)
  - Branches, Staff & Roles, Menu/Modifiers, Branch Pricing/Availability, Shifts, Inventory, Sales Reports.
