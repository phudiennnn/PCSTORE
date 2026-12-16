using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Channels;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using PCStore.Infrastructure.Data;

namespace PCStore.API.Services;

internal sealed class PasswordResetQueue(
    IServiceScopeFactory scopes, IConfiguration config, ILogger<PasswordResetQueue> logger) : BackgroundService
{
    private readonly Channel<string> requests = Channel.CreateBounded<string>(100);

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(config["Email:SmtpHost"])
        && int.TryParse(config["Email:SmtpPort"], out var port) && port is > 0 and <= 65535
        && MailAddress.TryCreate(config["Email:FromAddress"], out _)
        && string.IsNullOrWhiteSpace(config["Email:SmtpUsername"]) == string.IsNullOrWhiteSpace(config["Email:SmtpPassword"])
        && config.GetValue("Email:SmtpEnableSsl", true);

    public bool TryQueue(string email) => requests.Writer.TryWrite(email);

    // The lookup happens off the request path so the HTTP response does not reveal account existence.
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var email in requests.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                deadline.CancelAfter(TimeSpan.FromSeconds(20));
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var token = await IssueAsync(db, email, deadline.Token);
                if (token is null) continue;
                using var message = new MailMessage(config["Email:FromAddress"]!, email,
                    "Đặt lại mật khẩu PC STORE",
                    $"Mã đặt lại mật khẩu của bạn có hiệu lực trong 15 phút.\n\n{token}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.");
                using var smtp = new SmtpClient(config["Email:SmtpHost"], config.GetValue<int>("Email:SmtpPort"))
                {
                    EnableSsl = true
                };
                if (!string.IsNullOrWhiteSpace(config["Email:SmtpUsername"]))
                    smtp.Credentials = new NetworkCredential(config["Email:SmtpUsername"], config["Email:SmtpPassword"]);
                await smtp.SendMailAsync(message, deadline.Token);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception error)
            {
                logger.LogError("Password reset delivery failed. Type={ErrorType}", error.GetType().Name);
            }
        }
    }

    public static async Task<string?> IssueAsync(AppDbContext db, string email, CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        // Enforce the cooldown in the UPDATE itself, including across API replicas.
        var updated = await db.Users
            .Where(u => u.IsActive && u.Email.ToLower() == email
                && (u.PasswordResetRequestedAt == null || u.PasswordResetRequestedAt <= now.AddMinutes(-1)))
            .ExecuteUpdateAsync(set => set
                .SetProperty(u => u.PasswordResetTokenHash, hash)
                .SetProperty(u => u.PasswordResetRequestedAt, now)
                .SetProperty(u => u.PasswordResetExpiresAt, now.AddMinutes(15)), cancellationToken);
        return updated == 1 ? token : null;
    }
}
