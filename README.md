# Survey Planner

A full-stack GIS app for planning drone surveys around Islamabad and Rawalpindi. PostGIS stores launch sites, checkpoints, no-fly points, survey zones and flight paths; a NestJS API turns them into GeoJSON; a Next.js + Leaflet map draws them and keeps working without internet.

It exists so a field team can load the map once, plan a survey offline, and have edits sync when signal returns — while every layer stays small enough to walk through in a GIS / full-stack interview.

[![CI](https://github.com/MohtashimAli85/offline-field-map/actions/workflows/ci.yml/badge.svg)](https://github.com/MohtashimAli85/offline-field-map/actions/workflows/ci.yml)

**Live demo:** [survey-planner.netlify.app](https://survey-planner.netlify.app/) · [API](https://api-eight-wine-87.vercel.app/areas)

A short guide opens on the first visit. To try it offline, load the page once, wait a few seconds, then turn off your connection and reload.

**Local links** (after `pnpm dev`): [web app](http://localhost:3000) · [API](http://localhost:4000/areas)

## Screenshots

Desktop, online (seed layers, legend, online badge):

![Desktop online](docs/screenshots/desktop-online.png)

Desktop, offline (the same layers served from the service-worker cache):

![Desktop offline](docs/screenshots/desktop-offline.png)

Plan tab, drawing a survey zone:

![Drawing a survey zone](docs/screenshots/desktop-plan.png)

Data tab, listing every point, survey zone and flight path:

![Data tab](docs/screenshots/desktop-data.png)

Flight path warning when a no-fly point is within 300 m:

![Flight path conflict warning](docs/screenshots/desktop-conflicts.png)

Mobile (panel becomes a bottom sheet):

![Mobile](docs/screenshots/mobile.png)

## Architecture

```mermaid
flowchart LR
  B["Browser: Leaflet map + Serwist service worker"] -->|"page, JS, PMTiles archive"| W["Next.js web app :3000"]
  W -->|"REST, GeoJSON"| A["NestJS API :4000"]
  A -->|"parameterised SQL"| D[("PostgreSQL 18 + PostGIS 3.7")]
  W -->|"static file"| T[/"public/tiles/islamabad.pmtiles"/]
  B -->|"HTTP range requests"| T
  B --> C[("Cache Storage: app shell, PMTiles, API GETs")]
```

Walk-through:

1. The browser runs the Leaflet map and the Serwist service worker registered by the Next.js build.
2. Next.js on port 3000 serves the page and the static PMTiles archive from `apps/web/public/tiles/`.
3. The API on port 4000 reads and writes the `fieldmap` database with raw parameterised SQL through a single `pg.Pool`.
4. The basemap is a local vector-tile archive, so the browser asks for byte ranges of one file instead of thousands of PNGs.
5. The service worker caches the app shell, the tile archive and API `GET` responses, which is what makes offline reloads possible.

## Request flows

### 1. Map pan → bbox reload

```mermaid
sequenceDiagram
  participant U as User drags or zooms
  participant M as MapScreen.tsx
  participant API as NestJS GET /places
  participant DB as PostGIS places table
  U->>M: Leaflet fires moveend
  M->>M: debounce 300 ms, then bboxFromBounds map.getBounds
  M->>API: GET /places?bbox=minLng,minLat,maxLng,maxLat
  API->>DB: bbox overlap test with ST_MakeEnvelope, using places_geom_gist
  DB-->>API: rows with ST_AsGeoJSON geom as geometry
  API-->>M: GeoJSON FeatureCollection
  M->>M: L.circleMarker per feature, coloured by category
```

Walk-through:

1. Leaflet fires `moveend` when the view settles.
2. `MapScreen.tsx` waits 300 ms, then `bboxFromBounds` in `lib/geo.ts` formats the bounds as `minLng,minLat,maxLng,maxLat` with six decimals.
3. `lib/api.ts` calls `GET /places?bbox=...`; `parseBbox` validates the four numbers and their ranges.
4. `PlacesService.list` uses the GIST-backed `&&` operator with `ST_MakeEnvelope(..., 4326)` and returns GeoJSON.
5. The effect over `places` clears the layer group and draws one filled circle marker per feature.

### 2. Search near

```mermaid
sequenceDiagram
  participant U as Map click or Use my location
  participant M as MapScreen.tsx
  participant API as NestJS GET /places/near
  participant DB as PostGIS places table
  U->>M: set search point and radius, 500 to 10000 m
  M->>API: GET /places/near with lat, lng, radius
  API->>DB: ST_DWithin on geography with the point and radius
  DB->>DB: ST_Distance on geography, ORDER BY distance_m ASC
  DB-->>API: features with numeric distance_m rounded to 2 decimals
  API-->>M: sorted FeatureCollection
  M->>M: purple Circle plus result list showing metres
```

Walk-through:

1. A map click or `navigator.geolocation` sets `searchPoint`; the slider sets `radius`.
2. Setting the point searches straight away, and changing the radius searches again after 300 ms. Each search calls `api.near(lat, lng, radius)`, which builds `/places/near?lat=&lng=&radius=`.
3. `NearQueryDto` validates latitude, longitude and `radius` between 1 and 50000; the UI only offers 500–10000 m.
4. `PlacesService.near` filters with `ST_DWithin` on geography, computes `distance_m` with `ST_Distance`, and sorts by it.
5. The results are drawn as a radius circle, purple rings and a distance list.

### 3. Draw a survey zone

```mermaid
sequenceDiagram
  participant U as User
  participant G as Geoman
  participant M as MapScreen.tsx
  participant API as NestJS POST /areas
  participant DB as PostGIS areas table
  U->>M: click Draw survey zone
  M->>G: map.pm.enableDraw Polygon
  U->>G: draw vertices, double-click or Finish
  G-->>M: pm:create event with toGeoJSON geometry
  M->>M: show inline name form in panel
  U->>M: Save
  M->>API: POST /areas with name and GeoJSON Polygon
  API->>DB: ST_GeomFromGeoJSON, then ST_IsValid and ST_IsValidReason
  DB-->>API: valid, so INSERT with ST_SetSRID 4326
  API-->>M: Feature with area_m2, then loadAreas redraws the polygon
```

Walk-through:

1. `startDraw('Polygon')` enables Geoman's polygon tool from the panel (no floating toolbar).
2. The `pm:create` handler reads `layer.toGeoJSON().geometry` and shows an inline name form in the panel.
3. `api.createArea` posts `{ name, geometry }`; `CreateAreaDto` checks the body shape.
4. `AreasService.create` rejects anything that is not a `Polygon`, runs `ST_IsValid`, and returns a 400 with the reason when it fails.
5. A valid polygon is inserted with `ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)` and the returned `area_m2` drives the popup.

### 4. Offline visit

```mermaid
sequenceDiagram
  participant B as Browser
  participant SW as Serwist service worker
  participant W as Next.js web
  participant N as Network
  Note over B,N: First visit, online
  B->>W: load app shell
  SW->>W: install event fetches /tiles/islamabad.pmtiles into fieldmap-tiles-v1
  B->>W: request PMTiles byte ranges
  SW-->>B: CacheFirst plus RangeRequestsPlugin serves cached ranges
  Note over B,N: Later, offline
  B->>SW: reload, tile ranges, API GET requests
  SW-->>B: app shell, tiles and last cached places, areas, routes
  B->>SW: POST /places while offline
  SW->>SW: BackgroundSyncPlugin queues the request and the UI shows pending sync
  Note over B,N: Back online
  SW->>N: replay queued POSTs, then message clients OUTBOX_SYNCED
```

Walk-through:

1. On the first production visit, the worker's `install` handler stores the whole `/tiles/islamabad.pmtiles` file in `fieldmap-tiles-v1`.
2. Tile rendering uses HTTP range requests; `CacheFirst` with `RangeRequestsPlugin` answers those ranges from the same cached file.
3. `GET` requests to `/places`, `/areas` and `/routes` use `NetworkFirst` with `fieldmap-api-v1` as the fallback, so seed layers appear offline.
4. Offline writes fail the network call; they are queued by `BackgroundSyncPlugin` and also listed from the `fieldmap:outbox` `localStorage` key with a dashed "pending sync" style.
5. When the browser comes back online, the queue is replayed, the page receives `OUTBOX_SYNCED`, clears the outbox, refreshes and shows a toast.

`pnpm dev` leaves Serwist disabled; test the offline flow with `pnpm --filter @fieldmap/web build` and `pnpm --filter @fieldmap/web start`.

## Database

```mermaid
erDiagram
  places {
    serial id PK
    text name
    text category "launch_site, checkpoint or no_fly"
    text notes
    timestamptz created_at
    geometry_Point_4326 geom
  }
  areas {
    serial id PK
    text name
    geometry_Polygon_4326 geom
    timestamptz created_at
  }
  routes {
    serial id PK
    text name
    geometry_LineString_4326 geom
    timestamptz created_at
  }
```

Walk-through:

1. `db/migrations/001_init.sql` first runs `CREATE EXTENSION IF NOT EXISTS postgis;` and then creates the three tables with `IF NOT EXISTS`.
2. `places.geom` is `geometry(Point, 4326)`, `areas.geom` is `geometry(Polygon, 4326)` and `routes.geom` is `geometry(LineString, 4326)` — all in SRID 4326, with longitude stored before latitude.
3. `places.category` has a check constraint for `launch_site`, `checkpoint` and `no_fly`. `002_drone_categories.sql` renames the original `site` and `hazard` values.
4. Each geometry has a GIST index: `places_geom_gist`, `areas_geom_gist` and `routes_geom_gist`.
5. `db/seed.sql` loads 15 places, 3 areas and 2 routes around Islamabad and Rawalpindi; `db/reset.sql` drops the three tables before a rebuild.

## Folder map

| Path | What it does |
| --- | --- |
| `db/migrations/001_init.sql` | Extension, three tables with typed geometry columns, GIST indexes |
| `db/migrations/002_drone_categories.sql` | Renames the place categories and updates the check constraint |
| `db/seed.sql` | Seed launch sites, checkpoints, no-fly points, survey zones and flight paths |
| `db/reset.sql` | Drops the three tables for `pnpm db:reset` |
| `apps/api/src/main.ts` | Bootstraps NestJS and listens on `PORT` (default 4000) |
| `apps/api/src/app.ts` | `createApp()`: CORS from `CORS_ORIGIN` (default `http://localhost:3000`) and the global `ValidationPipe` |
| `apps/api/src/app.module.ts` | Imports `DbModule`, `PlacesModule`, `AreasModule`, `RoutesModule` |
| `apps/api/src/db.module.ts` | Global `DB_POOL` provider built from `DATABASE_URL`; closes the pool on shutdown |
| `apps/api/src/common/geojson.ts` | Row types plus `toFeature` and `toFeatureCollection` |
| `apps/api/src/places/` | Controller, service, DTOs and module for `/places` and `/places/near` |
| `apps/api/src/areas/` | Controller, service, DTOs and module for `/areas` and `/areas/:id/places` |
| `apps/api/src/routes/` | Controller, service, DTOs and module for `/routes` |
| `apps/api/test/*.e2e-spec.ts` | Jest + Supertest e2e tests against `fieldmap_test` |
| `apps/api/test/global-setup.ts` | Creates/resets and seeds the test database before the run |
| `apps/api/test/setup-env.ts` | Points `DATABASE_URL` at `TEST_DATABASE_URL` |
| `apps/api/jest.config.ts` | Jest config for the e2e specs |
| `apps/web/src/app/page.tsx` | Dynamically imports `MapScreen` with `ssr: false` |
| `apps/web/src/app/layout.tsx` | Metadata, Leaflet CSS and global CSS |
| `apps/web/src/app/icon.svg` | Map-pin favicon |
| `apps/web/src/app/sw.ts` | Serwist worker: precache, tile ranges, API caching, outbox |
| `apps/web/src/components/MapScreen.tsx` | Map, layer toggles, side panel, Geoman drawing, offline badge, toast |
| `apps/web/src/components/MapScreen.module.css` | Panel, legend, badge, pending styles and the mobile bottom sheet |
| `apps/web/src/lib/api.ts` | Typed `fetch` wrapper for every API endpoint |
| `apps/web/src/lib/types.ts` | `Feature`, `FeatureCollection` and property types |
| `apps/web/src/lib/geo.ts` | `bboxFromBounds` and `formatKm` |
| `apps/web/src/lib/tour.ts` | Guided tour steps, built with driver.js; opens on the first visit and from the Guide button |
| `apps/web/src/lib/outbox.ts` | `readPending`, `addPending`, `clearPending` in `fieldmap:outbox` |
| `apps/web/src/lib/*.test.ts` | Vitest unit tests for the API client and GeoJSON helpers |
| `apps/web/next.config.ts` | `withSerwistInit`, disabled outside production; new app-shell revision on every build |
| `apps/web/vitest.config.ts` | Vitest config |
| `apps/web/public/tiles/islamabad.pmtiles` | Extracted Protomaps vector basemap for the field area |
| `apps/web/public/sw.js` | Generated service worker output — do not edit by hand |
| `.github/workflows/ci.yml` | Push/PR pipeline on Node 24 with a PostGIS service |
| `package.json`, `pnpm-workspace.yaml` | Root scripts and workspace definition |

## Setup and run

```bash
brew install postgresql@18 postgis pmtiles
brew services start postgresql@18
/opt/homebrew/opt/postgresql@18/bin/createdb -h localhost -p 5433 fieldmap
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
export DATABASE_URL=postgresql://localhost:5433/fieldmap
pnpm db:migrate
pnpm db:seed
pnpm dev
```

`pnpm dev` starts both apps. Open <http://localhost:3000>; the API is on <http://localhost:4000>. `pnpm db:reset` drops, recreates and reseeds the tables. Local commands use Postgres 18 on port 5433 — never the Postgres 17 install on 5432. The scripts fall back to `/opt/homebrew/opt/postgresql@18/bin/psql` unless `PSQL` is set.

Offline tiles and production service worker:

```bash
pnpm tiles:extract
pnpm --filter @fieldmap/web build
pnpm --filter @fieldmap/web start
```

`pnpm tiles:extract` rebuilds `apps/web/public/tiles/islamabad.pmtiles` for bbox `72.85,33.50,73.25,33.80` at maxzoom 15 from the newest daily Protomaps build; set `PMTILES_URL` to pin a specific archive. The service worker is disabled in `pnpm dev`.

Checks:

```bash
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` runs the API e2e suite first (Jest + Supertest against `fieldmap_test`, which it resets), then the web unit tests with Vitest.

## CI

`.github/workflows/ci.yml` runs on push and pull request. It uses Node 24, pnpm with cache, a `postgis/postgis:18-3.6` service container on port 5432, and `DATABASE_URL` / `TEST_DATABASE_URL` environment variables so CI and local development can use different ports. The steps are `pnpm install --frozen-lockfile`, `pnpm db:migrate`, `pnpm typecheck`, `pnpm test` and `pnpm build`.

## Deployment

| Part | Host | Settings |
| --- | --- | --- |
| Web app | Netlify | Package directory `apps/web`, build `pnpm --filter @fieldmap/web build`, publish `apps/web/.next`. Set `NEXT_PUBLIC_API_URL` before building, because it is compiled into the app and the service worker. |
| API | Vercel | Root directory `apps/api`, NestJS preset. Set `DATABASE_URL`, and `CORS_ORIGIN` to the web app URL without a trailing slash. |
| Database | Neon | Postgres 18 with PostGIS. Run `pnpm db:migrate` and `pnpm db:seed` once with `DATABASE_URL` set to the Neon connection string. |

Vercel picks the API entry point by looking for a file that imports NestJS, so `apps/api/src/main.ts` imports `@nestjs/core` directly.

## API

Every endpoint returns GeoJSON: list endpoints return a `FeatureCollection`, create endpoints a single `Feature`. Deletes return `{ "deleted": true, "id": ... }`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/places?bbox=&category=` | Points in the viewport, optionally filtered to `launch_site`, `checkpoint` or `no_fly` |
| GET | `/places/near?lat=&lng=&radius=` | Points within `radius` metres (max 50000), nearest first, with numeric `distance_m` |
| POST | `/places` | Create a point with `{ name, category, notes?, lng, lat }` |
| DELETE | `/places/:id` | Delete a point; 404 if the id is missing |
| GET | `/areas` | Survey zones with numeric `area_m2` in square metres |
| POST | `/areas` | Create a survey zone from a GeoJSON Polygon; 400 when `ST_IsValid` fails |
| GET | `/areas/:id/places` | Points fully inside a survey zone, via `ST_Within`; 404 for a missing area |
| DELETE | `/areas/:id` | Delete a survey zone; 404 if the id is missing |
| GET | `/routes` | Flight paths with numeric `length_m` in metres |
| POST | `/routes` | Create a flight path from a GeoJSON LineString |
| GET | `/routes/:id/conflicts` | No-fly points within 300 m of a flight path, via `ST_DWithin` on geography |
| DELETE | `/routes/:id` | Delete a flight path; 404 if the id is missing |

## UI components

The panel UI is built from small components in `apps/web/src/components/ui/` (Button, Tabs, TextField, Textarea, Select, Slider, Badge, Card, Dialog, Toast, Sheet). They are composed on top of `@ui-sdk/react` and `@ui-sdk/core` behaviours for focus, keyboard interaction, ARIA and open/close state, and styled with plain CSS modules.
