using Npgsql;

namespace PCStore.API.Services;

public sealed class DatabaseConnectionProvider
{
    private string _connectionString;

    public DatabaseConnectionProvider(IConfiguration configuration)
    {
        var url = configuration["DATABASE_URL"];
        IsManaged = !string.IsNullOrWhiteSpace(url);
        _connectionString = IsManaged
            ? ParseDatabaseUrl(url!)
            : configuration.GetConnectionString("DefaultConnection")
                ?? throw new InvalidOperationException("Set DATABASE_URL or ConnectionStrings__DefaultConnection.");
    }

    public bool IsManaged { get; }

    public string ConnectionString => Volatile.Read(ref _connectionString);

    public void SetConnectionString(string connectionString)
    {
        if (IsManaged) return;
        _ = new NpgsqlConnectionStringBuilder(connectionString);
        Volatile.Write(ref _connectionString, connectionString);
    }

    private static string ParseDatabaseUrl(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)
            || uri.Scheme is not ("postgresql" or "postgres") || string.IsNullOrWhiteSpace(uri.Host))
            throw new InvalidOperationException("DATABASE_URL must be a PostgreSQL connection URL.");

        var credentials = uri.UserInfo.Split(':', 2);
        var database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
        if (credentials.Length != 2 || string.IsNullOrWhiteSpace(database))
            throw new InvalidOperationException("DATABASE_URL must include credentials and a database name.");

        return new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = database,
            Username = Uri.UnescapeDataString(credentials[0]),
            Password = Uri.UnescapeDataString(credentials[1]),
            SslMode = SslMode.Require,
        }.ConnectionString;
    }
}
