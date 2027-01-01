using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Mobility.Infrastructure.Persistence;

public sealed class MobilityDbContextFactory : IDesignTimeDbContextFactory<MobilityDbContext>
{
    // Migrations can be generated without contacting a database.
    public MobilityDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__Mobility") ??
            "Host=localhost;Database=mobility;Username=mobility";
        return new(new DbContextOptionsBuilder<MobilityDbContext>()
            .UseNpgsql(connection, options => options.UseNetTopologySuite()).Options);
    }
}
