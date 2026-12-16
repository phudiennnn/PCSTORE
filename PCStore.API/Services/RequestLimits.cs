using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace PCStore.API.Services;

internal static class RequestLimits
{
    public static void Configure(RateLimiterOptions options)
    {
        options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(http =>
        {
            // Use matched route templates so that casing and trailing slashes share a quota.
            var route = (http.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText;
            var limit = route switch
            {
                "/api/auth/login" => 15,
                "/api/auth/register" => 30,
                "/api/auth/password-reset/request" or "/api/auth/password-reset/confirm" => 10,
                "/api/ai/consult" or "/api/ai/build-recommendation" => 10,
                "/api/orders/lookup" => 30,
                "/api/orders" when HttpMethods.IsPost(http.Request.Method) => 30,
                _ => 0,
            };
            if (limit == 0) return RateLimitPartition.GetNoLimiter("other");

            var key = $"{route}:{http.Connection.RemoteIpAddress}";
            return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
            {
                Window = TimeSpan.FromMinutes(1),
                PermitLimit = limit,
                QueueLimit = 0,
            });
        });
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.OnRejected = async (rejection, cancellationToken) =>
        {
            var response = rejection.HttpContext.Response;
            if (rejection.Lease.TryGetMetadata(MetadataName.RetryAfter, out var delay))
                response.Headers.RetryAfter = Math.Max(1, Math.Ceiling(delay.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
            await response.WriteAsJsonAsync(new { message = "Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút." }, cancellationToken);
        };
    }
}
