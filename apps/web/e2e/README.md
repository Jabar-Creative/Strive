# E2E (`R-01`)

Satu alur utuh PRD §18.3 di browser sungguhan, terhadap stack **mode demo**.

Di CI: job `e2e` di `.github/workflows/ci.yml`.

Lokal (PostgreSQL, Redis, MinIO dari `docker compose up -d`, database sudah
dimigrasi dan di-seed):

```bash
export DEMO_MODE=true NEXT_PUBLIC_DEMO_MODE=true LLM_PROVIDER=demo
export API_PORT=3801 WEB_PORT=3800 APP_URL=http://localhost:3800
export NEXT_PUBLIC_API_URL=http://localhost:3801 AI_SERVICE_URL=http://127.0.0.1:3802 AI_SERVICE_PORT=3802
pnpm dev:api & MODE=worker pnpm dev:worker & pnpm dev:ai & pnpm dev:web &
pnpm test:e2e
```

Jangan jalankan suite integrasi bersamaan: worker e2e memakai Redis dan nama
antrean yang sama, dan akan mengambil job milik test.
