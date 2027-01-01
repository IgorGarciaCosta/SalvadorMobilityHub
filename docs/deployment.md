# Deployment (free portfolio tier)

| Environment | Git branch | Web | API | Database |
|---|---|---|---|---|
| Local | any | Docker/Vite | Docker/.NET | PostgreSQL/PostGIS container |
| Development | develop | Vercel | Render Free | Isolated Neon Free project |
| Production | main | Vercel | Render Free | Isolated Neon Free project |

Use a separate Neon project for each environment. Render and Neon use Ohio to minimise database latency. No credentials belong in Git or the browser bundle: set each API's `ConnectionStrings__Mobility` in Render's secret environment variables. The API supports a PostgreSQL URL and enforces TLS certificate verification. Set `Cors__AllowedOrigins` to the corresponding HTTPS frontend origin; configure Vercel's `VITE_API_BASE_URL` with the matching Render HTTPS origin.

Cloud APIs set `Gbfs__BackgroundEnabled=false` and `Gbfs__RefreshOnRead=true`, so an idle service and database can sleep. The read path refreshes the feed at most once per polling interval per API instance and preserves persisted observations if the feed is unavailable. Local Docker keeps the worker enabled. 

The production collector runs as a short one-shot .NET job in GitHub Actions every 30 minutes; it uses the `MOBILITY_PROD_DB` Actions secret, applies EF migrations, saves deduplicated observations and removes snapshots older than 90 days. Manual dispatch is available on main. GitHub scheduling is best-effort; workflows in inactive public repositories may be disabled after 60 days. The development API collects only when accessed. Keep secrets out of fork PR jobs and never run production ingestion from unreviewed branches.

CI runs tests against a dedicated ephemeral test database, never a cloud database. Render's blueprint sets `autoDeployTrigger: checksPass`. Vercel Git deployment uses main for production and develop for preview. Require passing CI checks before merging to main. Vercel preview domains can remain protected. 

Free Render services share the workspace's monthly instance-hour allowance and cold start on access after idle. Neon has per-project compute/storage quotas. Monitor usage; if limits are approached, reduce collection frequency, shorten retention or export old data before changing plans. Map tiles are low-volume only, with required attribution. Configure a compliant production tile service before significant traffic. No paid plans are required by this configuration.
