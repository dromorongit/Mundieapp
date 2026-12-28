# Mundieapp

Mundie is a social media platform for students and creators.

## Deploy (Railway)

1. Create a PostgreSQL database on Railway and link it to the service.
2. Set `DATABASE_URL` in Railway service variables (from the Postgres connection string).
3. Deploy — `npm run start` applies migrations via `db:migrate` before `next start`, then healthchecks `/api/health`. Migrations already applied are skipped, and a failed migration prevents the app from starting on a half-updated database.
4. Verify `GET /api/health` returns `{"status":"ok","database":{"connected":true}}`.
