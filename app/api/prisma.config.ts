import { defineConfig, env } from 'prisma/config';

try {
  process.loadEnvFile();
} catch {
  // .env file is optional when DATABASE_URL is already set in the environment
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'pnpm run db:seed',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
