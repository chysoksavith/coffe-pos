---
type: reference
last_verified: 2026-12-25
tags: [reference, file-map]
---

# File Map

Back to [[00-Index]]

Check this map before globbing `app/api/` or `app/web/`.

## API (`app/api/`)
| Purpose | Path |
| :--- | :--- |
| App entry & root module | `app/api/src/main.ts`, `app/api/src/app.module.ts`, `app/api/src/app.controller.ts`, `app/api/src/app.service.ts` |
| Prisma schema, config & seed | `app/api/prisma/schema.prisma`, `app/api/prisma.config.ts`, `app/api/prisma/seed.ts`, `app/api/prisma/seed-permissions.ts` |
| Prisma service & module | `app/api/src/prisma/prisma.service.ts`, `app/api/src/prisma/prisma.module.ts` |
| Common filters, guards, DTOs & utils | `app/api/src/common/filters/http-exception.filter.ts`, `app/api/src/common/guards/rate-limit.guard.ts`, `app/api/src/common/guards/jwt-auth.guard.ts`, `app/api/src/common/guards/permissions.guard.ts`, `app/api/src/common/decorators/rate-limit.decorator.ts`, `app/api/src/common/decorators/current-user.decorator.ts`, `app/api/src/common/decorators/require-permissions.decorator.ts`, `app/api/src/common/types/auth.types.ts`, `app/api/src/common/utils/branch-access.ts`, `app/api/src/common/dto/pagination-query.dto.ts`, `app/api/src/common/utils/api-response.ts`, `app/api/src/common/debug/query-profiler.ts` |
| Auth module | `app/api/src/modules/auth/auth.module.ts`, `app/api/src/modules/auth/auth.controller.ts`, `app/api/src/modules/auth/auth.service.ts`, `app/api/src/modules/auth/mail.service.ts`, `app/api/src/modules/auth/dto/` |
| Branches module | `app/api/src/modules/branches/branches.module.ts`, `app/api/src/modules/branches/branches.controller.ts`, `app/api/src/modules/branches/branches.service.ts`, `app/api/src/modules/branches/branch-menu.service.ts`, `app/api/src/modules/branches/dto/` |
| Menu catalog modules | `app/api/src/modules/categories/`, `app/api/src/modules/modifiers/`, `app/api/src/modules/products/`, `app/api/src/modules/uploads/` |
| Shifts module | `app/api/src/modules/shifts/shifts.module.ts`, `app/api/src/modules/shifts/shifts.controller.ts`, `app/api/src/modules/shifts/shifts.service.ts`, `app/api/src/modules/shifts/dto/` |
| Reports module | `app/api/src/modules/reports/reports.module.ts`, `app/api/src/modules/reports/reports.controller.ts`, `app/api/src/modules/reports/reports.service.ts`, `app/api/src/modules/reports/dto/report-query.dto.ts` |
| Customer Display module | `app/api/src/modules/customer-display/customer-display.module.ts`, `app/api/src/modules/customer-display/customer-display.controller.ts`, `app/api/src/modules/customer-display/customer-display.service.ts`, `app/api/src/modules/customer-display/dto/` |
| Roles & permissions module | `app/api/src/modules/roles/roles.module.ts`, `app/api/src/modules/roles/roles.controller.ts`, `app/api/src/modules/roles/permissions.controller.ts`, `app/api/src/modules/roles/roles.service.ts`, `app/api/src/modules/roles/dto/` |
| Users module | `app/api/src/modules/users/users.module.ts`, `app/api/src/modules/users/users.controller.ts`, `app/api/src/modules/users/users.service.ts`, `app/api/src/modules/users/dto/` |
| Health endpoint | `app/api/src/modules/health/health.controller.ts`, `app/api/src/modules/health/health.module.ts` |
| Postman sync | `postman/coffe-pos.postman_collection.json`, `scripts/sync-postman.mjs` |

## Web (`app/web/`)
| Purpose | Path |
| :--- | :--- |
| Root app, config & CSS | `app/web/app/app.vue`, `app/web/nuxt.config.ts`, `app/web/app/assets/css/main.css` |
| Layouts | `app/web/app/layouts/default.vue`, `app/web/app/layouts/admin.vue` |
| Auth & POS pages | `app/web/app/pages/index.vue`, `app/web/app/pages/customer-display.vue`, `app/web/app/pages/login.vue`, `app/web/app/pages/register.vue`, `app/web/app/pages/admin/index.vue`, `app/web/app/pages/admin/reports/index.vue`, `app/web/app/pages/admin/users/`, `app/web/app/pages/admin/branches/`, `app/web/app/pages/admin/roles/`, `app/web/app/pages/admin/categories/`, `app/web/app/pages/admin/modifiers/`, `app/web/app/pages/admin/products/`, `app/web/app/pages/admin/branch-menu.vue`, `app/web/app/pages/admin/shifts/index.vue` |
| Customer Display package & modal | `app/web/app/packages/customer-display/index.ts`, `app/web/app/packages/customer-display/types.ts`, `app/web/app/packages/customer-display/tablet-driver.ts`, `app/web/app/composables/useCustomerDisplay.ts`, `app/web/app/components/pos/CustomerDisplayModal.vue` |
| Auth, Shift & Admin components | `app/web/app/components/auth/AuthCard.vue`, `app/web/app/components/auth/UserMenu.vue`, `app/web/app/components/shifts/OpenShiftModal.vue`, `app/web/app/components/shifts/CashMovementModal.vue`, `app/web/app/components/shifts/CloseShiftModal.vue`, `app/web/app/components/shifts/ShiftStatusBadge.vue`, `app/web/app/components/admin/Sidebar.vue`, `app/web/app/components/admin/BranchSwitcher.vue`, `app/web/app/components/admin/DashboardCharts.vue`, `app/web/app/components/admin/ReportCharts.vue`, `app/web/app/components/admin/BranchForm.vue`, `app/web/app/components/admin/RoleForm.vue`, `app/web/app/components/admin/UserForm.vue`, `app/web/app/components/admin/CategoryForm.vue`, `app/web/app/components/admin/ModifierForm.vue`, `app/web/app/components/admin/ProductForm.vue` |
| Reusable UI & form components | `app/web/app/components/ui/ToastContainer.vue`, `app/web/app/components/ui/Button.vue`, `app/web/app/components/ui/ConfirmModal.vue`, `app/web/app/components/ui/LanguageSwitcher.vue`, `app/web/app/components/ui/ThemeSwitcher.vue`, `app/web/app/components/ui/SidebarTooltip.vue`, `app/web/app/components/form/Field.vue`, `app/web/app/components/form/Input.vue`, `app/web/app/components/form/OtpInput.vue`, `app/web/app/components/form/Textarea.vue`, `app/web/app/components/form/SearchInput.vue`, `app/web/app/components/form/FileUpload.vue`, `app/web/app/components/form/Checkbox.vue`, `app/web/app/components/form/Toggle.vue`, `app/web/app/components/form/Radio.vue`, `app/web/app/components/form/Select.vue`, `app/web/app/components/form/LocationPicker.vue` |
| Composables, utils & middleware | `app/web/app/composables/useApi.ts`, `app/web/app/composables/useAuth.ts`, `app/web/app/composables/useActiveBranch.ts`, `app/web/app/composables/useCurrentShift.ts`, `app/web/app/composables/useToast.ts`, `app/web/app/composables/useI18n.ts`, `app/web/app/composables/useTheme.ts`, `app/web/app/composables/useSidebarTooltip.ts`, `app/web/app/utils/api-error.ts`, `app/web/app/middleware/admin.ts`, `app/web/app/types/auth.ts`, `app/web/app/types/menu.ts`, `app/web/app/types/shift.ts`, `app/web/app/types/order.ts`, `app/web/app/types/report.ts` |
| Locales | `app/web/app/locales/en.ts`, `app/web/app/locales/km.ts` |
