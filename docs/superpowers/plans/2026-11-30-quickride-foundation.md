# QuickRide Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bootstrap QuickRide with a pnpm/NestJS monorepo, local Docker infrastructure, JWT auth in the gateway, health checks, GitHub Actions CI, and the first CD deploy to Oracle.

**Architecture:** Four NestJS services live in one pnpm monorepo. The gateway is the only public service and owns auth in MVP. Postgres, Redis, and RabbitMQ run via Docker Compose. This plan delivers a deployable foundation; ride, driver, and matching business logic get separate plans.

**Tech Stack:** Node 22, pnpm 10, NestJS 11, TypeScript 5.x strict, Prisma 6, PostgreSQL 16, Redis 7, RabbitMQ 3.13, Caddy 2, Docker Compose, GitHub Actions, GHCR, `@nestjs/config`, `joi`, `nestjs-pino`, `@nestjs/throttler`, `@nestjs/swagger`, k6.

**Spec:** `docs/superpowers/specs/2026-11-30-grab-clone-backend-design.md`

## Global Constraints

- Node `22`; pnpm `10`; TypeScript `strict: true`; no `any` in exported interfaces.
- Service names: `gateway`, `ride-service`, `driver-service`, `matching-service`.
- Ports: gateway `3000`, ride `3001`, driver `3002`, matching `3003`.
- Only gateway is public; internal services bind inside the Docker network.
- Health response: `{ "status": "ok", "service": "<service-name>" }`.
- Auth routes: `/api/v1/auth/*`; current user: `/api/v1/me`.
- Passwords hashed with `bcryptjs`; refresh tokens stored as SHA-256 hashes, never plaintext.
- Secrets come from `.env` locally and GitHub Secrets on the server; never commit `.env`.
- One replica per service in MVP; brief deploy downtime is acceptable.
- Commit after every task.

## Review Focus

- **Duplicate registration:** two concurrent requests for the same email must yield one user and `409`, not two rows or a 500.
- **Revoked/expired refresh token:** must return `401` and must not mint a new token.
- **Missing env vars:** app must fail at startup with a clear message, not crash on first request.
- **Infra not ready:** Compose health checks and app readiness must prevent serving before Postgres/Redis/RabbitMQ are usable.
- **Docker build context:** image build must include workspace files, lockfile, Prisma schema, and generated client; CI must catch a broken Dockerfile.
- **Home bootstrap slow:** gateway must not call internal services sequentially; a slow optional section must not block the whole response.

---

### Task 1: Monorepo + gateway health

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `.nvmrc`
- Create: `.gitignore`
- Create: `.editorconfig`
- Create: `eslint.config.mjs`
- Create: `.prettierrc`
- Create: `apps/gateway/package.json`
- Create: `apps/gateway/tsconfig.json`
- Create: `apps/gateway/tsconfig.build.json`
- Create: `apps/gateway/nest-cli.json`
- Create: `apps/gateway/src/main.ts`
- Create: `apps/gateway/src/app.module.ts`
- Create: `apps/gateway/src/health/health.controller.ts`
- Create: `apps/gateway/src/health/health.controller.spec.ts`
- Create: `apps/gateway/test/health.e2e-spec.ts`
- Create: `apps/gateway/test/jest-e2e.json`
- Modify: `README.md`

**Interfaces:**
- Produces: `GET /health` → `{ status: 'ok', service: 'gateway' }`
- Produces: package name `@quickride/gateway`; root workspace name `quickride`.

- [ ] **Step 1: Create workspace files and failing tests**

`package.json` scripts must include:

```json
{
  "name": "quickride",
  "private": true,
  "packageManager": "pnpm@10.0.0",
  "scripts": {
    "build": "pnpm -r build",
    "lint": "eslint .",
    "typecheck": "pnpm -r typecheck",
    "test": "pnpm -r test"
  }
}
```

`health.controller.spec.ts`:

```ts
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns ok for gateway', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok', service: 'gateway' });
  });
});
```

`health.e2e-spec.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('GET /health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => app.close());

  it('returns gateway health', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', service: 'gateway' });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @quickride/gateway test -- health.controller.spec.ts`

Expected: FAIL because `HealthController`/`AppModule` does not exist.

- [ ] **Step 3: Implement the minimal gateway**

`health.controller.ts`:

```ts
import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  check(): { status: 'ok'; service: 'gateway' } {
    return { status: 'ok', service: 'gateway' };
  }
}
```

`app.module.ts` imports `HealthController`. `main.ts` listens on `process.env.PORT ?? 3000`.

- [ ] **Step 4: Run unit and e2e tests**

Run: `pnpm --filter @quickride/gateway test`
Expect: PASS.

Run: `pnpm --filter @quickride/gateway test:e2e`
Expect: PASS.

- [ ] **Step 5: Commit baseline**

```bash
git add AGENTS.md README.md recap.md decisions.md docs package.json pnpm-workspace.yaml tsconfig.base.json .nvmrc .gitignore .editorconfig eslint.config.mjs .prettierrc apps/gateway
git commit -m "chore: bootstrap pnpm monorepo and gateway health"
```

---

### Task 2: Three service skeletons + shared contracts

**Files:**
- Create: `libs/contracts/package.json`
- Create: `libs/contracts/src/index.ts`
- Create: `libs/common/package.json`
- Create: `libs/common/src/index.ts`
- Create: `apps/ride-service/*` (same Nest skeleton pattern as gateway)
- Create: `apps/driver-service/*`
- Create: `apps/matching-service/*`

**Interfaces:**
- Produces: `ServiceName = 'gateway' | 'ride-service' | 'driver-service' | 'matching-service'`.
- Produces: `HealthResponse = { status: 'ok'; service: ServiceName }`.
- Produces: `RideSummary = { id: string; status: RideStatus; pickupAddress: string; dropoffAddress: string; fareCents: number | null }`.
- Produces: `RideStatus = 'REQUESTED' | 'MATCHING' | 'ASSIGNED' | 'ARRIVING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_DRIVER'`.
- Produces: `GET /health` on each service, returning `{ status: 'ok', service: '<name>' }`.

- [ ] **Step 1: Write failing health tests for all three services**

Each app gets a unit test and an e2e test with its own expected `service` value. Example for ride:

```ts
expect(new HealthController().check()).toEqual({ status: 'ok', service: 'ride-service' });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @quickride/ride-service test`

Expected: FAIL because the app does not exist.

- [ ] **Step 3: Implement the three skeletons**

Copy the gateway skeleton, change package name, port, and health service string. `libs/contracts` exports `ServiceName`, `HealthResponse`, and event-name constants. `libs/common` exports shared types only.

- [ ] **Step 4: Run all tests and typecheck**

Run: `pnpm -r test`
Run: `pnpm -r typecheck`
Expect: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps libs pnpm-workspace.yaml
git commit -m "feat: add ride, driver, matching skeletons and shared libs"
```

---

### Task 3: Local infrastructure with Docker Compose

**Files:**
- Create: `infra/compose/docker-compose.yml`
- Create: `infra/compose/init-db.sql`
- Create: `.env.example`
- Create: `infra/caddy/Caddyfile`

**Interfaces:**
- Produces: Postgres on `localhost:5432`, databases `grab_auth`, `grab_rides`, `grab_drivers`.
- Produces: Redis on `localhost:6379`, RabbitMQ on `localhost:5672`, management UI on `15672`.
- Produces: env names exactly `DATABASE_URL`, `REDIS_URL`, `RABBITMQ_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `INTERNAL_TOKEN`, `CORS_ORIGIN`.

- [ ] **Step 1: Write Compose and init SQL**

`init-db.sql`:

```sql
CREATE DATABASE grab_rides;
CREATE DATABASE grab_drivers;
```

Compose uses `postgres:16-alpine`, `redis:7-alpine`, `rabbitmq:3.13-management-alpine`, named volumes, and health checks. Postgres env: `POSTGRES_USER=quickride`, `POSTGRES_PASSWORD=quickride`, `POSTGRES_DB=grab_auth`.

- [ ] **Step 2: Validate Compose syntax**

Run: `docker compose -f infra/compose/docker-compose.yml config`
Expected: exit 0, no interpolation errors.

- [ ] **Step 3: Start infra and verify readiness**

Run: `docker compose -f infra/compose/docker-compose.yml up -d postgres redis rabbitmq`
Run: `docker compose -f infra/compose/docker-compose.yml exec -T postgres pg_isready -U quickride`
Run: `docker compose -f infra/compose/docker-compose.yml exec -T redis redis-cli ping`
Run: `docker compose -f infra/compose/docker-compose.yml exec -T rabbitmq rabbitmq-diagnostics -q ping`
Expected: ready, `PONG`, `ping succeeded`.

- [ ] **Step 4: Verify databases exist**

Run: `docker compose -f infra/compose/docker-compose.yml exec -T postgres psql -U quickride -d postgres -c "\l"`
Expected: `grab_auth`, `grab_rides`, `grab_drivers` listed.

- [ ] **Step 5: Commit**

```bash
git add infra .env.example
git commit -m "chore: add local postgres redis and rabbitmq compose stack"
```

---

### Task 4: Prisma + users persistence

**Files:**
- Create: `apps/gateway/prisma/schema.prisma`
- Create: `apps/gateway/prisma/migrations/*/migration.sql` (generated)
- Create: `apps/gateway/src/prisma/prisma.module.ts`
- Create: `apps/gateway/src/prisma/prisma.service.ts`
- Create: `apps/gateway/src/users/users.module.ts`
- Create: `apps/gateway/src/users/users.service.ts`
- Create: `apps/gateway/src/users/users.service.spec.ts`
- Modify: `apps/gateway/package.json` (scripts `prisma:generate`, `prisma:migrate`, `prisma:deploy`)

**Interfaces:**
- Produces: `UsersService.findByEmail(email: string): Promise<User | null>`
- Produces: `UsersService.findById(id: string): Promise<User | null>`
- Produces: `UsersService.create(input: { email: string; passwordHash: string; fullName: string; role: Role }): Promise<User>`
- Produces: Prisma models `User`, `RefreshToken`; enums `Role`, `UserStatus`.

- [ ] **Step 1: Write failing persistence test**

Use a real test DB `grab_auth_test`; before each test delete `refresh_tokens` then `users`. Assert:
- create returns a user with normalized lowercase email;
- duplicate email rejects;
- `findByEmail` finds the created user;
- `findById` finds the created user and returns `null` for a missing id.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @quickride/gateway test -- users.service.spec.ts`
Expected: FAIL because Prisma client/service does not exist.

- [ ] **Step 3: Implement schema and service**

Schema:

```prisma
model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String
  fullName     String
  role         Role     @default(CUSTOMER)
  status       UserStatus @default(ACTIVE)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id        String   @id @default(uuid())
  userId    String
  tokenHash String   @unique
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

enum Role { CUSTOMER DRIVER ADMIN }
enum UserStatus { ACTIVE SUSPENDED }
```

Create migration with `pnpm --filter @quickride/gateway prisma:migrate -- --name init_auth`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @quickride/gateway test -- users.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/gateway/prisma apps/gateway/src/prisma apps/gateway/src/users apps/gateway/package.json
git commit -m "feat: add prisma auth schema and users persistence"
```

---

### Task 5: Register, login, and `/me`

**Files:**
- Create: `apps/gateway/src/auth/auth.module.ts`
- Create: `apps/gateway/src/auth/auth.controller.ts`
- Create: `apps/gateway/src/auth/auth.service.ts`
- Create: `apps/gateway/src/auth/auth.service.spec.ts`
- Create: `apps/gateway/src/auth/dto/register.dto.ts`
- Create: `apps/gateway/src/auth/dto/login.dto.ts`
- Create: `apps/gateway/src/auth/jwt.strategy.ts`
- Create: `apps/gateway/src/auth/jwt-auth.guard.ts`
- Create: `apps/gateway/src/auth/current-user.decorator.ts`
- Create: `apps/gateway/test/auth.e2e-spec.ts`
- Modify: `apps/gateway/src/app.module.ts`

**Interfaces:**
- Produces: `POST /api/v1/auth/register` body `{ email, password, fullName, role }` → `{ accessToken, refreshToken, user }`.
- Produces: `POST /api/v1/auth/login` body `{ email, password }` → same shape.
- Produces: `GET /api/v1/me` with `Authorization: Bearer <accessToken>` → `{ id, email, fullName, role }`.
- Produces: `PublicUser = { id: string; email: string; fullName: string; role: Role }`.

- [ ] **Step 1: Write failing auth tests**

Unit tests cover:
- register hashes password with `bcryptjs` and never returns `passwordHash`;
- duplicate email throws `ConflictException`;
- login with wrong password throws `UnauthorizedException`;
- `me` rejects missing/invalid access token.

E2E tests cover the three endpoints with a real test DB.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @quickride/gateway test -- auth.service.spec.ts`
Run: `pnpm --filter @quickride/gateway test:e2e -- auth.e2e-spec.ts`
Expected: FAIL because auth module does not exist.

- [ ] **Step 3: Implement DTOs, service, controller, JWT strategy, guard**

Use `class-validator` with `@IsEmail()`, `@MinLength(8)`, and `@IsIn([Role.CUSTOMER, Role.DRIVER])` for register. Normalize email to lowercase. Use `JWT_ACCESS_SECRET` and `JWT_ACCESS_TTL`; access payload is `{ sub, role, type: 'access' }`. Register/login return a refresh token placeholder until Task 6.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @quickride/gateway test`
Run: `pnpm --filter @quickride/gateway test:e2e`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/gateway/src/auth apps/gateway/src/app.module.ts apps/gateway/test/auth.e2e-spec.ts
git commit -m "feat: add auth register login and me endpoints"
```

---

### Task 6: Refresh rotation, logout, and auth hardening

**Files:**
- Modify: `apps/gateway/src/auth/auth.service.ts`
- Modify: `apps/gateway/src/auth/auth.controller.ts`
- Modify: `apps/gateway/src/auth/auth.service.spec.ts`
- Modify: `apps/gateway/test/auth.e2e-spec.ts`
- Create: `apps/gateway/src/common/request-id.middleware.ts`
- Create: `apps/gateway/src/common/http-exception.filter.ts`
- Create: `apps/gateway/src/common/logger.config.ts`
- Create: `apps/gateway/src/config/env.validation.ts`
- Create: `apps/gateway/src/config/env.validation.spec.ts`
- Modify: `apps/gateway/src/main.ts`
- Modify: `apps/gateway/src/app.module.ts`
- Modify: `apps/gateway/package.json`

**Interfaces:**
- Produces: `POST /api/v1/auth/refresh` body `{ refreshToken }` → new token pair; old token revoked.
- Produces: `POST /api/v1/auth/logout` with access token + `{ refreshToken }` → `204`.
- Produces: every response includes `x-request-id`; invalid DTO returns `400` with a stable error shape.
- Produces: JSON logs with request id; auth endpoints rate-limited; CORS from `CORS_ORIGIN`; Swagger at `/docs` outside production.

- [ ] **Step 1: Write failing tests**

Cover:
- refresh rotates token and revokes old hash;
- reused revoked refresh token returns `401`;
- logout revokes token;
- invalid register body returns `400`;
- response contains `x-request-id`;
- repeated auth requests return `429` after the configured limit;
- CORS preflight from `CORS_ORIGIN` succeeds;
- `validateEnv({})` throws with a message naming `DATABASE_URL`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @quickride/gateway test`
Run: `pnpm --filter @quickride/gateway test:e2e`
Expected: FAIL on missing refresh/logout behavior.

- [ ] **Step 3: Implement refresh/logout and middleware**

Refresh token payload: `{ sub, role, type: 'refresh', jti }`. Store SHA-256 hash with `expiresAt`; rotate by revoking old row and creating a new row in one transaction. Add global `ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`. Add request-id middleware and exception filter. Add `nestjs-pino` with redaction for `authorization`, `password`, `refreshToken`; add `@nestjs/throttler` (global 100/min, auth 10/min); enable CORS from `CORS_ORIGIN`; enable Swagger at `/docs` when `NODE_ENV !== 'production'`. Add `ConfigModule.forRoot({ isGlobal: true, validationSchema })` with Joi; required vars are the exact list in Task 3.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @quickride/gateway test`
Run: `pnpm --filter @quickride/gateway test:e2e`
Expect: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/gateway/src apps/gateway/test
git commit -m "feat: add refresh rotation logout and request hardening"
```

---

### Task 7: Bootstrap BFF + performance instrumentation

**Files:**
- Create: `apps/gateway/src/bootstrap/bootstrap.module.ts`
- Create: `apps/gateway/src/bootstrap/bootstrap.controller.ts`
- Create: `apps/gateway/src/bootstrap/bootstrap.service.ts`
- Create: `apps/gateway/src/bootstrap/bootstrap.service.spec.ts`
- Create: `apps/gateway/test/bootstrap.e2e-spec.ts`
- Create: `apps/gateway/src/config/pricing.config.ts`
- Create: `tests/load/bootstrap.js`
- Modify: `apps/gateway/src/app.module.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `UsersService.findById`, `JwtAuthGuard`, `@CurrentUser()` from Task 4–6.
- Produces: `GET /api/v1/bootstrap` → `{ user: PublicUser; activeRide: RideSummary | null; recentRides: RideSummary[]; pricing: PricingConfig; serverTime: string }`.
- Produces: `BootstrapService.get(userId: string): Promise<BootstrapResponse>`.
- Produces: `PricingConfig = { baseFareCents: number; perKmCents: number; perMinCents: number; currency: 'VND' }`.
- Foundation values: `activeRide = null`, `recentRides = []` until ride-service exists.

- [ ] **Step 1: Write failing unit and e2e tests**

Unit test:

```ts
it('returns user, empty ride placeholders, and pricing', async () => {
  const result = await service.get('user-1');
  expect(result.user.id).toBe('user-1');
  expect(result.activeRide).toBeNull();
  expect(result.recentRides).toEqual([]);
  expect(result.pricing.currency).toBe('VND');
  expect(result.serverTime).toEqual(expect.any(String));
});
```

E2E test: `GET /api/v1/bootstrap` without token returns `401`; with token returns `200` and the shape above.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @quickride/gateway test -- bootstrap.service.spec.ts`
Run: `pnpm --filter @quickride/gateway test:e2e -- bootstrap.e2e-spec.ts`
Expected: FAIL because bootstrap module does not exist.

- [ ] **Step 3: Implement bootstrap service with parallel-safe contract**

Use `Promise.allSettled` and a `withTimeout(promise, 200)` helper for future ride-service calls. A failed optional section returns `null`/`[]`, not a 500. Add `x-response-time-ms` in `main.ts` middleware. Pricing is a static config with integer cents.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @quickride/gateway test`
Run: `pnpm --filter @quickride/gateway test:e2e`
Expect: PASS.

- [ ] **Step 5: Write and run k6 smoke test**

`tests/load/bootstrap.js` logs in during `setup`, uses 100 VUs for 30 seconds, and asserts:

```js
thresholds: {
  http_req_duration: ['p(95)<300'],
  http_req_failed: ['rate<0.01'],
}
```

Run with Docker:

```bash
docker run --rm -i -e BASE_URL=http://host.docker.internal:3000 grafana/k6 run - < tests/load/bootstrap.js
```

Expected: p95 < 300ms and failure rate < 1%.

- [ ] **Step 6: Commit**

```bash
git add apps/gateway/src/bootstrap apps/gateway/src/config apps/gateway/test/bootstrap.e2e-spec.ts tests/load package.json
git commit -m "feat: add bootstrap bff and performance smoke test"
```

---

### Task 8: Dockerfiles + full local Compose

**Files:**
- Create: `infra/docker/node-service.Dockerfile`
- Modify: `infra/compose/docker-compose.yml`
- Modify: `infra/caddy/Caddyfile`
- Create: `.dockerignore`

**Interfaces:**
- Produces: images for all four services, built with `ARG APP_NAME`.
- Produces: `docker compose up -d` starts gateway, three services, Postgres, Redis, RabbitMQ, Caddy.
- Produces: `GET http://localhost:8080/health` proxies to gateway.

- [ ] **Step 1: Write the parameterized Dockerfile**

```dockerfile
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps ./apps
COPY libs ./libs
RUN pnpm install --frozen-lockfile

FROM base AS build
ARG APP_NAME
RUN pnpm --filter @quickride/${APP_NAME} build

FROM node:22-alpine AS runtime
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/apps ./apps
COPY --from=base /app/libs ./libs
COPY --from=base /app/package.json /app/pnpm-workspace.yaml ./
ARG APP_NAME
CMD ["sh", "-c", "node apps/${APP_NAME}/dist/main.js"]
```

Adjust the output path if Nest emits `dist/apps/<app>/main.js`; keep the final `CMD` consistent with the actual build output.

- [ ] **Step 2: Add app services to Compose**

Add `gateway`, `ride-service`, `driver-service`, `matching-service`, and `caddy`. App services use `build.args.APP_NAME`, `env_file: ../../.env`, `depends_on` healthy infra, and no public ports except gateway/Caddy. Caddy listens on `:8080` locally and proxies `/api/*` and `/ws*` to `gateway:3000`.

- [ ] **Step 3: Build and start everything**

Run: `docker compose -f infra/compose/docker-compose.yml build`
Run: `docker compose -f infra/compose/docker-compose.yml up -d`
Expected: all containers running/healthy.

- [ ] **Step 4: Verify health endpoints**

Run: `curl http://localhost:3000/health`
Run: `curl http://localhost:3001/health`
Run: `curl http://localhost:3002/health`
Run: `curl http://localhost:3003/health`
Run: `curl http://localhost:8080/health`
Expected: each returns `status: ok` with the correct service name.

- [ ] **Step 5: Commit**

```bash
git add infra .dockerignore
git commit -m "chore: add service images and full local compose stack"
```

---

### Task 9: GitHub Actions CI

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: CI on every push/PR: lint, typecheck, unit tests, e2e tests with Postgres/Redis/RabbitMQ services, build all apps, Docker build matrix.
- Produces: no deployment in CI.

- [ ] **Step 1: Write the workflow**

Use `actions/checkout@v4`, `pnpm/action-setup@v4` with version `10`, `actions/setup-node@v4` with Node `22` and pnpm cache. Add service containers:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    env:
      POSTGRES_USER: quickride
      POSTGRES_PASSWORD: quickride
      POSTGRES_DB: grab_auth
    ports: ["5432:5432"]
    options: >-
      --health-cmd "pg_isready -U quickride"
      --health-interval 5s
      --health-timeout 5s
      --health-retries 10
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    ports: ["5672:5672"]
```

Create `grab_auth_test` before e2e, run `pnpm --filter @quickride/gateway prisma:deploy` with `DATABASE_URL` pointing at it.

- [ ] **Step 2: Validate YAML syntax**

Run: `npx --yes yaml-lint .github/workflows/ci.yml`
Expected: exit 0.

- [ ] **Step 3: Run the same commands locally**

Run: `pnpm install --frozen-lockfile`
Run: `pnpm lint`
Run: `pnpm typecheck`
Run: `pnpm -r test`
Run: `pnpm -r build`
Expected: PASS.

- [ ] **Step 4: Push and confirm CI green**

Push the branch. In GitHub Actions, confirm the CI job passes. If it fails, fix locally and push again.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add lint test build and docker validation workflow"
```

---

### Task 10: Oracle provisioning + CD

**Files:**
- Create: `infra/compose/docker-compose.prod.yml`
- Create: `infra/caddy/Caddyfile.prod`
- Create: `.github/workflows/cd.yml`
- Create: `scripts/deploy.sh`
- Create: `scripts/backup.sh`

**Interfaces:**
- Produces: on push to `main`, images pushed to GHCR with commit SHA tag.
- Produces: SSH deploy to `/opt/quickride`, migrations run, containers restarted, health checked.
- Produces: Caddy serves TLS on the demo domain.

- [ ] **Step 1: Provision Oracle manually**

Create an Always Free Ampere A1 VM: Ubuntu 24.04, 2 OCPU / 12 GB, 50 GB boot volume. Open ports `22`, `80`, `443`. Install Docker Engine + Compose plugin. Create `/opt/quickride` owned by the deploy user. Add the public SSH key from GitHub Secrets.

- [ ] **Step 2: Add GitHub Secrets**

Add `ORACLE_HOST`, `ORACLE_USER`, `ORACLE_SSH_KEY`, `GHCR_USERNAME`, `GHCR_TOKEN`, `DOMAIN`, `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INTERNAL_TOKEN`.

- [ ] **Step 3: Write production Compose and Caddy config**

`docker-compose.prod.yml` uses `image: ghcr.io/thevu09/quickride-<service>:${IMAGE_TAG}` for all four services, plus Postgres/Redis/RabbitMQ/Caddy. No build context. Caddy uses `{$DOMAIN}` and proxies `/api/*` and `/ws*` to `gateway:3000`.

- [ ] **Step 4: Write CD workflow**

CD steps: build/push matrix to GHCR, SSH, write `.env` from secrets (or copy existing env), `docker compose pull`, run migrations, `docker compose up -d`, `curl -fsS https://$DOMAIN/health`, rollback to previous tag on failure.

- [ ] **Step 5: Verify deployment**

Run locally: `docker compose -f infra/compose/docker-compose.prod.yml config`
Expected: exit 0.

Push to `main`; confirm CD succeeds. Then run: `curl -fsS https://<domain>/health`
Expected: `{ "status": "ok", "service": "gateway" }`.

- [ ] **Step 6: Commit**

```bash
git add .github/workflows/cd.yml infra/compose/docker-compose.prod.yml infra/caddy/Caddyfile.prod scripts
git commit -m "ci: add ghcr build and oracle ssh deployment"
```

---

### Task 11: README and runbook

**Files:**
- Modify: `README.md`
- Create: `docs/runbook/local.md`
- Create: `docs/runbook/deploy.md`

**Interfaces:**
- Produces: a new contributor can run local stack, run tests, seed a user, call auth endpoints, and deploy.

- [ ] **Step 1: Write README sections**

Include architecture diagram, service ports, prerequisites, `cp .env.example .env`, `docker compose up`, `pnpm install`, `pnpm test`, auth curl examples, CI/CD explanation, and link to the spec.

- [ ] **Step 2: Write runbooks**

`local.md`: reset volumes, run migrations, troubleshooting ports. `deploy.md`: Oracle provisioning, secrets, first deploy, rollback, backup/restore.

- [ ] **Step 3: Validate markdown**

Run: `npx --yes markdownlint-cli2 README.md docs/runbook/*.md`
Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add README.md docs/runbook
git commit -m "docs: add local and deployment runbooks"
```
