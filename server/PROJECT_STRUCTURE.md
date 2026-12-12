# Project Structure: Submit-A-Day API

NestJS REST API for the Submit-A-Day mobile app (`../mobile`). Node 24, ESM, TypeScript 6.

| Concern | Tool |
|---|---|
| Framework | NestJS 12 on Express 5 |
| Database | MySQL 8 via TypeORM 1 (`mysql2` driver) |
| Auth | JWT (`@nestjs/jwt`, HS256) + scrypt password hashes (`node:crypto`) |
| Validation | `class-validator` + `class-transformer` through a global `ValidationPipe` |
| Config | `@nestjs/config` with a hand-written `validateEnv` |
| HTTP hardening | `helmet`, CORS allow-list, 100 kB JSON body limit |
| Tests | Vitest + Supertest |
| Lint / format | oxlint (type-aware) + Prettier |

> Keep this file updated whenever folders, conventions, endpoints, or core dependencies change.

**New here?** Copy `.env.example` to `.env`, set `JWT_SECRET`, the `DB_*` values and the **required** `GITHUB_*` values ([setup](#setup)), run `npm install`, `npm run db:up` (MySQL in Docker) and `npm run start:dev`. Then read [Request lifecycle](#request-lifecycle) and [Conventions](#conventions). There's no database yet? Run `npm run test:e2e`: it exercises the whole API against an in-memory fake.

**Contents:**
[Directory tree](#directory-tree) ·
[Endpoints](#endpoints) ·
[Domain model](#domain-model) ·
[Request lifecycle](#request-lifecycle) ·
[Authentication](#authentication) ·
[GitHub sign-in](#github-sign-in) ·
[CORS](#cors) ·
[Validation & errors](#validation--errors) ·
[Database](#database-typeorm--mysql) ·
[Conventions](#conventions) ·
[Recipes](#recipes) ·
[Configuration](#configuration) ·
[Testing](#testing) ·
[Commands](#scripts--commands) ·
[Deployment](#deployment) ·
[Not done yet](#not-done-yet) ·
[Dependencies](#key-dependencies)

---

## Directory tree

```
server/
├── .env.example                  # Env template (committed). Copy to .env
├── .env                          # Local env vars (git-ignored); also read by compose.yml
├── .env.production.example       # Template for .env.production on the deploy host (never committed)
├── compose.yml                   # Local MySQL 8.4 container (npm run db:up)
├── compose.prod.yml              # Production: API image + MySQL on one host (see Deployment)
├── Dockerfile / .dockerignore    # Production image: dist/ + prod node_modules, built from server/ only
├── nest-cli.json                 # Nest CLI: sourceRoot src, clears dist on build
├── tsconfig.json                 # nodenext ESM, decorators + emitDecoratorMetadata
├── tsconfig.build.json           # Build config (excludes test/ and *.spec.ts)
├── vitest.config.ts              # Unit tests: src/**/*.spec.ts
├── vitest.config.e2e.ts          # E2E tests: test/**/*.e2e-spec.ts (+ the env they run with)
├── .oxlintrc.json / .prettierrc  # Lint and format rules
├── src/
│   ├── main.ts                   # Bootstrap: create app → configureApp → listen on 0.0.0.0:PORT
│   ├── app.setup.ts              # Express-level setup shared with e2e: /api prefix, body limit, helmet, CORS
│   ├── app.module.ts             # Root module: config, DB, features, global ValidationPipe + filter, middleware
│   │
│   ├── config/
│   │   ├── env.ts                # Env type + validateEnv (app won't boot on bad config)
│   │   └── env.spec.ts
│   ├── database/
│   │   ├── database.module.ts    # TypeORM MySQL connection (swapped for a fake in e2e)
│   │   ├── database-options.ts   # Shared MySQL options + ENTITIES: synchronize in dev, migrations otherwise
│   │   ├── data-source.ts        # For the TypeORM CLI only (npm run db:migrate / db:migration:*)
│   │   ├── migrations/           # Schema history; index.ts lists them (MIGRATIONS), oldest first
│   │   └── seed.ts               # Dev seed: test accounts with tasks + history (npm run db:seed)
│   │
│   ├── common/                   # Cross-cutting, feature-agnostic
│   │   ├── database-errors.ts    # isDuplicateKeyError (MySQL ER_DUP_ENTRY)
│   │   ├── middleware/
│   │   │   └── request-logger.middleware.ts   # X-Request-Id + one log line per request
│   │   ├── decorators/
│   │   │   ├── public.decorator.ts            # @Public(): skip the auth guard
│   │   │   └── current-user.decorator.ts      # @CurrentUser(): { id } of the signed-in user
│   │   └── filters/
│   │       └── query-failed.filter.ts         # Duplicate key → 409; other DB errors → generic 500
│   │
│   ├── health/
│   │   └── health.controller.ts  # GET /api/health (public, pings the DB)
│   ├── users/                    # No controller: users are reached through /auth
│   │   ├── user.entity.ts        # User (passwordHash NULL = GitHub-only) + UserResponse type
│   │   ├── oauth-account.entity.ts  # OAuthAccount: a connected GitHub account
│   │   ├── users.service.ts      # Users + connected accounts; toResponse (never exposes passwordHash)
│   │   └── users.module.ts       # Exports UsersService
│   ├── auth/
│   │   ├── auth.controller.ts    # /auth/register, /login, /me, /github, /github/link, DELETE /github
│   │   ├── auth.service.ts       # Password + GitHub sign-in, link/unlink rules, issues JWTs
│   │   ├── auth.guard.ts         # Global guard: Bearer token required unless @Public()
│   │   ├── auth.module.ts        # JwtModule config + registers the guard as APP_GUARD
│   │   ├── password.ts           # scrypt hash / verify + dummy hash against timing leaks
│   │   ├── password.spec.ts
│   │   ├── github/
│   │   │   ├── github.client.ts       # Code exchange (client secret + PKCE), profile + email lookup
│   │   │   └── github.client.spec.ts  # Against a stubbed fetch: request shape, errors, email choice
│   │   └── dto/                  # SignInDto, SignUpDto (auth.dto.ts), GitHubAuthDto (github-auth.dto.ts)
│   ├── tasks/                    # Recurring tasks (the checklist each day is built from)
│   │   ├── task.entity.ts        # Task + toTaskResponse
│   │   ├── tasks.controller.ts   # GET /tasks, POST /tasks
│   │   ├── tasks.service.ts      # list, create, MAX_TASKS_PER_USER
│   │   ├── tasks.module.ts       # Exports TasksService (used by days)
│   │   └── dto/create-task.dto.ts
│   └── days/                     # Day submissions
│       ├── day.entity.ts         # Day (unique per user + date)
│       ├── day-task.entity.ts    # DayTask: snapshot of one task on one day
│       ├── days.controller.ts    # GET /days, GET /days/:id, POST /days
│       ├── days.service.ts       # list, get, create (one per user per date) + toDayResponse
│       ├── days.service.spec.ts  # Duplicate-day rule, incl. the race caught by the unique index
│       ├── days.module.ts
│       └── dto/create-day.dto.ts
│
└── test/
    ├── app.e2e-spec.ts           # Whole HTTP stack: auth, guard, CORS, middleware, every endpoint
    ├── github-auth.e2e-spec.ts   # GitHub sign-in / link / unlink rules, with GitHub faked
    └── fake-database.module.ts   # In-memory DataSource standing in for MySQL
```

Generated / ignored: `node_modules/`, `dist/`, `coverage/`, `*.tsbuildinfo`, `.env`.

Each feature folder follows the same shape: `<name>.entity.ts`, `<name>.service.ts`, `<name>.controller.ts`, `<name>.module.ts`, `dto/`.

---

## Endpoints

Everything is under **`/api`** (`API_PREFIX` in `app.setup.ts`). The mobile app's `EXPO_PUBLIC_API_URL` is the bare origin (`http://localhost:3000`); its axios client adds `/api`.
Every route needs `Authorization: Bearer <token>` unless marked 🔓.

| Method | Path | Body → Response | Errors |
|---|---|---|---|
| GET | `/api/health` 🔓 | → `{ status: 'ok' }` | 503 DB unreachable |
| POST | `/api/auth/register` 🔓 | `{ name, email, password }` → `201 { token, user }` | 400 invalid, 409 email taken |
| POST | `/api/auth/login` 🔓 | `{ email, password }` → `200 { token, user }` | 400 invalid, 401 wrong credentials |
| GET | `/api/auth/me` | → `User` | 401 |
| POST | `/api/auth/github` 🔓 | `{ code, redirectUri, codeVerifier }` → `200 { token, user }` (creates the account on first use) | 400 bad/expired code, no verified email, redirect not allowed · 409 email has a password account · 502 GitHub down |
| POST | `/api/auth/github/link` | `{ code, redirectUri, codeVerifier }` → `200 User` | 400 bad code · 401 · 409 GitHub account belongs to someone else / a different one is connected |
| DELETE | `/api/auth/github` | → `200 User` | 400 GitHub is the only sign-in method · 401 |
| GET | `/api/tasks` | → `Task[]` (checklist order: `position`, then creation order) | 401 |
| POST | `/api/tasks` | `{ title }` → `201 Task` (added last) | 400 invalid or more than 50 tasks, 401 |
| PUT | `/api/tasks/order` | `{ ids: string[] }` (every one of your task ids, in the new order) → `200 Task[]` | 400 not exactly your tasks each once / not UUIDs, 401 |
| DELETE | `/api/tasks/:id` | → `204` (submitted days keep their copy of the task) | 400 id isn't a UUID, 401, 404 not yours / not found |
| GET | `/api/days` | → `Day[]` (newest first) | 401 |
| GET | `/api/days/:id` | → `Day` | 400 id isn't a UUID, 401, 404 not yours / not found |
| POST | `/api/days` | `{ date: 'YYYY-MM-DD', completedTaskIds: string[], note? }` → `201 Day` | 400 invalid / foreign task id, 401, 409 date already submitted |

Response shapes are the mobile types, field for field:

```ts
User    = { id: string; email: string; name: string; hasPassword: boolean; github: { login: string } | null }
Task    = { id: string; title: string }
Day     = { id: string; date: 'YYYY-MM-DD'; tasks: DayTask[]; note?: string; createdAt: ISO string }
DayTask = { taskId: string; title: string; completed: boolean }
```

`note` is left out (not `null`) when empty, matching `note?: string` on the client. The mobile app's Add habit and Edit habits dialogs (Today screen) create, reorder and delete tasks.

**If you change a shape, change `mobile/src/features/<feature>/types.ts` in the same change.**

---

## Domain model

```
users                         tasks (recurring)                days (one per user per date)
┌────────────────────────┐    ┌──────────────────────────┐     ┌──────────────────────────────────┐
│ id           uuid PK   │◀─┬─│ userId   FK → users ✝    │     │ id        uuid PK                │
│ email        UNIQUE    │  │ │ id       uuid PK         │     │ userId    FK → users ✝           │
│ name                   │  │ │ title    varchar(200)    │     │ date      DATE                   │
│ passwordHash  NULL     │  │ │ createdAt datetime(6)    │     │ note      TEXT NULL              │
│ createdAt              │  │ └──────────────────────────┘     │ createdAt datetime(6)            │
└────────────────────────┘  │                                  │ UNIQUE (userId, date)            │
                            └──────────────────────────────────└──────────────────────────────────┘
                                                                     ▲
                              day_tasks (snapshot)                   │
                              ┌──────────────────────────────────┐   │
                              │ id        uuid PK                │   │
                              │ dayId     FK → days ✝ ───────────┼───┘
                              │ taskId    char(36), no FK        │
                              │ title     copy of the task title │
                              │ completed boolean                │
                              │ position  checklist order        │
                              └──────────────────────────────────┘

oauth_accounts (connected sign-in providers)
┌───────────────────────────────────────────────┐
│ id             uuid PK                        │
│ userId         FK → users ✝                   │
│ provider       'github'                       │
│ providerUserId GitHub's numeric user id       │
│ username       GitHub login (display only)    │
│ UNIQUE (provider, providerUserId)             │  one user per GitHub account
│ UNIQUE (userId, provider)                     │  one GitHub account per user
└───────────────────────────────────────────────┘
✝ = ON DELETE CASCADE
```

- **Task** is something the user repeats every day ("Read 20 pages"). Listed by `createdAt` (microsecond precision), then `id`.
- **Day** records one date. On `POST /api/days` the server reads the user's current tasks and writes one `day_tasks` row for **each** of them: `completed = true` for the ids in `completedTaskIds`, `false` for the rest. The client never sends the full list.
- **`day_tasks.title` is a copy** and `taskId` has **no foreign key**, on purpose: renaming or deleting a task later must not rewrite past days.
- **One submission per user per date**, enforced twice in `DaysService.create`:
  1. **Check:** `existsBy({ userId, date })` → 409 `You already submitted this day.` before anything is written.
  2. **Unique index:** two requests at the same moment (double tap, two devices) can both pass the check. The `uq_days_user_date` index rejects the second INSERT, and the service turns that `ER_DUP_ENTRY` into the **same** 409 and message.

  The first submission always wins; a refused one changes nothing. Another user can submit the same date. The app treats the 409 as "already done" and refetches.
- **A user signs in with a password, GitHub, or both.** `passwordHash` is `NULL` for accounts created with GitHub; the connected GitHub account is a row in `oauth_accounts`. See [GitHub sign-in](#github-sign-in).
- Deleting a user cascades to their tasks, days, day tasks and connected accounts.
- `date` is the **user's** calendar date, as the client sends it. The server has no notion of the user's timezone (see [Not done yet](#not-done-yet)).

---

## Request lifecycle

In the order a request meets them:

```
request
  │  Express layer (app.setup.ts)
  ├─ JSON body parser      100 kB limit → 413 when larger
  ├─ helmet                security headers, removes X-Powered-By
  ├─ CORS                  preflight answered here; see CORS
  │  Nest layer (app.module.ts, auth.module.ts)
  ├─ RequestLoggerMiddleware   sets X-Request-Id, logs on finish      (every route)
  ├─ AuthGuard (APP_GUARD)     verifies Bearer JWT → req.user = { id } (unless @Public())
  ├─ ValidationPipe (APP_PIPE) body/params → DTO instance, or 400
  ├─ Controller → Service → Repository
  └─ Exception filters         QueryFailedFilter, then Nest's default
response
```

| Piece | File | What it does |
|---|---|---|
| Global prefix | `app.setup.ts` | Every controller path gets `/api` in front |
| Body limit | `app.setup.ts` | `useBodyParser('json', { limit: '100kb' })` |
| helmet | `app.setup.ts` | Standard security headers for a JSON API |
| CORS | `app.setup.ts` | `buildCorsOptions(CORS_ORIGINS)` |
| Request logger | `common/middleware/request-logger.middleware.ts` | Keeps an incoming `X-Request-Id` if it's safe (≤ 64 chars, `[\w-]`), else generates a UUID. Echoes it in the response and logs `METHOD /path STATUS 12.3ms [id]`: `log` < 400, `warn` 4xx, `error` 5xx |
| Auth guard | `auth/auth.guard.ts` | See *Authentication* |
| Validation | `app.module.ts` | `whitelist` + `forbidNonWhitelisted` + `transform` |
| DB error filter | `common/filters/query-failed.filter.ts` | Safety net for DB errors a service didn't handle: `ER_DUP_ENTRY` → generic 409 `This already exists.`; any other `QueryFailedError` is logged and becomes a plain 500 |

**What is never logged:** request bodies, headers (so no passwords, no tokens), query strings.

`configureApp()` is shared by `main.ts` and the e2e tests, so tests run the same Express stack as production. Put new Express-level setup there, not in `main.ts`.

---

## Authentication

1. **Register** (`SignUpDto`): name trimmed, email trimmed and lower-cased, password 8–128 chars. If the email exists → 409. Otherwise the password is hashed and a token is returned with the user.
2. **Login** (`SignInDto`): looks the user up by normalized email and verifies the password. A **wrong password and an unknown email give the same 401** (`Invalid email or password.`) and take the same time: an unknown email is checked against `DUMMY_PASSWORD_HASH`.
3. **Token**: JWT `{ sub: userId }`, HS256, signed with `JWT_SECRET`, valid for `JWT_EXPIRES_IN` seconds (default 7 days). The algorithm is pinned on verify.
4. **Every other request**: `AuthGuard` reads `Authorization: Bearer <token>`. Missing, malformed, forged or expired → 401. Valid → `req.user = { id }`, read in handlers with `@CurrentUser()`.
5. **`/auth/me` for a deleted user** answers 401, not 404, so the app signs out instead of showing an error.

The mobile app signs out on **any 401** while it holds a token. So answer 401 only when the session itself is bad, never for "you can't do this" (that's 403) or "not found" (404).

**Protected by default.** `AuthGuard` is registered globally (`APP_GUARD` in `auth.module.ts`). A new controller is protected without doing anything. Opt out per handler or per controller with `@Public()`.

**Ownership.** The guard only proves *who* is calling. Each service scopes its queries by `userId` (`where: { id, userId }`). Another user's resource is a **404**, not a 403, so ids can't be probed.

Passwords: `password.ts`, scrypt from `node:crypto` (no native build step), stored as `scrypt$<salt hex>$<key hex>` so the algorithm can be changed later. A GitHub-only account (`passwordHash` NULL) fails password login with the same 401, in the same time.

---

## GitHub sign-in

OAuth 2.0 authorization-code flow with **PKCE**. The app does the browser part; the server does the part that needs the **client secret**.

```
app (expo-auth-session)                     server                              GitHub
  │ tap "Continue with GitHub"
  │ open github.com/login/oauth/authorize ─────────────────────────────────────▶ user approves
  │   client_id, redirect_uri, state, code_challenge (S256)
  │ ◀──────────────────────────────── redirect  mobile://oauth/github?code&state
  │ (state checked by expo-auth-session)
  │ POST /api/auth/github { code, redirectUri, codeVerifier } ─▶
  │                                            POST /login/oauth/access_token ─▶ client_id + client_secret
  │                                              + code + redirect_uri + code_verifier
  │                                            GET /user, GET /user/emails ────▶
  │                                            find / create user (rules below)
  │ ◀──────────────────────────── { token, user }   (our JWT, same as password login)
```

- **GitHub's access token is used for those two reads and dropped.** It is never stored, logged or returned. The app never sees a GitHub token or the secret.
- `GitHubClient.authenticate` (`auth/github/github.client.ts`):
  - rejects a `redirectUri` that isn't in `GITHUB_REDIRECT_URIS` before calling GitHub;
  - gives every GitHub call a 10 s timeout;
  - picks a **verified** email, primary first, lower-cased.
- Errors: a bad, expired or reused code is a 400 (GitHub answers 200 with an `error` field). GitHub down or unreachable is a 502. (There is no "not configured" case: the server won't start without the `GITHUB_*` settings.)
- **GitHub problems are never a 401.** The app signs out on any 401, and a failed *Connect GitHub* must not sign the user out.

### Account rules (`AuthService`)

| Situation | `POST /auth/github` | `POST /auth/github/link` (signed in) |
|---|---|---|
| GitHub id already connected to user U | signs in as U (refreshes the shown login) | U is the caller: no-op · someone else: **409** |
| New GitHub id, its email is free | **creates** a user (no password) + connection | connects it (any email: the account email doesn't change) |
| New GitHub id, its email belongs to an existing account | **409** "Sign in with your password, then connect GitHub in Settings." | connects it |
| Caller already has a different GitHub account | — | **409** "Disconnect it first." |
| GitHub has no verified email | **400** | connects it (email not needed) |

`DELETE /auth/github` disconnects. It's refused (400) when the account has no password, because GitHub is then its only way in.

**Why no automatic linking by email.** Password sign-up doesn't verify emails. If GitHub sign-in attached to any account with the same email, someone could register `victim@example.com` with their own password first, then share that account once the real owner signs in with GitHub (pre-account takeover). So a GitHub identity only ever joins an existing account through `/link`, which needs that account's session. Match on `providerUserId` (GitHub's numeric id), never on email or login: both can change.

**Double tap:** two simultaneous first sign-ins both try to create the user. The unique keys reject the second; the service then finds the first one's account and signs in with it.

### Setup

1. **Register an app on GitHub** (Settings → Developer settings). Pick one of:
   - **GitHub App (recommended):** it accepts several callback URLs, so one app covers the development build and web. Under *Account permissions*, set **Email addresses → Read-only**, or GitHub won't share the email and new users get the "no verified email" 400. Webhooks can be off.
   - **OAuth App:** it has one callback URL, so it covers **one** platform. The server holds one client ID/secret pair, so use it for the platform you're testing. The app requests the `read:user user:email` scopes.
2. **Callback URL(s)**, exactly as the app builds them (`makeRedirectUri({ path: 'oauth/github' })`):
   - development build: `mobile://oauth/github` (the `scheme` in `mobile/app.json`)
   - Expo web: `http://localhost:8081/oauth/github`
   - **Expo Go is not supported** for OAuth (Expo's guidance): use a development build (`npx expo run:android` / `run:ios`) or web.
3. **Server `.env` (required):** `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URIS` (the same URLs, comma-separated). **The API, the seed script and anything else that loads the config refuse to start until all three are set.** The error names the missing variable. Restart the API afterwards.
4. **App `mobile/.env`:** `EXPO_PUBLIC_GITHUB_CLIENT_ID` = the same client ID (public), then restart `npx expo start`. The GitHub buttons appear on Sign in, Sign up and Settings.

Changing `scheme` in `app.json` changes the redirect URL: update GitHub, `GITHUB_REDIRECT_URIS`, and rebuild the app.

---

## CORS

```ts
// app.setup.ts → buildCorsOptions(CORS_ORIGINS)
no Origin header             → allowed   (iOS/Android app, curl, server-to-server)
Origin in CORS_ORIGINS       → allowed   (Expo web: http://localhost:8081)
any other Origin             → no CORS headers, so the browser blocks the response
```

- **CORS only concerns browsers.** The native app never sends `Origin`, so it is never affected. Expo **web** is.
- Allowed: methods `GET POST PUT PATCH DELETE`, headers `Content-Type Authorization X-Request-Id`; `X-Request-Id` is exposed to the client. `credentials: false` (Bearer tokens, no cookies). Preflight cached 10 min.
- `CORS_ORIGINS` is comma-separated, exact match. Trailing slashes are stripped, but scheme and port must match (`http://localhost:8081` ≠ `http://127.0.0.1:8081`).
- **CORS is not access control.** Anything outside a browser can call the API. The auth guard protects the data.

---

## Validation & errors

DTOs are classes in each feature's `dto/` folder. The global `ValidationPipe`:
- **`whitelist` + `forbidNonWhitelisted`**: a property the DTO doesn't declare is a 400. A client can't slip in `isAdmin: true` or `userId`.
- **`transform`**: runs `@Transform` (trimming, lower-casing emails) and hands the handler a real DTO instance.

The messages for name, email and password match the mobile form rules in `mobile/src/features/auth/validation.ts`. Keep them in sync.

**Error body:** Nest's default, which the app's `toApiError` reads:

```json
{ "statusCode": 409, "message": "You already submitted this day.", "error": "Conflict" }
{ "statusCode": 400, "message": ["Name is too short", "Enter a valid email"], "error": "Bad Request" }
```

The app shows `message` (or its first item) for 4xx. For 5xx it shows its own generic text and never the body. Even so, never put SQL, stack traces or internal ids in a message.

Throw Nest's HTTP exceptions from services: `NotFoundException`, `ConflictException`, `BadRequestException`, `UnauthorizedException`. Write the message for the end user: the app shows it as-is.

---

## Database (TypeORM + MySQL)

Configured in `database/database-options.ts` (shared with the migration CLI) and `database/database.module.ts`:

| Option | Value | Why |
|---|---|---|
| `autoLoadEntities` | `true` | Entities register themselves through `TypeOrmModule.forFeature([...])` in their module; no global list to maintain |
| `synchronize` | `DB_SYNCHRONIZE` | Creates/alters tables from the entities. **Development only**: `validateEnv` refuses it in production |
| `migrations` / `migrationsRun` | `MIGRATIONS` / `!DB_SYNCHRONIZE` | Without synchronize (always in production), pending migrations run on boot, before the first request. Each in its own transaction |
| `charset` | `utf8mb4` | Full Unicode (emoji in notes and titles) |
| `timezone` | `'Z'` | `DATETIME` values are read and written as UTC |
| `dateStrings` | `['DATE']` | `DATE` columns come back as `'YYYY-MM-DD'` strings. A JS `Date` would be midnight in some timezone and can shift the day |
| `retryAttempts` / `retryDelay` | `3` / `2000` | If MySQL is down the app exits after ~6 s instead of hanging |

**Entity rules** (see `days/day.entity.ts`):
- Primary keys: `@PrimaryGeneratedColumn('uuid')`. The mobile app treats ids as strings.
- Give every column an explicit `type` (and `length`). Don't rely on TypeORM's inference.
- Keep the foreign key as a plain column (`userId`) next to the relation, so services can filter by it without joins.
- Wrap relation property types in **`Relation<T>`** (`user?: Relation<User>`). This project is ESM; without the wrapper, `emitDecoratorMetadata` references the other class at load time, and circular imports (`Day` ↔ `DayTask`) crash with "Cannot access before initialization".
- `createdAt`: `@CreateDateColumn({ type: 'datetime', precision: 6 })`. Must match MySQL's `CURRENT_TIMESTAMP(6)` default; keeps creation order stable.
- **Every schema change needs a migration** (see [Migrations](#migrations)). CI fails when the entities and the migrations disagree.
- Entities never leave the service layer as-is. Map them with a `to<Name>Response()` function (`toUserResponse`, `toTaskResponse`, `toDayResponse`). That's what keeps `passwordHash` out of responses.

### Migrations

Production never uses `synchronize`: the schema is the list in `src/database/migrations/index.ts`, applied in order on boot. Development keeps `DB_SYNCHRONIZE=true`, so you don't run migrations day to day, but you **write** one for every entity change:

1. Change the entity.
2. Generate it against a database at the **previous** schema (an empty one with the existing migrations applied, not your synchronized dev DB, which already matches the entities):
   ```bash
   npm run db:migration:generate -- src/database/migrations/AddTaskColor
   ```
   `DB_*` environment variables pick the database (they override `.env`). Read the generated SQL: it's what production will run.
3. Import the class in `migrations/index.ts` and append it to `MIGRATIONS`.
4. `npm run db:migrate`, then `npm run db:migration:check` (exit 0 = entities and migrations agree). CI runs the same two against an empty MySQL.

`npm run db:migration:revert` undoes the latest one. An index MySQL uses for a foreign key can't simply be dropped (`ER_DROP_INDEX_FK`): add the new index first, drop the old one in a later migration.

Switching an existing synchronized database to migrations: it has the tables but no `migrations` table, so the initial migration would fail with "table exists". Start from an empty database (`npm run db:reset`, data lost), or insert the initial migration's row into `migrations` by hand once.

### Local MySQL (Docker)

`compose.yml` runs **MySQL 8.4** (LTS) as the `mysql` service of the `submit-a-day` project. Only the database runs in Docker; the API runs on your machine with `npm run start:dev`.

```bash
npm run db:up      # start (docker compose up -d --wait: returns once MySQL is healthy)
npm run db:logs    # follow MySQL logs
npm run db:seed    # insert the test accounts below (re-runnable)
npm run db:down    # stop; data is kept in the mysql-data volume
npm run db:reset   # stop AND delete all data (docker compose down -v)
```

- **One `.env` for both.** Compose reads `server/.env` and creates the database `DB_NAME` and user `DB_USER` / `DB_PASSWORD`, which the API then connects with. If any of the three is missing, `db:up` stops with a message naming it.
- **They're applied on first start only.** MySQL creates the user when the volume is empty. If you change `DB_USER`, `DB_PASSWORD` or `DB_NAME` later, run `npm run db:reset` and then `db:up`. Otherwise the API gets "Access denied".
- `DB_USER` can't be `root` and `DB_PASSWORD` can't be empty (the image refuses both). The root password is random and printed once in the first logs. Nothing here uses it.
- **Port:** `127.0.0.1:${DB_PORT}` → `3306`. It's bound to IPv4 localhost only, so the database isn't reachable from your network. Use `DB_HOST=127.0.0.1`. If a local MySQL already holds 3306, change `DB_PORT` in `.env` (both sides follow).
- **Healthcheck:** `mysqladmin ping` over TCP as the app user. It turns healthy only once the real server accepts that user, not during first-run initialization. The first start takes ~20–30 s.
### Seed data (test accounts)

`npm run db:seed` (`src/database/seed.ts`) inserts test accounts through TypeORM. The tables must exist first: start the API once (`DB_SYNCHRONIZE=true` creates them; without it, migrations do). Like the API, it needs a complete `.env`, including the `GITHUB_*` values.

| Email | History | Use it to test |
|---|---|---|
| `demo@example.com` | 5 tasks, the last 7 days submitted, today open | Same data as the app's mock mode: Today checklist, a 7-day streak, History, day detail |
| `streak@example.com` | 5 tasks, 51 days over ~2 months with gaps | Calendar and streaks: current **10**, best **22**, every completion level from 0/5 to 5/5 |
| `new@example.com` | 3 tasks, no submissions | First submission, 0-day streak, empty History |

Password for all three: **`password123`**.

- **Re-runnable.** Each run deletes and recreates **only these three accounts** (matched by email; their tasks and days go with them by cascade), in one transaction. Your other users are untouched. Re-run it to reset them after testing.
- **Dates are relative to today** on this machine (local time, like the app's `todayIsoDate`), so today is always open. Re-run it on a later day to move the history forward.
- Days are written with the same snapshot `DaysService.create` stores: every task, completed or not.
- Refuses to run with `NODE_ENV=production`.
- It compiles `src/` to `build/seed/` (git-ignored) first, so it doesn't touch `dist/` while `start:dev` is running.
- To add an account or change history, edit `ACCOUNTS` in `seed.ts`. Keep `demo@example.com` in step with `mobile/src/dev/mock-api.ts`.

- **SQL shell:** `docker compose exec mysql mysql -u <DB_USER> -p <DB_NAME>` (it asks for the password).
- The container runs in UTC (`TZ`). The API reads and writes UTC anyway (`timezone: 'Z'`).

---

## Conventions

- **Feature modules own their code**: entity, service, controller, module, DTOs. Another feature uses it only through its **exported service** (e.g. `DaysModule` imports `TasksModule` for `TasksService`), never its repository.
- **Controllers stay thin**: read the user, body and params, call the service, return. Rules and queries live in services.
- **Services take `userId` first** and scope every query by it.
- **Responses are plain objects** built by a mapper function, never raw entities.
- **Shared ≠ feature.** Put something in `src/common` only when it's cross-cutting (middleware, decorators, filters).
- **ESM imports end in `.js`**, even for `.ts` files: `import { Day } from './day.entity.js'`. Use `import type` for type-only imports, but **not** for classes used in constructor injection (`Repository`, services): Nest needs their runtime value.
- File names: kebab-case with a role suffix (`*.entity.ts`, `*.service.ts`, `*.dto.ts`, `*.spec.ts`).
- Relative imports (no path aliases).
- Before finishing a task: `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run test:e2e`.

---

## Recipes

| I want to… | Do this |
|---|---|
| **Add an endpoint to a feature** | Add the method to the service (scope it by `userId`), a handler to the controller, and a DTO in `dto/` if it takes a body. Add an e2e test. Update [Endpoints](#endpoints) and the mobile `api.ts` / `types.ts` |
| **Add a public endpoint** | As above, plus `@Public()` on the handler (or the controller) |
| **Add a feature** | Copy `src/tasks/` to `src/<name>/` and rename. Import `<Name>Module` in `app.module.ts`. Export the service only if another feature needs it |
| **Add an entity** | Create `<name>.entity.ts` and add it to that module's `TypeOrmModule.forFeature([...])`. That's what registers it (autoLoadEntities). Follow the *Entity rules* above |
| **Change a column** | Change the entity (the dev DB follows on restart), then add a migration for production: [Migrations](#migrations) |
| **Add an env var** | Add it to `Env` and `validateEnv` in `config/env.ts`, to `.env.example`, to `vitest.config.e2e.ts` if required, and to [Configuration](#configuration). Read it with `config.get('NAME', { infer: true })` on a `ConfigService<Env, true>` |
| **Add a middleware** | Write a `NestMiddleware` class in `common/middleware/`, then `consumer.apply(...)` in `AppModule.configure`. Express 5 route syntax: `'{*splat}'` = every route |
| **Answer 409 for a new unique rule** | Add a unique index on the entity. In the service, check first and throw `ConflictException('<message for the user>')`, and wrap the `save` so `isDuplicateKeyError(error)` (`common/database-errors.ts`) throws the same exception: that covers the race. Copy `DaysService.create`. Without the wrap, `QueryFailedFilter` still gives a 409, but with a generic message |
| **Allow another browser origin** | Add it to `CORS_ORIGINS` (comma-separated). No code change |

---

## Configuration

### Environment variables

Read once at startup by `validateEnv` (`config/env.ts`). A missing or malformed value stops the app with a clear error.

| Name | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development` \| `production` \| `test` |
| `PORT` | `3000` | Listens on `0.0.0.0` so a phone on the LAN can reach it |
| `DB_HOST` | `127.0.0.1` | Not `localhost`: the Docker port is bound to IPv4 only |
| `DB_PORT` | `3306` | Also the host port `compose.yml` publishes |
| `DB_USER` | — | **Required**. Also creates the container's user (not `root`) |
| `DB_PASSWORD` | empty | The API allows empty; the Docker container doesn't |
| `DB_NAME` | — | **Required**. Also creates the container's database |
| `DB_SYNCHRONIZE` | `false` | `true` = TypeORM manages the schema. Refused when `NODE_ENV=production` |
| `JWT_SECRET` | — | **Required**, at least 32 characters. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `JWT_EXPIRES_IN` | `604800` | Token lifetime in **seconds** (7 days) |
| `CORS_ORIGINS` | empty | Comma-separated browser origins, e.g. `http://localhost:8081` |
| `GITHUB_CLIENT_ID` | — | **Required.** GitHub App / OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | — | **Required. Secret**, server only. Used for the code exchange |
| `GITHUB_REDIRECT_URIS` | — | **Required.** Comma-separated, exact, absolute redirect URLs the app may use (also registered on GitHub), e.g. `mobile://oauth/github,http://localhost:8081/oauth/github` |

`cp .env.example .env` and fill it in. `.env` is git-ignored: never commit it.

### Reaching the API from the app

`mobile/.env` → `EXPO_PUBLIC_API_URL` must be an address the **device** can reach:

| Where the app runs | `EXPO_PUBLIC_API_URL` |
|---|---|
| Web, iOS simulator | `http://localhost:3000` |
| Android emulator | `http://10.0.2.2:3000` |
| Physical phone | `http://<your PC's LAN IP>:3000` (same Wi-Fi; allow port 3000 through the firewall) |

Also set `EXPO_PUBLIC_USE_MOCKS=false` there, or the app keeps using its in-memory fake.

---

## Testing

| Kind | Files | Runs against |
|---|---|---|
| Unit | `src/**/*.spec.ts` (next to the code) | Plain functions: env parsing, password hashing |
| E2E | `test/*.e2e-spec.ts` | The **real** `AppModule` over HTTP (Supertest): middleware, CORS, guard, pipes, controllers, services |

The e2e suite replaces `DatabaseModule` with `FakeDatabaseModule` (`test/fake-database.module.ts`), an in-memory `DataSource`:

```ts
Test.createTestingModule({ imports: [AppModule] })
  .overrideModule(DatabaseModule)
  .useModule(FakeDatabaseModule)
```

- It implements **only** the repository methods the services call today: `create`, `save`, `find`, `findOne`, `findOneBy`, `existsBy`, `countBy`. `where` is plain equality, and only top-level `order` is supported. **If a service starts using another method (or a QueryBuilder), add it to the fake**, or the e2e test fails with "is not a function".
- It **enforces unique keys** declared on entities (`@Unique`, `unique: true`), throwing the same `QueryFailedError` / `ER_DUP_ENTRY` as MySQL.
- Every call **waits one event-loop turn**, like a real round trip. That lets concurrent requests interleave, so races (e.g. two simultaneous submissions of the same day) show up in tests. Keep it when adding methods.
- It does **not** check foreign keys, column types, cascades or SQL. Those need a run against the real MySQL container (no such test suite yet).
- The e2e env (`JWT_SECRET`, `CORS_ORIGINS`, …) is set in `vitest.config.e2e.ts`. It has to exist before `AppModule` is imported, because `ConfigModule.forRoot` validates at import time.
- One app instance serves the whole file, so use a fresh email per test (`register('x@example.com')`).

---

## Scripts & commands

```bash
npm run start:dev       # watch mode
npm run start:debug     # watch + inspector
npm run build           # nest build → dist/
npm run start:prod      # node dist/main
npm run db:up           # start MySQL in Docker, wait until healthy
npm run db:logs         # follow MySQL logs
npm run db:seed         # insert test accounts (see Seed data)
npm run db:migrate      # apply pending migrations to the DB_* database
npm run db:migration:generate -- src/database/migrations/<Name>  # new migration from entity changes
npm run db:migration:check     # exit 1 if the entities need a migration
npm run db:migration:revert    # undo the latest migration
npm run db:down         # stop MySQL (data kept)
npm run db:reset        # stop MySQL and delete its data
npm run lint            # oxlint --type-aware src/ test/
npm run format          # prettier --write
npx tsc --noEmit        # typecheck
npm test                # unit tests
npm run test:e2e        # e2e tests (no database needed)
npm run test:cov        # unit tests with coverage
```

Run `npm` commands from `server/`, not the repo root.

---

## Deployment

What gets deployed is a **Docker image of the API**, not the repository. The deploy host needs no source code, no `mobile/`, no Node and no build step: only Docker, `compose.prod.yml` and a `.env.production`.

**The image** (`Dockerfile`, build context `server/`): a build stage compiles TypeScript and prunes dev dependencies; the runtime stage holds `dist/`, production `node_modules` and `package.json`, runs as the `node` user, and has a health check on `/api/health`. No `.env` goes in (`.dockerignore`): settings arrive as environment variables. It isn't bundled into a single file on purpose: Nest needs TypeScript's decorator metadata, which bundlers like esbuild don't emit.

**Building it**: `.github/workflows/server.yml` tests every push and pull request touching `server/` (including the migrations, against a real MySQL) and, on `main`, pushes `ghcr.io/<owner>/submit-a-day-api:latest` and `:sha-<commit>`. By hand: `docker build -t submit-a-day-api server`.

**Running it** on a host with Docker:

1. Copy `compose.prod.yml` there, and `.env.production.example` as `.env.production`. Fill it in: a new `JWT_SECRET` and DB password, a production GitHub OAuth App, `CORS_ORIGINS`, `API_IMAGE`.
2. If the image is private: `docker login ghcr.io` with a token that has `read:packages`.
3. `docker compose -f compose.prod.yml --env-file .env.production up -d`. MySQL starts, the API waits until it's healthy, runs pending migrations, then listens on `127.0.0.1:API_PORT`.
4. Choose where `api` and `web` listen with `BIND_ADDRESS` in `.env.production`: `127.0.0.1` (default, this host only) or the host's **Tailscale address** (`tailscale ip -4`), which makes them reachable at `http://100.x.y.z:<API_PORT>` from every device in the tailnet, and from a reverse proxy that runs in Docker (such a proxy can't use the host's `127.0.0.1`: that is its own container, and Docker drops its traffic to ports published there, a 504 Gateway Time-out). Never `0.0.0.0` on a host with a public IP. Put a TLS reverse proxy in front for HTTPS, forwarding to `http://<BIND_ADDRESS>:<API_PORT>` (and `:<WEB_PORT>` for the web app). The mobile app's `EXPO_PUBLIC_API_URL` is the proxy's `https://` name: release builds and https pages can't call plain `http://`.
   - With a Tailscale address, Docker must start after Tailscale has its address, or after a reboot the containers fail with "cannot assign requested address". Once: `sudo systemctl edit docker` → `[Unit]` `After=tailscaled.service` `Wants=tailscaled.service`.

**Updating**: `docker compose -f compose.prod.yml --env-file .env.production pull`, then `up -d` again. New migrations run when the new container boots. Pin `API_IMAGE` to a `:sha-…` tag to roll back (a rollback doesn't undo migrations). Back up the `mysql-data` volume (e.g. a nightly `mysqldump`) before relying on it.

Migrations on boot assume **one** API container. Before running several replicas, move `npm run db:migrate` into a separate release step.

### Continuous deployment (over Tailscale)

On every push to `main`, after the image is pushed, `.github/workflows/deploy.yml` deploys it: `server.yml` deploys the `api`, `web.yml` the `web` service, each pinned to `sha-<commit>`. The production host is reachable only inside the Tailscale tailnet (a `100.x.y.z` address), so the GitHub runner joins the tailnet for the job as an **ephemeral node tagged `tag:ci`**, then uses SSH to that address:

1. uploads this commit's `server/compose.prod.yml` to `DEPLOY_PATH` (the repo is the source of truth: edits made to that file on the host are overwritten),
2. `docker compose pull <service>` and `up -d` (the api also starts `mysql`, which is left alone if it's running),
3. checks health on the host (`/api/health`, or the web root) for up to 150 s; on failure it prints the service's logs and the job fails.

Deploys never run in parallel and are never cancelled halfway (concurrency group `deploy-production`).

**Registry permissions**: CI pushes with the workflow's `GITHUB_TOKEN`, which may only write packages linked to this repository. The image builds set the label `org.opencontainers.image.source` to the repo, so a package **created by CI** is linked automatically. A package first created by a manual `docker push` is not: CI then fails with `denied: permission_denied: read_package`. Fix it once per package: GitHub → Packages → the package → **Package settings** → **Manage Actions access** → add this repository with role **Write** (or delete the package and let CI recreate it).

**One-time setup**

1. **Tailscale policy** (admin console → Access controls): define the tag and let it reach the host's SSH port only. Tag the host (e.g. `tag:prod`), or use its address as `dst`:
   ```json
   "tagOwners": { "tag:ci": ["autogroup:admin"], "tag:prod": ["autogroup:admin"] },
   "grants": [ { "src": ["tag:ci"], "dst": ["tag:prod"], "ip": ["tcp:22"] } ]
   ```
   Check it with the policy file's tests before saving.
2. **Tailscale OAuth client** (Settings → OAuth clients): scope **Auth Keys: write**, tag `tag:ci`. Copy its ID and secret.
3. **On the host:**
   - a deploy user that can run `docker` without `sudo` (in the `docker` group),
   - logged in to the registry **as that user**: `docker login ghcr.io` with a token that only has `read:packages`,
   - `DEPLOY_PATH` (e.g. `/srv/submit-a-day`) owned by it, containing a complete `.env.production`,
   - a dedicated SSH key for CI: generate `ssh-keygen -t ed25519 -f deploy_key -N ""` on your PC, append `deploy_key.pub` to the user's `~/.ssh/authorized_keys`.
   - `curl` installed (used by the health check).
4. **GitHub** → Settings → Environments → **production** (add required reviewers there if deploys should wait for approval):
   - Secrets: `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `DEPLOY_SSH_KEY` (the private `deploy_key`), `DEPLOY_SSH_KNOWN_HOSTS` (the host key, from a machine in the tailnet: `ssh-keyscan -t ed25519 100.x.y.z`).
   - Variables: `DEPLOY_HOST` (the host's Tailscale `100.x.y.z` address; anything else is rejected), `DEPLOY_USER`, `DEPLOY_PATH`, and optionally `DEPLOY_SSH_PORT`. For SSH on another port, take the host key with `ssh-keyscan -t ed25519 -p <port> 100.x.y.z` (it prints `[100.x.y.z]:<port> …`): the deploy then uses that port even without `DEPLOY_SSH_PORT`, which is only needed to make it explicit, or for hashed entries (`ssh-keyscan -H`). Allow that port instead of `tcp:22` in the Tailscale policy.

**Manual deploys and rollback**: re-run a past workflow run (its `deploy` job redeploys that run's `sha-` image), or on the host set `API_IMAGE`/`WEB_IMAGE` to an older `sha-` tag and run `docker compose … up -d` (with `--profile web` for the web app). Manual commands use the tags in `.env.production`, not the pinned one CI deployed; `:latest` is the same image as the newest `sha-` tag.

## Not done yet

Known gaps, roughly in the order they'll matter:

| Gap | Impact |
|---|---|
| **Proxy-aware logging** | Behind a reverse proxy the request log shows the proxy's IP. Set Express `trust proxy` if real client IPs matter (e.g. for rate limiting) |
| **Database backups** | `compose.prod.yml` keeps MySQL in a volume; nothing backs it up yet |
| **Login rate limiting** | `/auth/login` and `/auth/register` can be brute-forced. Add `@nestjs/throttler` |
| **Task management** | Create, list, reorder and delete (mobile: Edit habits dialog). No rename yet: delete and re-add instead |
| **Timezones** | The client decides the date. The server accepts any valid date (future and backfilled). Storing the user's timezone would let it validate "today" |
| **Pagination** | `GET /api/days` returns every day. The app's streak and calendar read the full list, so paging needs client changes too |
| **Sessions** | No refresh tokens and no revocation. Sign-out only forgets the token on the device |
| **Account flows** | No email verification, password reset, profile edit or account deletion. A GitHub-only account can't add a password yet, so it can't disconnect GitHub |
| **GitHub in production** | Tested against a faked GitHub (e2e) and a stubbed `fetch` (unit), not yet against github.com. Needs a registered app (see [GitHub sign-in → Setup](#setup)) |
| **E2E against MySQL** | The fake DB checks unique keys, but not foreign keys, types or SQL |
| **`npm audit`** | 5 findings, all via `@nestjs/mau` (deploy tooling, dev-only). Remove it if unused |

---

## Key dependencies

| Area | Packages |
|---|---|
| Framework | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` 12, `reflect-metadata`, `rxjs` |
| Config | `@nestjs/config` |
| Database | `@nestjs/typeorm`, `typeorm` 1, `mysql2` |
| Auth | `@nestjs/jwt` (passwords: built-in `node:crypto`) |
| Validation | `class-validator`, `class-transformer` |
| Security | `helmet` |
| Tooling | `@nestjs/cli`, `typescript` 6, `vitest` 4, `supertest`, `oxlint`, `prettier` |
