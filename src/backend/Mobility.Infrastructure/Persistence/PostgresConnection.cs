using Npgsql;

namespace Mobility.Infrastructure.Persistence;

public static class PostgresConnection
{
    /// <summary>Converts a provider URL without logging credentials. Cloud connections require TLS.</summary>
    public static string FromUrl(string connection)
    {
        var uri = new Uri(connection);
        var credentials = uri.UserInfo.Split(':', 2);
        if (credentials.Length != 2 || string.IsNullOrWhiteSpace(uri.Host) || uri.AbsolutePath.Length < 2)
            throw new InvalidOperationException("Invalid PostgreSQL connection URL.");
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            Username = Uri.UnescapeDataString(credentials[0]),
            Password = Uri.UnescapeDataString(credentials[1]),
            SslMode = SslMode.VerifyFull,
            Timeout = 30
        };
        return builder.ConnectionString;
    }
}
