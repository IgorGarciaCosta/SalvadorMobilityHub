namespace Mobility.Infrastructure.Providers;

public sealed class GbfsOptions
{
    public string BaseUrl { get; set; } = "https://salvador.publicbikesystem.net/customer/gbfs/v3.0/";
    public int PollIntervalSeconds { get; set; } = 60;
}
