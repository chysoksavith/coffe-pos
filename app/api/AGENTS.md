# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project:
- `src/main.ts` creates the app with global prefix `api/v1` and listens on `PORT` (`3001` by default).
- `src/app.module.ts` is the root module that imports the others.
- `src/prisma/prisma.service.ts` wraps Prisma 7 with `@prisma/adapter-pg` connected to PostgreSQL database `coffe`.
- Unit tests sit beside the code as `*.spec.ts` and e2e tests are in `test/`; Vitest runs them (`pnpm test`, `pnpm test:e2e`).

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.
