namespace Mobility.Infrastructure.Providers;

public sealed class TrafficTileBudget(TimeProvider clock, int dailyLimit)
{
    private readonly object gate = new();
    private DateOnly day;
    private int requests;

    // The provider's hard monthly Freemium limit is still authoritative.
    // This process-local limit provides an additional conservative guardrail.
    public bool TryAcquire()
    {
        lock (gate)
        {
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            if (day != today)
            {
                day = today;
                requests = 0;
            }

            if (requests >= dailyLimit) return false;
            requests++;
            return true;
        }
    }
}
