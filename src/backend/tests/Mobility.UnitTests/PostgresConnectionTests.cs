using Mobility.Infrastructure.Persistence;
using Npgsql;
using Xunit;

namespace Mobility.UnitTests;

public class PostgresConnectionTests
{
    [Fact]
    public void ConvertsCloudUrlAndRequiresCertificateValidation()
    {
        var connection = new NpgsqlConnectionStringBuilder(
            PostgresConnection.FromUrl("postgresql://test:example%40pass@db.example.test/mobility?sslmode=require"));
        Assert.Equal("db.example.test", connection.Host);
        Assert.Equal("mobility", connection.Database);
        Assert.Equal("test", connection.Username);
        Assert.Equal("example@pass", connection.Password);
        Assert.Equal(5432, connection.Port);
        Assert.Equal(SslMode.VerifyFull, connection.SslMode);
    }
}
