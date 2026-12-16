using Npgsql;

namespace PCStore.API.Services;

internal static class HostedSchemaInitialization
{
    // Separate from HostedAccountBootstrap's transaction-level lock.
    private const long StartupLock = 1598509388;

    public static async Task<NpgsqlConnection> LockAsync(string connectionString)
    {
        // Use a dedicated session: closing it releases the lock even if initialization fails.
        var settings = new NpgsqlConnectionStringBuilder(connectionString) { Pooling = false };
        var connection = new NpgsqlConnection(settings.ConnectionString);
        try
        {
            await connection.OpenAsync();
            await using var command = new NpgsqlCommand("SELECT pg_advisory_lock($1)", connection)
            {
                CommandTimeout = 60,
            };
            command.Parameters.Add(new NpgsqlParameter<long> { TypedValue = StartupLock });
            await command.ExecuteNonQueryAsync();
            return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }
}
