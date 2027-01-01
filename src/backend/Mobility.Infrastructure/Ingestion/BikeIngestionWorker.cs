using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Mobility.Infrastructure.Providers;

namespace Mobility.Infrastructure.Ingestion;

public sealed class BikeIngestionWorker(BikeIngestionService ingestion, IOptions<GbfsOptions> options) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = options.Value.PollIntervalSeconds;
        var failures = 0;
        while (!stoppingToken.IsCancellationRequested)
        {
            var result = await ingestion.CollectAsync(false, stoppingToken);
            failures = result.Succeeded ? 0 : Math.Min(failures + 1, 6);
            var delay = Math.Max(result.TtlSeconds, Math.Min(900, interval * Math.Pow(2, failures)));
            await Task.Delay(TimeSpan.FromSeconds(delay + Random.Shared.NextDouble() * 3), stoppingToken);
        }
    }
}
