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
| Common filters, guards, DTOs & utils | `app/api/src/common/filters/http-exception.filter.ts`, `app/api/src/common/guards/rate-limit.guard.ts`, `app/api/src/common/guards/jwt-auth.guard.ts`, `app/api/src/common/guards/permissions.guard.ts`, `app/api/src/common/decorators/rate-limit.decorator.ts`, `app/api/src/common/decorators/current-user.decorator.ts`, `app/api/src/common/decorators/require-permissions.decorator.ts`, `app/api/src/common/types/auth.types.ts`, `app/api/src/common/dto/pagination-query.dto.ts`, `app/api/src/common/utils/api-response.ts`, `app/api/src/common/debug/query-profiler.ts` |
| Auth module | `app/api/src/modules/auth/auth.module.ts`, `app/api/src/modules/auth/auth.controller.ts`, `app/api/src/modules/auth/auth.service.ts`, `app/api/src/modules/auth/dto/` |
| Roles & permissions module | `app/api/src/modules/roles/roles.module.ts`, `app/api/src/modules/roles/roles.controller.ts`, `app/api/src/modules/roles/permissions.controller.ts`, `app/api/src/modules/roles/roles.service.ts`, `app/api/src/modules/roles/dto/` |
| Users module | `app/api/src/modules/users/users.module.ts`, `app/api/src/modules/users/users.controller.ts`, `app/api/src/modules/users/users.service.ts`, `app/api/src/modules/users/dto/` |
| Health endpoint | `app/api/src/modules/health/health.controller.ts`, `app/api/src/modules/health/health.module.ts` |
| Postman sync | `postman/coffe-pos.postman_collection.json`, `scripts/sync-postman.mjs` |

## Web (`app/web/`)
| Purpose | Path |
| :--- | :--- |
| Root app, config & CSS | `app/web/app/app.vue`, `app/web/nuxt.config.ts`, `app/web/app/assets/css/main.css` |
| Layouts & pages | `app/web/app/layouts/default.vue`, `app/web/app/pages/index.vue` |
| Reusable UI components | `app/web/app/components/ui/ToastContainer.vue` |
| Composables | `app/web/app/composables/useApi.ts`, `app/web/app/composables/useToast.ts`, `app/web/app/composables/useI18n.ts` |
| Locales | `app/web/app/locales/en.ts`, `app/web/app/locales/km.ts` |
