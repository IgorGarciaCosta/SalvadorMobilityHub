using Mobility.Application.Bikes;
using Mobility.Domain.Bikes;

namespace Mobility.Infrastructure.Providers;

public sealed class GbfsClient(HttpClient http) : IBikeFeedProvider
{
    public MobilityFeedIdentity Identity => BikeFeedIdentity.Salvador;

    public async Task<BikeFeed> FetchAsync(CancellationToken cancellationToken)
    {
        var information = http.GetStringAsync("station_information", cancellationToken);
        var status = http.GetStringAsync("station_status", cancellationToken);
        await Task.WhenAll(information, status);
        return GbfsFeedParser.Parse(await information, await status);
    }
}
