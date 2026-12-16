using System.Net.Mail;
using System.Text;

namespace PCStore.API.Services;

internal static class AccountValidation
{
    public const string PasswordError = "Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.";

    public static bool ValidPassword(string? password) =>
        !string.IsNullOrWhiteSpace(password) && password.Length >= 8 && Encoding.UTF8.GetByteCount(password) <= 72;

    public static bool ValidEmail(string email)
    {
        var value = email.Trim();
        return value.Length <= 150 && MailAddress.TryCreate(value, out var parsed)
            && parsed.Address == value && parsed.Host.Contains('.');
    }

    public static string? ProfileError(string? name, string? address)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 100)
            return "Họ tên cần từ 1 đến 100 ký tự.";
        return address?.Trim().Length > 500 ? "Địa chỉ không được dài quá 500 ký tự." : null;
    }
}
