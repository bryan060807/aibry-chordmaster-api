# AGENTS.md — ChordMaster API

## Scope

This file applies to this repository:

```txt
C:\Users\bryan\aibry\projects\aibry-chordmaster-api
```

If this file conflicts with a parent `AGENTS.md`, follow this repo-level file for repo-specific work and the parent file for broad AIBRY operating policy.

## AIBRY Host Split

AIBRY uses a split-host model:

```txt
Fedora = infrastructure/control-plane host
Windows = app/runtime/operator host
```

Fedora owns infrastructure/control-plane concerns such as Postgres, durable storage, Cloudflare ingress, admin-proxy, aibry-admin, node-agent, systemd/Podman/Docker infrastructure, backups, rollback artifacts, and Fedora worker services.

Windows owns PM2-managed app runtimes, migrated app/API/UI processes where applicable, Garage Admin V2, and the Windows runtime worker.

Do not blur Fedora and Windows responsibilities.

## Secrets Policy

Never expose, log, commit, render, or pass to the frontend:

- `.env`
- `.env.*`
- API keys
- database passwords
- Cloudflare Access credentials
- AIBRY auth tokens
- worker auth tokens
- OAuth access tokens
- OAuth refresh tokens
- private keys/certificates
- service account JSON
- raw PM2 environment dumps

Do not ask the operator to paste secrets into chat.

Do not commit `node_modules`, unintended `dist`/build churn, raw logs, temporary browser profiles, database dumps, backup archives, or secrets.

## Git Hygiene

Before changes:

```bash
git status --short
git branch --show-current
git remote -v
```

Before any commit:

```bash
git diff --stat
git diff
```

Prefer targeted changes over broad rewrites. Avoid force-pushes unless explicitly approved.

## Project Role

This repo contains the ChordMaster API runtime.

Windows owns the app/API runtime. Fedora may own supporting infrastructure such as Postgres where applicable.

## Environment Rules

Do not hardcode database passwords, API keys, or secrets.

`.env.example` may use placeholders only.

Example placeholder style:

```txt
DATABASE_URL=postgresql://aibry:<password>@fedora.local:5432/chordmaster
```

Never commit real `.env` files.

## Runtime Rules

Keep server changes targeted.

Preserve existing API route behavior unless explicitly changing it.

Do not add broad CORS/open-origin defaults without a clear reason.

Do not move secrets to frontend state or logs.

## Validation

Use repo scripts if present:

```bash
npm run build
npm test
npm run check
```

At minimum for changed JS files:

```bash
node --check server.js
```

Also validate health/readiness endpoints if present.

Do not restart production runtime unless explicitly requested.

