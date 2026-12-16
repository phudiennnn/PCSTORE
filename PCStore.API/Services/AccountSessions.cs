using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using PCStore.Core.Entities;
using PCStore.Infrastructure.Data;
using System.Security.Cryptography;
using System.Text.Json;

namespace PCStore.API.Services;

internal static class AccountSessions
{
    private const string Purpose = "PCSTORE.API.AccessToken.v2";
    private sealed record Ticket(int UserId, Guid Version, Guid Id, DateTimeOffset ExpiresAt);

    public const string Schema = """
        ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "SessionVersion" uuid NOT NULL DEFAULT gen_random_uuid();
        CREATE TABLE IF NOT EXISTS "RevokedSessions" ("Id" uuid PRIMARY KEY, "ExpiresAt" timestamptz NOT NULL);
        CREATE INDEX IF NOT EXISTS "IX_RevokedSessions_ExpiresAt" ON "RevokedSessions" ("ExpiresAt");
        """;

    public static (string Token, DateTimeOffset ExpiresAt) Issue(User user, IDataProtectionProvider provider)
    {
        var ticket = new Ticket(user.Id, user.SessionVersion, Guid.NewGuid(), DateTimeOffset.UtcNow.AddHours(4));
        return (provider.CreateProtector(Purpose).Protect(JsonSerializer.Serialize(ticket)), ticket.ExpiresAt);
    }

    private static Ticket? Read(HttpContext http, IDataProtectionProvider provider)
    {
        var header = http.Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return null;
        var token = header[7..].Trim();
        if (token.Length is 0 or > 2048) return null;
        try
        {
            var ticket = JsonSerializer.Deserialize<Ticket>(provider.CreateProtector(Purpose).Unprotect(token));
            return ticket?.ExpiresAt > DateTimeOffset.UtcNow ? ticket : null;
        }
        catch (Exception e) when (e is CryptographicException or JsonException or FormatException)
        {
            return null;
        }
    }

    public static async Task<User?> AuthenticateAsync(AppDbContext db, HttpContext http,
        IDataProtectionProvider provider, CancellationToken cancellationToken)
    {
        var ticket = Read(http, provider);
        if (ticket is null) return null;
        return await db.Users.FromSql($"""
            SELECT * FROM "Users" WHERE "Id" = {ticket.UserId} AND "IsActive"
                AND "SessionVersion" = {ticket.Version}
                AND NOT EXISTS (SELECT 1 FROM "RevokedSessions" WHERE "Id" = {ticket.Id})
            """).AsNoTracking().SingleOrDefaultAsync(cancellationToken);
    }

    public static async Task<IResult> LogoutAsync(AppDbContext db, HttpContext http,
        IDataProtectionProvider provider, CancellationToken cancellationToken)
    {
        // Revoke only this device. Password and role changes rotate the account-wide version.
        if (Read(http, provider) is { } ticket)
            await db.Database.ExecuteSqlAsync($"""
                INSERT INTO "RevokedSessions" ("Id", "ExpiresAt") VALUES ({ticket.Id}, {ticket.ExpiresAt})
                    ON CONFLICT DO NOTHING;
                DELETE FROM "RevokedSessions" WHERE "ExpiresAt" < NOW() - INTERVAL '1 day';
                """, cancellationToken);
        return Results.Ok(new { message = "Đăng xuất thành công!" });
    }
}
