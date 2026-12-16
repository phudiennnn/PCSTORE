using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.DataProtection;

namespace PCStore.API.Services;

public sealed class GeminiClient(
    HttpClient httpClient,
    IConfiguration configuration,
    IDataProtectionProvider dataProtection,
    ILogger<GeminiClient> logger)
{
    private const string DefaultModel = "gemini-3.5-flash-lite";
    private static readonly JsonSerializerOptions RequestJsonOptions = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public static string ResolveModel(string? model) => model?.Trim() switch
    {
        null or "" or "gemini-2.0-flash" or "gemini-2.0-flash-001" => DefaultModel,
        var current => current,
    };

    public string? ResolveApiKey(string? protectedApiKey)
    {
        if (!string.IsNullOrWhiteSpace(protectedApiKey))
        {
            try
            {
                var savedKey = dataProtection.CreateProtector("PCSTORE.API.SystemConfiguration.v1")
                    .Unprotect(protectedApiKey);
                if (!string.IsNullOrWhiteSpace(savedKey))
                    return savedKey.Trim();
            }
            catch (CryptographicException)
            {
                logger.LogWarning("The saved Gemini key could not be decrypted.");
            }
        }

        return configuration["Gemini:ApiKey"]?.Trim();
    }

    public async Task<(HttpStatusCode StatusCode, string? Text)> GenerateAsync(
        string apiKey, string model, double temperature, int maxTokens, string prompt,
        CancellationToken cancellationToken, string? systemInstruction = null)
    {
        var url = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Headers.Add("x-goog-api-key", apiKey);
        request.Content = JsonContent.Create(new
        {
            systemInstruction = systemInstruction is null ? null : new { parts = new[] { new { text = systemInstruction } } },
            contents = new[] { new { role = "user", parts = new[] { new { text = prompt } } } },
            generationConfig = new { temperature, maxOutputTokens = maxTokens },
        }, options: RequestJsonOptions);

        using var response = await httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
            return (response.StatusCode, null);

        using var document = await JsonDocument.ParseAsync(
            await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
        if (document.RootElement.ValueKind != JsonValueKind.Object
            || !document.RootElement.TryGetProperty("candidates", out var candidates)
            || candidates.ValueKind != JsonValueKind.Array
            || candidates.GetArrayLength() == 0
            || candidates[0].ValueKind != JsonValueKind.Object
            || !candidates[0].TryGetProperty("content", out var content)
            || content.ValueKind != JsonValueKind.Object
            || !content.TryGetProperty("parts", out var parts)
            || parts.ValueKind != JsonValueKind.Array)
            return (response.StatusCode, null);

        var text = string.Concat(parts.EnumerateArray()
            .Where(part => part.ValueKind == JsonValueKind.Object
                && (!part.TryGetProperty("thought", out var thought) || thought.ValueKind != JsonValueKind.True))
            .Select(part => part.TryGetProperty("text", out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString()
                : null));
        return (response.StatusCode, string.IsNullOrWhiteSpace(text) ? null : text.Trim());
    }
}
