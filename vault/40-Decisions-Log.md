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
- **2026-12-26 — Email 2FA OTP Login:** Added `LoginOtpChallenge` table, zero-dependency SMTP `MailService` (`net`/`tls` with STARTTLS & implicit TLS), and `POST /auth/login/verify-otp` + `POST /auth/login/resend-otp` endpoints. Controlled via `AUTH_2FA_ENABLED` (master toggle) and `AUTH_2FA_EMAIL_ENABLED` (`false` skips SMTP and uses `AUTH_2FA_DEFAULT_OTP=123456`; `true` sends cryptographic random 6-digit codes via SMTP and fails closed if SMTP is unconfigured). Enforces HMAC-SHA256 hashed OTP storage, constant-time comparison, single-use atomic consumption, challenge attempt lockouts, resend cooldowns, and per-user sliding-window + per-IP rate limits.
- **2026-12-26 — Optional Customer-Facing Display (Tablet First, Modular Driver):** Added an optional, toggleable `CustomerDisplayModule` (`ENABLE_CUSTOMER_DISPLAY`, `NUXT_PUBLIC_ENABLE_CUSTOMER_DISPLAY`, RBAC `customer_display:manage`) backed by branch-scoped in-memory pairing sessions and NestJS Server-Sent Events (`@Sse()`) with local `BroadcastChannel` mirroring. Implemented a pluggable `CustomerDisplayDriver` package (`app/web/app/packages/customer-display/`) with `tablet-sse` active first and a reserved `hardware` mode for future POS pole/secondary display machines, plus a dedicated `/customer-display` tablet screen.
