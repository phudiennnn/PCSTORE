using System.ComponentModel.DataAnnotations;
using System.Net.Mail;
using PCStore.Core.Enums;

namespace PCStore.API.Services;

public static class OrderWorkflow
{
    public const int MaxCheckoutLines = 250;
    public const decimal MaxOrderAmount = 9_999_999_999_999_999.99m; // numeric(18, 2)

    public static bool IsValidReceiverDetails(string? name, string? phone, string? email, string? address)
    {
        var trimmedEmail = email?.Trim();
        return !string.IsNullOrWhiteSpace(name) && name.Trim().Length <= 200
            && IsValidReceiverPhone(phone)
            && trimmedEmail is { Length: <= 200 }
            && MailAddress.TryCreate(trimmedEmail, out var mailbox)
            && string.Equals(trimmedEmail, mailbox.Address, StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(address) && address.Trim().Length <= 500;
    }

    public static bool CanReceiveStock(int availableQuantity, long heldQuantity, int receivedQuantity) =>
        availableQuantity >= 0 && heldQuantity >= 0 && receivedQuantity > 0
        && heldQuantity <= int.MaxValue - (long)availableQuantity - receivedQuantity;

    private static readonly PhoneAttribute Phone = new();

    public static bool IsValidReceiverPhone(string? value)
    {
        var number = value?.Trim();
        return !string.IsNullOrEmpty(number) && number.Length <= 200
            && number.Count(char.IsAsciiDigit) is >= 7 and <= 20 && Phone.IsValid(number);
    }

    // Rejecting an obsolete request closes it without changing the order.
    public static OrderStatus? ReviewStatus(string requestType, OrderStatus status, bool approve)
    {
        if (!approve) return status;
        return (requestType, status) switch
        {
            ("Cancel", OrderStatus.Pending or OrderStatus.Confirmed) => OrderStatus.Cancelled,
            ("Refund", OrderStatus.Completed) => OrderStatus.Refunded,
            _ => null
        };
    }

    public static bool ShouldRestoreStock(OrderStatus nextStatus, bool inventoryReserved) =>
        nextStatus == OrderStatus.Refunded
        || (inventoryReserved && nextStatus is OrderStatus.Cancelled or OrderStatus.DeliveryFailed);

    public static string ApprovalNote(OrderStatus nextStatus, string? note, string reason)
    {
        if (!string.IsNullOrWhiteSpace(note)) return note.Trim();
        var description = nextStatus == OrderStatus.Cancelled
            ? $"Quản lý đã duyệt yêu cầu hủy đơn: {reason}"
            : $"Quản lý đã duyệt hoàn trả linh kiện: {reason}";
        // Both fields allow 500 characters. Preserve the entire validated reason.
        return description.Length <= 500 ? description : reason;
    }
}
