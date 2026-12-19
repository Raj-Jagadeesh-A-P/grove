# Hosting Parties

Self-hosted, open-source party hosting web application built from [plan.md](plan.md).

## Stack

- **Frontend:** React + JavaScript + Tailwind CSS (Vite) + Leaflet / OpenStreetMap
- **Backend:** Node.js + Express (stateless, Knative Serving compatible)
- **Database:** PostgreSQL (application data, photo metadata & storage keys, initial full-text search)
- **Authentication:** Keycloak (OIDC / PKCE)
- **Photo Storage:** SeaweedFS (S3-compatible API)
- **Routing:** GraphHopper (with graceful straight-line + OSM directions fallback)
- **Reverse Proxy:** Caddy
- **Local Containers:** Compose (Docker / Podman; drop-in replacement for Finch on Linux)
- **Orchestration & Serverless:** K3s + Knative Serving (`deploy/`)
- **Optional Search:** OpenSearch (deferred for v1; behind `backend/src/search.js`)

## Quick Start (Local)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. *(Optional for real routing)* Place a regional `.osm.pbf` extract in `infra/graphhopper/data/map.osm.pbf`.
3. Start the stack (uses Docker Compose if available, otherwise Podman):
   ```bash
   make up
   # or with GraphHopper routing enabled:
   make up-routing
   ```
4. Open [http://localhost:8080](http://localhost:8080).

## Local Tests & Build

```bash
cd backend && npm install && npm test
cd frontend && npm install && npm run build
```

## Production Deployment

See [deploy/README.md](deploy/README.md) for K3s, Knative Serving, and Caddy HTTPS setup.
