using System.Net;
using System.Net.Http.Headers;
using Microsoft.Extensions.Configuration;
using Mobility.Infrastructure.Providers;
using Xunit;

namespace Mobility.UnitTests;

public class TrafficTileTests
{
    private static readonly TrafficTile Salvador = new(12, 1610, 2195);

    [Fact]
    public void LimitsTrafficTilesToCoverageAndZoom()
    {
        Assert.True(Salvador.IsInCoverage());
        Assert.False(new TrafficTile(12, 2048, 2048).IsInCoverage());
        Assert.False(new TrafficTile(12, -1, 2195).IsInCoverage());
        Assert.False(new TrafficTile(9, 201, 274).IsInCoverage());
        Assert.False(new TrafficTile(17, 51523, 70240).IsInCoverage());
    }

    [Fact]
    public void StopsRequestsAtDailyBudget()
    {
        var budget = new TrafficTileBudget(TimeProvider.System, 2);
        Assert.True(budget.TryAcquire());
        Assert.True(budget.TryAcquire());
        Assert.False(budget.TryAcquire());
    }

    [Fact]
    public async Task SendsKeyOnlyInHeaderAndReturnsPng()
    {
        var handler = new Handler(request =>
        {
            Assert.Equal("test-key", request.Headers.GetValues("TomTom-Api-Key").Single());
            Assert.Equal("2", request.Headers.GetValues("TomTom-Api-Version").Single());
            Assert.DoesNotContain("test-key", request.RequestUri!.ToString());
            Assert.Contains("/flow/raster/tile/12/1610/2195", request.RequestUri.AbsolutePath);
            var response = new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new ByteArrayContent(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })
            };
            response.Content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            response.Headers.CacheControl = new CacheControlHeaderValue { MaxAge = TimeSpan.FromMinutes(5) };
            return response;
        });
        using var http = new HttpClient(handler) { BaseAddress = new Uri("https://api.tomtom.com/") };
        var result = await Create(http, "test-key").FetchAsync(Salvador, default);
        Assert.Equal(200, result.StatusCode);
        Assert.NotNull(result.Image);
        Assert.Equal(120, result.CacheSeconds);
    }

    [Fact]
    public async Task MissingKeyAndInvalidTileNeverCallProvider()
    {
        using var http = new HttpClient(new Handler(_ => throw new Exception("Unexpected provider call")));
        Assert.Equal(503, (await Create(http, null).FetchAsync(Salvador, default)).StatusCode);
        Assert.Equal(400, (await Create(http, "test").FetchAsync(new(12, 0, 0), default)).StatusCode);
    }

    [Theory]
    [InlineData(HttpStatusCode.TooManyRequests, 429)]
    [InlineData(HttpStatusCode.Forbidden, 502)]
    [InlineData(HttpStatusCode.OK, 502)]
    public async Task NeverReturnsUpstreamErrorBodies(HttpStatusCode code, int expected)
    {
        using var http = new HttpClient(new Handler(_ => new(code) { Content = new StringContent("provider response") }))
            { BaseAddress = new Uri("https://api.tomtom.com/") };
        var result = await Create(http, "test").FetchAsync(Salvador, default);
        Assert.Equal(expected, result.StatusCode);
        Assert.Null(result.Image);
    }

    private static TomTomTrafficClient Create(HttpClient http, string? key) =>
        new(http, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["TomTom:ApiKey"] = key }).Build(),
            new TrafficTileBudget(TimeProvider.System, 2));

    private sealed class Handler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) =>
            Task.FromResult(respond(request));
    }
}
