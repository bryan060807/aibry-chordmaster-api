# AIBRY ChordMaster API

Small Express API for ChordMaster song history backed by PostgreSQL.

## Runtime

- Node.js 20.19 or newer
- npm
- PostgreSQL remains on Fedora
- Default API port: `3002`

## Environment

Copy `.env.example` to `.env` and set the real database password.

```env
PORT=3002
DATABASE_URL=postgresql://aibry:<password>@fedora.local:5432/chordmaster
AUTH_ALLOWED_ORIGINS=https://chordmaster.aibry.shop,http://localhost:5173,http://127.0.0.1:5173,http://windows.local:5173,http://localhost:3200,http://127.0.0.1:3200,http://windows.local:3200
```

The API requires `DATABASE_URL` at startup so it cannot accidentally fall back to a local Windows PostgreSQL instance.

If `AUTH_ALLOWED_ORIGINS` is omitted, the API still allows the built-in safe defaults for `https://chordmaster.aibry.shop` plus the common local Windows development origins above.

## Windows Startup

```powershell
cd C:\Users\bryan\aibry\projects\aibry-chordmaster-api
npm install
npm run check
npm start
```

Health check:

```powershell
Invoke-WebRequest http://localhost:3002/health
```
