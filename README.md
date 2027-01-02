# Salvador Mobility Hub

A full-stack urban mobility dashboard for Salvador, Brazil. The first release tracks Bike Salvador's station network, ingests the official GBFS feed, stores historical observations in PostgreSQL/PostGIS and displays availability on a responsive map.

## MVP
- Periodically collected public GBFS data: station coordinates, capacity, available bikes and docks, operation flags and observation times.
- Search stations by name or address, filter by rental/return availability or critical status, click markers or station rows to inspect details.
- Optional browser geolocation: center the map on your position, sort stations by straight-line distance, and use rental/return filters to find the nearest suitable station. Location is kept only in browser memory, never sent to the API or stored.
- Station history: select any station to inspect interactive bike and dock charts for 24 hours, 7 days or 30 days. Missing samples appear as gaps; observed averages, extrema, empty/full samples and coverage describe the collected evidence, not rides or demand.
- Network metrics and source health distinguish recent, periodic, delayed and failed collection. Rental/return filters show last-known qualifying observations with their timestamps and stale status, never guaranteed real-time availability.
- Optional availability heatmap for current bikes or free docks, plus observed hourly averages over the previous 24 completed hours. Stale, disabled and missing readings are not counted as available. Color indicates relative geographic concentration, not ride demand; the station list remains accessible.
- Optional live traffic-flow layer for Salvador: toggle the traffic icon to see TomTom road segments colored by speed relative to normal free-flow conditions. It refreshes every three minutes while visible; no traffic observations are stored.
- Background ingestion with cancellation, timeout, feed TTL, retry backoff, transactional updates and deduplicated historical snapshots.
- Backend, database and frontend run with Docker Compose. No paid accounts or API keys are needed to run the bicycle MVP.

## Preview

Real data captured from the local MVP on 31 December 2026 (availability changes over time).

![Desktop dashboard](docs/screenshots/desktop.png)

[Mobile layout preview](docs/screenshots/mobile.png)

## Architecture

```
Bike Salvador GBFS
     | HTTP
     v
Mobility.Infrastructure (provider + worker)
     | IBikeStore
     v
PostgreSQL / PostGIS  <-- EF Core migrations
     ^
     | read models
Mobility.Application (use cases)
     ^
     | REST + OpenAPI
Mobility.Api <----- React / TypeScript / TanStack Query / MapLibre / Recharts
```

The backend is a modular monolith. Domain types and rules are independent of infrastructure; the application layer defines use cases and ports, and infrastructure implements external integrations and persistence. The API is the composition root. The frontend organizes its components by feature and consumes a single network envelope for the latest stored station information. A separate station-history query runs only when a station is selected, is keyed by station and period, and uses the generated OpenAPI contract. Charts are loaded on demand.

## Run locally

Prerequisites: Docker Desktop or a compatible Docker Compose installation. Commands from the repository root:

```powershell
Copy-Item .env.example .env
# Edit .env to replace POSTGRES_PASSWORD with a random local password.
docker compose up -d --build
```

- Dashboard: http://localhost:8080
- REST API: http://localhost:5080/api/v1/bikes/network
- Health: http://localhost:5080/health/ready
- The first poll may take up to a minute; the dashboard reports that explicitly.
- Stop the app with `docker compose stop`. The database volume is preserved.

The services bind to loopback by default. For production, use TLS, a managed PostGIS database, a suitable tile provider, secret management and a controlled migration job; do not expose the database port publicly. The default public OSM tile service is for low-volume development only; configure a licensed MapLibre style via `VITE_MAP_STYLE_URL` before a public or high-traffic deployment.

### Development without containerizing the application

```powershell
docker compose up -d db
$pass = (Get-Content .env | Where-Object { $_ -match '^POSTGRES_PASSWORD=' }) -replace '^POSTGRES_PASSWORD=', ''
$env:ConnectionStrings__Mobility = "Host=localhost;Port=5433;Database=mobility;Username=mobility;Password=$pass"
$env:Gbfs__BackgroundEnabled = "true"
dotnet run --project src/backend/Mobility.Api -- --migrate-only
dotnet run --project src/backend/Mobility.Api
```

In a second terminal:

```powershell
cd src/frontend
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies /api to port 5080. OpenAPI is available in development at http://localhost:5080/openapi/v1.json. For API contract changes, save that document as `src/frontend/openapi.json`, run `npm run contract:generate` in the frontend and commit both. CI compares the actual backend document to the checked-in snapshot and checks the generated TypeScript contract.

### REST endpoints
- `GET /api/v1/bikes/network`: stations, summary and source freshness.
- `GET /api/v1/bikes/stations`: station list.
- `GET /api/v1/bikes/stations/{id}`: individual station.
- `GET /api/v1/bikes/summary`: aggregate metrics.
- `GET /api/v1/bikes/stations/{id}/history?from=2027-01-01T00:00:00Z&to=2027-01-02T00:00:00Z&intervalMinutes=60`: observed average/minimum/maximum bikes and docks, empty/full observation counts, sample totals and bucket coverage. Supports 15/60/1440-minute buckets, at most 90 days and 2,048 buckets. Daily buckets start at midnight in Salvador (03:00 UTC); missing buckets are omitted, and the chart inserts visual gaps. Coverage is the fraction of requested buckets containing observations, not station uptime.
- `GET /api/v1/bikes/heatmap/history?hour=2027-01-01T10:00:00Z`: one read-only network-wide hourly aggregate (completed UTC-aligned hour within retention). Coordinates, service-specific observed averages and sample counts are returned; no data is invented for missing observations.
- `GET /api/v1/traffic/tiles/{z}/{x}/{y}`: optional PNG flow tile, restricted to Salvador and zoom levels 10–16. Set the server-only `TomTom__ApiKey` environment variable (or `TOMTOM_API_KEY` for local Compose). Each environment needs its own key. The API returns 503 when not configured and 429 at its request limit; no raw upstream errors or secrets are returned.
- `GET /health/live` and `GET /health/ready`.

### Database and testing
The initial EF migration creates `bike_stations` (SRID 4326 points and a GiST index), `bike_station_status`, `bike_station_snapshots` (primary key station ID + observation timestamp), and `bike_feed_state`. The database stores UTC timestamps; the UI displays America/Bahia time. The local worker collects every minute by default when enabled. Scheduled cloud collectors run every 15 minutes in production and hourly in development, respect persisted source TTL and keep 90 days of observations. API requests are read-only, and history aggregation runs in PostgreSQL without inventing missing observations. A separate migration job runs before deployment; schema changes are never performed at API startup.

Backend fast tests:
```powershell
cd src/backend
dotnet test tests/Mobility.UnitTests
```

The integration tests require a dedicated database named `mobility_test`:
```powershell
# From repository root, create the dedicated database once:
docker compose exec -T db createdb -U mobility mobility_test
$pass = (Get-Content .env | Where-Object { $_ -match '^POSTGRES_PASSWORD=' }) -replace '^POSTGRES_PASSWORD=', ''
$env:MOBILITY_TEST_DB = "Host=localhost;Port=5433;Database=mobility_test;Username=mobility;Password=$pass"
dotnet test src/backend/SalvadorMobilityHub.sln
```

Frontend tests:
```powershell
cd src/frontend
npm ci
npm run contract:check
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

CI is configured to run backend unit and PostGIS integration tests, frontend lint/unit/build, dependency audit and Chromium E2E checks at desktop and mobile viewport sizes.

## Free cloud deployment

See [Deployment](docs/deployment.md) for isolated development and production services, secrets, scheduled collection and CI/CD.

## Data sources and limitations
- [Bike Salvador GBFS 3.0 discovery](https://salvador.publicbikesystem.net/customer/gbfs/v3.0/gbfs.json), [Mobility Database metadata and CC BY 4.0 license](https://mobilitydatabase.org/feeds/gbfs/gbfs-bike_salvador). The feed describes stations, not GPS trajectories of individual bikes.
- [TomTom Orbis Traffic Flow](https://docs.tomtom.com/traffic-api/documentation/tomtom-orbis-maps/v2/traffic-flow/raster-flow-tiles): on-demand road speed relative to free flow; data is provider-reported and not collected into our database. © TomTom and © OpenStreetMap contributors; see [product attribution](https://www.tomtom.com/legal/en_gb/product-attributions/) and [copyright notice](https://docs.tomtom.com/tomtom-orbis-maps/documentation/copyright).
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), see [tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
- Data shown may be delayed by the source, collection frequency and network conditions. No affiliation with Bike Itaú or the city is implied.
- No rider identities or private location information are collected.

## Next steps
Real-time push updates, forecasting and bike redistribution simulation; historical public transit analytics using SUNT. These are planned, not implemented in the MVP.