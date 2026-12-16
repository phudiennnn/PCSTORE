// dotnet run --project tests/OrderWorkflowTests.csproj
using PCStore.API.Services;
using PCStore.Core.Enums;

var passed = 0;
void Check(bool condition, string label)
{
    if (!condition) throw new InvalidOperationException(label);
    passed++;
}

foreach (var number in new[] { "0900000000", "+84 90 000 0000", "+1 (202) 555-0199", " 0236.123.4567 " })
    Check(OrderWorkflow.IsValidReceiverPhone(number), "Valid phone: " + number);
foreach (var number in new string?[] { null, "", " ", "abc", "123", "0900invalid1234", new string('1', 201) })
    Check(!OrderWorkflow.IsValidReceiverPhone(number), "Invalid phone: " + number);

foreach (var status in Enum.GetValues<OrderStatus>())
{
    Check(OrderWorkflow.ReviewStatus("Cancel", status, false) == status, $"Reject cancel at {status}");
    Check(OrderWorkflow.ReviewStatus("Refund", status, false) == status, $"Reject refund at {status}");
    var canCancel = status is OrderStatus.Pending or OrderStatus.Confirmed;
    Check(OrderWorkflow.ReviewStatus("Cancel", status, true) == (canCancel ? OrderStatus.Cancelled : (OrderStatus?)null), $"Approve cancel at {status}");
    var canRefund = status == OrderStatus.Completed;
    Check(OrderWorkflow.ReviewStatus("Refund", status, true) == (canRefund ? OrderStatus.Refunded : (OrderStatus?)null), $"Approve refund at {status}");
}

Check(!OrderWorkflow.ShouldRestoreStock(OrderStatus.Cancelled, false), "No stock for unreserved pending cancellation");
Check(OrderWorkflow.ShouldRestoreStock(OrderStatus.Cancelled, true), "Release reserved stock even for legacy pending orders");
Check(OrderWorkflow.ShouldRestoreStock(OrderStatus.DeliveryFailed, true), "Failed delivery returns reserved stock");
Check(!OrderWorkflow.ShouldRestoreStock(OrderStatus.DeliveryFailed, false), "Cannot double-restock unreserved delivery");
Check(!OrderWorkflow.ShouldRestoreStock(OrderStatus.Shipping, true), "Shipping retains stock");
Check(OrderWorkflow.ShouldRestoreStock(OrderStatus.Refunded, true), "Refund returns sold inventory");

foreach (var status in new[] { OrderStatus.Cancelled, OrderStatus.Refunded })
{
    var reason = new string('X', 500);
    Check(OrderWorkflow.ApprovalNote(status, null, reason) == reason, $"500-char reason at {status}");
    Check(OrderWorkflow.ApprovalNote(status, "  OK ", reason) == "OK", $"Manager note at {status}");
    Check(OrderWorkflow.ApprovalNote(status, null, "Reason").EndsWith(": Reason"), $"Short reason at {status}");
}
Check(OrderWorkflow.IsValidReceiverDetails("  Khách thử ", "+84 90 000 0000", " orders@example.invalid ", "Địa chỉ thử"), "Valid receiver details");
Check(!OrderWorkflow.IsValidReceiverDetails(new string('n', 201), "0900000000", "orders@example.invalid", "A"), "Reject overlong name");
Check(!OrderWorkflow.IsValidReceiverDetails("Khách thử", "0900000000", "orders@example.invalid", new string('a', 501)), "Reject overlong address");
Check(!OrderWorkflow.IsValidReceiverDetails("Khách thử", "0900000000", "Demo <orders@example.invalid>", "A"), "Require a plain customer email");
Check(!OrderWorkflow.IsValidReceiverDetails("Khách thử", "0900000000", " ", "A"), "Reject missing email");
Check(OrderWorkflow.CanReceiveStock(10, 3, 2), "Receive ordinary inventory");
Check(OrderWorkflow.CanReceiveStock(int.MaxValue - 2, 1, 1), "Allow maximum representable physical stock");
Check(!OrderWorkflow.CanReceiveStock(int.MaxValue - 2, 2, 1), "Reject physical overflow including held units");
Check(!OrderWorkflow.CanReceiveStock(int.MaxValue, 0, 1), "Reject available overflow");
Check(!OrderWorkflow.CanReceiveStock(0, long.MaxValue, 1), "Reject extreme totals safely");
Check(!OrderWorkflow.CanReceiveStock(1, 1, 0), "Reject nonpositive inbound quantity");

Console.WriteLine($"{passed} order workflow checks passed.");
