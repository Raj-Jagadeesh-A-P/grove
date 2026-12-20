# Grove

Grove is a party hosting web application.

It lets a host set up a gathering once, then lets them mention and check RSVPs, allergies, messages and the location of the gathering.

Guests can open a personalized invitation link and RSVP, mention allergies, check the menu, chat, location and routes.

## Features

**Host:**
- Create and manage parties
- View RSVPs in a dashboard
- Set a menu with items and food preferences
- Set the party location and coordinates

**Guest:**
- Open a personalized invitation link
- RSVP with or without a reason
- Mention allergies and dietary likes/dislikes
- Check the menu
- Chat in the party
- See the gathering location and routes

## Technical details

- **Frontend:** `React`, `JavaScript`, `Tailwind CSS`, `Leaflet`, `OpenStreetMap`
- **Backend:** `Node.js`, `Express`, `jose`, `SeaweedFS/S3`, `OpenSearch`
- **Database:** `PostgreSQL`
- **Auth:** `Keycloak`
- **Orchestration:** `K3s + Knative Serving`
- **Reverse proxy:** `Caddy`
- **Local containers:** `Docker Compose`

## Installation

Copy the environment variables:

```bash
cp .env.example .env
```

Place a regional `.osm.pbf` extract in `infra/graphhopper/data/map.osm.pbf`.

## Start Up

Start the stack with Docker Compose if available, otherwise Podman:

```bash
make up
# or with GraphHopper routing enabled:
make up-routing
```

Then open <http://localhost:8080>.

If no OSM extract is present, the backend falls back to straight-line distance, estimated travel time, and an OpenStreetMap directions link.

For production deployment, see [deploy/README.md](deploy/README.md).

Local tests and build:

```bash
cd backend && npm install && npm test
cd frontend && npm install && npm run build
```

---

*Thank you.*
