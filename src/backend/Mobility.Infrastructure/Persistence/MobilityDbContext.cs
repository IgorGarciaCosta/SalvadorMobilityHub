using Microsoft.EntityFrameworkCore;

namespace Mobility.Infrastructure.Persistence;

public sealed class MobilityDbContext(DbContextOptions<MobilityDbContext> options) : DbContext(options)
{
    public DbSet<BikeStation> Stations => Set<BikeStation>();
    public DbSet<BikeStationStatus> StationStatuses => Set<BikeStationStatus>();
    public DbSet<BikeStationSnapshot> Snapshots => Set<BikeStationSnapshot>();
    public DbSet<BikeFeedState> FeedStates => Set<BikeFeedState>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.HasPostgresExtension("postgis");
        model.Entity<BikeStation>(e =>
        {
            e.ToTable("bike_stations", t => t.HasCheckConstraint("ck_station_capacity", "\"Capacity\" >= 0"));
            e.HasKey(s => s.Id);
            e.Property(s => s.Id).HasMaxLength(100);
            e.Property(s => s.Name).HasMaxLength(250);
            e.Property(s => s.Location).HasColumnType("geometry(Point,4326)");
            e.HasIndex(s => s.Location).HasMethod("gist");
            e.HasOne(s => s.Status).WithOne().HasForeignKey<BikeStationStatus>(s => s.StationId);
        });
        model.Entity<BikeStationStatus>(e =>
        {
            e.ToTable("bike_station_status", t => t.HasCheckConstraint("ck_status_counts", "\"Bikes\" >= 0 AND \"Docks\" >= 0"));
            e.HasKey(s => s.StationId);
        });
        model.Entity<BikeStationSnapshot>(e =>
        {
            e.ToTable("bike_station_snapshots", t => t.HasCheckConstraint("ck_snapshot_counts", "\"Bikes\" >= 0 AND \"Docks\" >= 0"));
            e.HasKey(s => new { s.StationId, s.ReportedAt });
            e.HasIndex(s => s.ReportedAt);
            e.HasOne<BikeStation>().WithMany().HasForeignKey(s => s.StationId);
        });
        model.Entity<BikeFeedState>(e =>
        {
            e.ToTable("bike_feed_state");
            e.HasKey(s => s.Id);
            e.Property(s => s.Id).HasMaxLength(100);
        });
    }
}
