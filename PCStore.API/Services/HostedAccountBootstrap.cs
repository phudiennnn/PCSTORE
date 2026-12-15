using System.Net.Mail;
using System.Text;
using Microsoft.EntityFrameworkCore;
using PCStore.Core.Entities;
using PCStore.Core.Enums;
using PCStore.Infrastructure.Data;

namespace PCStore.API.Services;

internal static class HostedAccountBootstrap
{
    public static async Task EnsureAccountsAsync(AppDbContext context, IConfiguration configuration)
    {
        await using var transaction = await context.Database.BeginTransactionAsync();
        await context.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(1598509387)");

        await EnsureAccountAsync(UserRole.Admin, "Admin", "Quản trị PCSTORE", required: true);
        await EnsureAccountAsync(UserRole.Manager, "Manager", "Quản lý vận hành", required: false);
        await EnsureAccountAsync(UserRole.Staff, "Staff", "Nhân viên vận hành", required: false);
        await transaction.CommitAsync();

        async Task EnsureAccountAsync(UserRole role, string configName, string name, bool required)
        {
            var email = configuration[$"Bootstrap:{configName}Email"]?.Trim().ToLowerInvariant();
            var password = configuration[$"Bootstrap:{configName}Password"];
            if (string.IsNullOrEmpty(email) && string.IsNullOrEmpty(password))
            {
                if (required && !await context.Users.AnyAsync(user => user.Role == role && user.IsActive))
                    throw new InvalidOperationException("Set Bootstrap__AdminEmail and Bootstrap__AdminPassword before the first hosted deployment.");
                return;
            }

            if (email is null || email.Length > 150 || !MailAddress.TryCreate(email, out var address)
                || address.Address != email || password is null || password.Length < 14 || Encoding.UTF8.GetByteCount(password) > 72)
                throw new InvalidOperationException($"Bootstrap {configName} requires a valid email and a password with at least 14 characters and at most 72 bytes.");

            var existing = await context.Users.AsNoTracking().FirstOrDefaultAsync(user => user.Email.ToLower() == email);
            if (existing is not null)
            {
                if (required && !await context.Users.AnyAsync(user => user.Role == role && user.IsActive))
                    throw new InvalidOperationException("The bootstrap Admin email belongs to an existing account. Configure a different email.");
                return;
            }

            if (required && await context.Users.AnyAsync(user => user.Role == role && user.IsActive)) return;
            var now = DateTime.UtcNow;
            context.Users.Add(new User
            {
                FullName = name,
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
                Role = role,
                CreatedAt = now,
                UpdatedAt = now,
            });
            await context.SaveChangesAsync();
        }
    }
}
