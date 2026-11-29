# Submit-A-Day API

NestJS + TypeORM + MySQL backend for the mobile app in [`../mobile`](../mobile).

## Get started

1. Install dependencies and create your env file

   ```bash
   npm install
   cp .env.example .env   # then set JWT_SECRET, the DB_* values and the GITHUB_* values
   ```

   The server refuses to start until `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and
   `GITHUB_REDIRECT_URIS` are set: register a GitHub App first
   ([PROJECT_STRUCTURE.md → GitHub sign-in → Setup](PROJECT_STRUCTURE.md#setup)).

2. Start MySQL (Docker Desktop must be running) and the API

   ```bash
   npm run db:up          # MySQL 8.4 container from compose.yml; waits until it's healthy
   npm run start:dev      # http://localhost:3000/api
   ```

   The container takes its database, user and password from the same `.env`, so set those before
   the first `db:up`. Stop it with `npm run db:down` (data is kept); wipe it with `npm run db:reset`.

   With `DB_SYNCHRONIZE=true` (development only) the tables are created on boot.
   Check it's up: `curl http://localhost:3000/api/health`.

   Then load test accounts (`demo@example.com`, `streak@example.com`, `new@example.com`, password
   `password123`): `npm run db:seed`. Re-run it any time to reset them.

3. Point the app at it: in `mobile/.env` set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_USE_MOCKS=false`
   (an Android emulator needs `http://10.0.2.2:3000`; a phone needs your PC's LAN IP).

## Deploy

The API ships as a Docker image built from `server/` only (CI pushes it to GHCR on `main`); the host runs `compose.prod.yml` with its own `.env.production`. Schema changes are TypeORM migrations, applied on boot. Steps: [PROJECT_STRUCTURE.md → Deployment](PROJECT_STRUCTURE.md#deployment).

## Test

```bash
npm test               # unit
npm run test:e2e       # the whole API over HTTP, against an in-memory fake database
```

## Learn more

- [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md): directory tree, endpoints, data model, request lifecycle, auth, CORS, conventions, recipes, configuration and known gaps.
- [AGENTS.md](AGENTS.md): rules for coding agents working in this folder.
