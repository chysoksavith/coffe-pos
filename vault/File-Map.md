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
| Auth module | `app/api/src/modules/auth/auth.module.ts`, `app/api/src/modules/auth/auth.controller.ts`, `app/api/src/modules/auth/auth.service.ts`, `app/api/src/modules/auth/dto/` |
| Branches module | `app/api/src/modules/branches/branches.module.ts`, `app/api/src/modules/branches/branches.controller.ts`, `app/api/src/modules/branches/branches.service.ts`, `app/api/src/modules/branches/dto/` |
| Roles & permissions module | `app/api/src/modules/roles/roles.module.ts`, `app/api/src/modules/roles/roles.controller.ts`, `app/api/src/modules/roles/permissions.controller.ts`, `app/api/src/modules/roles/roles.service.ts`, `app/api/src/modules/roles/dto/` |
| Users module | `app/api/src/modules/users/users.module.ts`, `app/api/src/modules/users/users.controller.ts`, `app/api/src/modules/users/users.service.ts`, `app/api/src/modules/users/dto/` |
| Health endpoint | `app/api/src/modules/health/health.controller.ts`, `app/api/src/modules/health/health.module.ts` |
| Postman sync | `postman/coffe-pos.postman_collection.json`, `scripts/sync-postman.mjs` |

## Web (`app/web/`)
| Purpose | Path |
| :--- | :--- |
| Root app, config & CSS | `app/web/app/app.vue`, `app/web/nuxt.config.ts`, `app/web/app/assets/css/main.css` |
| Layouts | `app/web/app/layouts/default.vue`, `app/web/app/layouts/admin.vue` |
| Auth & POS pages | `app/web/app/pages/index.vue`, `app/web/app/pages/login.vue`, `app/web/app/pages/register.vue`, `app/web/app/pages/admin/index.vue`, `app/web/app/pages/admin/users/index.vue`, `app/web/app/pages/admin/users/create.vue`, `app/web/app/pages/admin/users/[id].vue`, `app/web/app/pages/admin/branches/index.vue`, `app/web/app/pages/admin/branches/create.vue`, `app/web/app/pages/admin/branches/[id].vue`, `app/web/app/pages/admin/roles/index.vue`, `app/web/app/pages/admin/roles/create.vue`, `app/web/app/pages/admin/roles/[id].vue` |
| Auth & Admin components | `app/web/app/components/auth/AuthCard.vue`, `app/web/app/components/auth/UserMenu.vue`, `app/web/app/components/admin/Sidebar.vue`, `app/web/app/components/admin/BranchSwitcher.vue`, `app/web/app/components/admin/BranchForm.vue`, `app/web/app/components/admin/RoleForm.vue`, `app/web/app/components/admin/UserForm.vue` |
| Reusable UI & form components | `app/web/app/components/ui/ToastContainer.vue`, `app/web/app/components/ui/Button.vue`, `app/web/app/components/ui/ConfirmModal.vue`, `app/web/app/components/ui/LanguageSwitcher.vue`, `app/web/app/components/ui/SidebarTooltip.vue`, `app/web/app/components/form/Field.vue`, `app/web/app/components/form/Input.vue`, `app/web/app/components/form/Checkbox.vue`, `app/web/app/components/form/Select.vue`, `app/web/app/components/form/LocationPicker.vue` |
| Composables & middleware | `app/web/app/composables/useApi.ts`, `app/web/app/composables/useAuth.ts`, `app/web/app/composables/useActiveBranch.ts`, `app/web/app/composables/useToast.ts`, `app/web/app/composables/useI18n.ts`, `app/web/app/composables/useSidebarTooltip.ts`, `app/web/app/middleware/admin.ts`, `app/web/app/types/auth.ts` |
| Locales | `app/web/app/locales/en.ts`, `app/web/app/locales/km.ts` |
