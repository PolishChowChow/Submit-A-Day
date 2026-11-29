This is the NestJS REST API for the Submit-A-Day mobile app (`../mobile`). The full map is in `PROJECT_STRUCTURE.md`: read it before changing anything, and update it when folders, endpoints, conventions or dependencies change.

## Versions have changed: do not trust your training data

This project runs NestJS 12, TypeORM 1, TypeScript 6, Express 5 and Vitest 4 as native ESM on Node 24. Several of these are newer majors than most examples online. APIs you remember from NestJS 10 or TypeORM 0.3 may be renamed, moved or removed.

1. Read the installed versions in `package.json`.
2. Check the API in the installed types (`node_modules/<pkg>/**/*.d.ts`) before using it.
3. Docs: https://docs.nestjs.com and https://typeorm.io. Check that a page matches the installed major.

## Commands

Run from `server/`, not the repo root.

```bash
npm run start:dev   # needs MySQL and a filled-in .env
npx tsc --noEmit    # typecheck
npm run lint        # oxlint, type-aware
npm test            # unit tests
npm run test:e2e    # whole API over HTTP, in-memory fake DB (no MySQL needed)
```

Run typecheck, lint, unit and e2e tests before declaring any task done.

## Rules

- **ESM:** relative imports end in `.js` (`./day.entity.js`). Classes injected through constructors (services, `Repository`) must be value imports, not `import type`.
- **The API contract is shared with mobile.** Response shapes must match `mobile/src/features/*/types.ts`, and paths must match `mobile/src/features/*/api.ts`. Change both sides together.
- **Routes are protected by default** (global `AuthGuard`). Mark a route `@Public()` only if it really is public.
- **Scope every query by `userId`.** Another user's resource is a 404, never a 403.
- **Return 401 only for a bad session.** The mobile app signs the user out on any 401. A failed GitHub exchange is a 400 (bad code) or 502 (GitHub down), never a 401.
- **Never attach an external identity to an existing account by email.** Emails aren't verified at sign-up, so that allows account takeover. Match `oauth_accounts.providerUserId`; link only through the signed-in `/auth/github/link`.
- **Never store, log or return a provider's access token or the client secret.** `GitHubClient` uses GitHub's token once to read the profile.
- **Never return entities.** Map them with a `to<Name>Response()` function, so `passwordHash` and internal columns stay out of responses.
- **Every request body has a DTO** with class-validator rules. The global pipe rejects unknown properties.
- **Entity relations use `Relation<T>`.** Without it, circular imports crash at load time under ESM.
- **Never enable `DB_SYNCHRONIZE` outside development**, and don't write code that depends on it.
- **Every entity change ships with a migration** (`npm run db:migration:generate`, then list it in `src/database/migrations/index.ts`). Never edit a migration that may have run somewhere: add a new one. `npm run db:migration:check` must pass.
- **Nothing secret in the image.** `.env*` stays out of the Docker build context (`.dockerignore`); production settings come from the host's `.env.production`.
- **Never log request bodies, tokens or passwords.**
- If a service starts using a repository method the e2e fake lacks (`test/fake-database.module.ts`), add it to the fake.
- Don't commit `.env`. New env vars go in `config/env.ts`, `.env.example` and `PROJECT_STRUCTURE.md`.
