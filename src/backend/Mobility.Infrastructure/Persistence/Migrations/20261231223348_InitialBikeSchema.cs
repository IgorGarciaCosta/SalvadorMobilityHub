using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NetTopologySuite.Geometries;

#nullable disable

namespace Mobility.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialBikeSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:PostgresExtension:postgis", ",,");

            migrationBuilder.CreateTable(
                name: "bike_feed_state",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    LastSuccessAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastFeedUpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastAttemptAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastAttemptSucceeded = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_bike_feed_state", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "bike_stations",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Name = table.Column<string>(type: "character varying(250)", maxLength: 250, nullable: false),
                    Address = table.Column<string>(type: "text", nullable: true),
                    Location = table.Column<Point>(type: "geometry(Point,4326)", nullable: false),
                    Capacity = table.Column<int>(type: "integer", nullable: false),
                    IsListed = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_bike_stations", x => x.Id);
                    table.CheckConstraint("ck_station_capacity", "\"Capacity\" >= 0");
                });

            migrationBuilder.CreateTable(
                name: "bike_station_snapshots",
                columns: table => new
                {
                    StationId = table.Column<string>(type: "character varying(100)", nullable: false),
                    ReportedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CollectedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Bikes = table.Column<int>(type: "integer", nullable: false),
                    Docks = table.Column<int>(type: "integer", nullable: false),
                    IsInstalled = table.Column<bool>(type: "boolean", nullable: false),
                    IsRenting = table.Column<bool>(type: "boolean", nullable: false),
                    IsReturning = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_bike_station_snapshots", x => new { x.StationId, x.ReportedAt });
                    table.CheckConstraint("ck_snapshot_counts", "\"Bikes\" >= 0 AND \"Docks\" >= 0");
                    table.ForeignKey(
                        name: "FK_bike_station_snapshots_bike_stations_StationId",
                        column: x => x.StationId,
                        principalTable: "bike_stations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "bike_station_status",
                columns: table => new
                {
                    StationId = table.Column<string>(type: "character varying(100)", nullable: false),
                    Bikes = table.Column<int>(type: "integer", nullable: false),
                    Docks = table.Column<int>(type: "integer", nullable: false),
                    IsInstalled = table.Column<bool>(type: "boolean", nullable: false),
                    IsRenting = table.Column<bool>(type: "boolean", nullable: false),
                    IsReturning = table.Column<bool>(type: "boolean", nullable: false),
                    ReportedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_bike_station_status", x => x.StationId);
                    table.CheckConstraint("ck_status_counts", "\"Bikes\" >= 0 AND \"Docks\" >= 0");
                    table.ForeignKey(
                        name: "FK_bike_station_status_bike_stations_StationId",
                        column: x => x.StationId,
                        principalTable: "bike_stations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_bike_station_snapshots_ReportedAt",
                table: "bike_station_snapshots",
                column: "ReportedAt");

            migrationBuilder.CreateIndex(
                name: "IX_bike_stations_Location",
                table: "bike_stations",
                column: "Location")
                .Annotation("Npgsql:IndexMethod", "gist");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "bike_feed_state");

            migrationBuilder.DropTable(
                name: "bike_station_snapshots");

            migrationBuilder.DropTable(
                name: "bike_station_status");

            migrationBuilder.DropTable(
                name: "bike_stations");
        }
    }
}
