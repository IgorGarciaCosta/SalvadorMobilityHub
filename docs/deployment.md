# Deployment (free portfolio tier)

| Environment | Git branch | Web | API | Database |
|---|---|---|---|---|
| Local | any | Docker/Vite | Docker/.NET | PostgreSQL/PostGIS container |
| Development | develop | Vercel | Render Free | Isolated Neon Free project |
| Production | main | Vercel | Render Free | Isolated Neon Free project |

Use a separate Neon project for each environment. Set each API's `ConnectionStrings__Mobility` in Render's secret environment variables, and set the matching PostgreSQL connection URL as the repository's `MOBILITY_DEV_DB` or `MOBILITY_PROD_DB` Actions secret. Never place credentials in Git or the browser bundle. Set exact CORS origins and Vercel's matching `VITE_API_BASE_URL`.

## Release and database lifecycle

- CI first builds and tests both applications against an ephemeral PostGIS database.
- Pushes to `develop` or protected `main` run the migration release job after tests. It runs `--migrate-only` against the environment's own database and performs an initial collection. Web/API startup and scheduled collectors never migrate the schema.
- Render uses `checksPass` and the `/health/ready` endpoint (database connectivity and pending migrations). Vercel's Git integration deploys the frontend separately; changes must keep the API compatible with the previous frontend during rollout.
- Deploy and test in development before opening or merging the production PR. Check both services' commit and health; never bypass protection on main. Schema changes must be additive/compatible for rolling deployments; roll back the application first if necessary, and preserve existing historical data. Do not run down migrations automatically.
- The dedicated database and provider access are not available to fork PR workflows. A missing secret fails the deployment gate instead of falling back into the other environment.

## Collection and data freshness

Cloud APIs have `Gbfs__BackgroundEnabled=false`; GET requests read stored observations, never trigger provider polling or write to the database. A 10-second process cache keeps repeated reads cheap. The local worker still runs continuously when explicitly enabled.

GitHub Actions schedules production collections four times an hour (at :07, :22, :37, :52) and development once an hour. Manual dispatch is available for each environment. The frontend defaults to the matching API cadence (15/60 minutes); set `VITE_COLLECTION_INTERVAL_MINUTES` explicitly if deploying with a custom API host or changing the schedule. Per-environment concurrency serializes migrations and collection, persisted timestamps enforce the GBFS TTL across runs, and the source timestamp deduplicates observations. Retention is 90 days; missing samples are real gaps. The schedule is best-effort, and workflows in inactive public repositories may be disabled after 60 days.

The dashboard marks data older than five minutes as stale, even if this happens between normal collection runs. This is deliberate: periodic sampling is not guaranteed real-time availability. Rental/return filters and dashboard metrics retain last-known reported values with explicit age and coverage, rather than showing empty results merely because the next scheduled collection has not occurred. At 15-minute intervals, a production collector running 96 times/day and waking the Neon compute for five minutes each time would use approximately 61 CU-hours/month at 0.25 CU (31-day estimate; excluding actual execution time and all API traffic). Development's hourly cadence would use approximately 15.5 CU-hours on the same assumptions. These are estimates, not provisioning guarantees. Check Neon/Render usage and adjust cadence or retention before hitting free limits; never automatically upgrade plans.

Free Render services share the workspace's monthly instance-hour allowance and have cold starts. Use a compliant licensed map style before significant public traffic. No paid services are required.
