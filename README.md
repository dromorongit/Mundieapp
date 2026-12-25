# Mundieapp

Mundie is a social media platform for students and creators.

## Deploy (Railway)

1. Create a PostgreSQL database on Railway and link it to the service.
2. Set `DATABASE_URL` in Railway service variables (from the Postgres connection string).
3. Deploy — `railway.json` runs `npm run db:migrate` before deploy, starts with `npm run start`, and healthchecks `/api/health`.
4. Verify `GET /api/health` returns `{"status":"ok","database":{"connected":true}}`.
