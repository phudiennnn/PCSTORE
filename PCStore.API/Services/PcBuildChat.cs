using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace PCStore.API.Services;

public sealed record PcBuildChatContext(decimal? Budget, string? Purpose, string? Notes);

internal static partial class PcBuildChat
{
    private static readonly string[] Purposes = ["gaming", "graphics", "office", "streaming", "general"];

    public static PcBuildChatContext? ReadRequest(string message, PcBuildChatContext? prior)
    {
        var normalized = Normalize(message);
        var requestedBuild = BuildRequest().IsMatch(normalized);
        var bareAmount = BareAmount().IsMatch(normalized.Trim());
        var purpose = GetPurpose(normalized);
        var amount = BudgetAmount().Matches(normalized)
            .OrderByDescending(MoneyPriority)
            .FirstOrDefault(match => bareAmount || MoneyPriority(match) > 0);
        var followUp = !requestedBuild && prior is not null && (bareAmount
            || (FollowUp().IsMatch(normalized) && (amount is not null || purpose is not null || PartPreference().IsMatch(normalized)))
            || (amount is not null && !Question().IsMatch(normalized)
                && (purpose is not null || normalized.Trim() == amount.Value.Trim() || prior.Budget is null))
            || (prior.Budget is null && purpose is not null && PurposeReply().IsMatch(normalized) && !Question().IsMatch(normalized)));
        if (!requestedBuild && !followUp)
            return null;

        decimal? budget = followUp ? prior?.Budget : null;
        if (amount is not null)
        {
            budget = ParseAmount(amount, bareAmount);
        }

        var notes = followUp ? prior?.Notes : null;
        // A budget-only reply should keep any part preferences from the earlier turn.
        if (!bareAmount && (amount is null || normalized.Trim() != amount.Value.Trim()))
            notes = string.IsNullOrWhiteSpace(notes) || normalized.StartsWith("doi sang ", StringComparison.Ordinal)
                ? message : string.Concat(notes, " ", message);

        var validPriorPurpose = followUp && Purposes.Contains(prior?.Purpose, StringComparer.Ordinal) ? prior!.Purpose : null;
        return new(budget, purpose ?? validPriorPurpose ?? "general",
            notes is null ? null : notes[..Math.Min(notes.Length, 500)]);
    }

    internal static string Normalize(string text) => string.Concat(text.ToLowerInvariant().Normalize(NormalizationForm.FormD)
        .Where(character => CharUnicodeInfo.GetUnicodeCategory(character) != UnicodeCategory.NonSpacingMark))
        .Replace('đ', 'd');

    private static int MoneyPriority(Match match)
    {
        var unit = match.Groups["unit"].Value;
        var number = match.Groups["number"].Value;
        if (unit is "trieu" or "tre" or "tr" or "cu" or "nghin" or "ngan" or "k" or "vnd" or "dong")
            return 2;
        // For example, "2D" after accent normalization is not a two-dong budget.
        return GroupedAmount().IsMatch(number) || number.TrimStart('-').Length >= 7 ? 1 : 0;
    }

    private static decimal? ParseAmount(Match amount, bool bareAmount)
    {
        var value = amount.Groups["number"].Value;
        var unit = amount.Groups["unit"].Value;
        if (GroupedAmount().IsMatch(value))
            value = value.Replace(".", "").Replace(",", "").Replace(" ", "");
        else
            value = value.Replace(',', '.');

        if (!decimal.TryParse(value, NumberStyles.AllowDecimalPoint | NumberStyles.AllowLeadingSign,
                CultureInfo.InvariantCulture, out var number))
            return null;

        var multiplier = unit switch
        {
            "trieu" or "tre" or "tr" or "cu" => 1_000_000m,
            "nghin" or "ngan" or "k" => 1_000m,
            "" when bareAmount && Math.Abs(number) <= 500 => 1_000_000m,
            _ => 1m,
        };
        if (amount.Groups["fraction"].Value is { Length: > 0 } remainder
            && multiplier == 1_000_000m
            && !value.Contains('.')
            && decimal.TryParse("0." + remainder, CultureInfo.InvariantCulture, out var fraction))
            number += number < 0 ? -fraction : fraction;

        return Math.Abs(number) <= 500_000_000m ? number * multiplier : null;
    }

    private static string? GetPurpose(string text) => text switch
    {
        _ when Regex.IsMatch(text, @"\b(?:livestream|streaming|stream)\b") => "streaming",
        _ when Regex.IsMatch(text, @"\b(?:do hoa|dung phim|render|thiet ke|edit video)\b") => "graphics",
        _ when Regex.IsMatch(text, @"\b(?:gaming|game|choi game|valorant|lien minh|lol|pubg|esports)\b") => "gaming",
        _ when Regex.IsMatch(text, @"\b(?:van phong|hoc tap|office|word|excel)\b") => "office",
        _ => null,
    };

    [GeneratedRegex("""
        ^(?:(?:xin\s+chao|chao(?:\s+(?:ban|shop))?|hi|hello)[\s,!]+)?
        (?:(?:minh|toi|em|anh|chi|ban|dang|can|muon|mua|tim|mot|hay|xin|nho|vui\s+long|co\s+the)\s+)*
        (?:
            (?:cau\s+hinh|build|rap|lap)\s+(?:(?:mot|tron|con|bo|cay|case|dan)\s+)*(?:pc|may\s+tinh|may\s+ban|may)\b
            | (?:tu\s+van|goi\s+y|cho|chon|len|lap|rap|build|tao)\s+(?:(?:giup|minh|toi|mot|xin|cho)\s+)*(?:bo\s+pc|cau\s+hinh|pc|may\s+tinh)\b
            | cau\s+hinh\s+(?:choi\s+game|gaming|van\s+phong|\d)
            | (?:bo\s+pc|dan\s+pc|bo\s+may\s+tinh|pc\s+(?:gaming|choi\s+game|van\s+phong|hoc\s+tap|do\s+hoa|dung\s+phim|livestream|streaming|\d+))\b
        )
        """, RegexOptions.IgnorePatternWhitespace)]
    private static partial Regex BuildRequest();

    [GeneratedRegex(@"(?<![\w.])(?<number>-?(?:\d{1,3}(?:[., ]\d{3})+|\d{1,10}(?:[.,]\d{1,2})?))\s*(?<unit>trieu|tre|tr|nghin|ngan|vnd|dong|cu|k|d)?(?<fraction>\d{0,2})(?!\w)")]
    private static partial Regex BudgetAmount();

    [GeneratedRegex(@"^-?\d{1,10}(?:[., ]\d{1,3})*(?:\s*(?:trieu|tre|tr|nghin|ngan|vnd|dong|cu|k|d)\d{0,2})?$")]
    private static partial Regex BareAmount();

    [GeneratedRegex(@"^\d{1,3}(?:[., ]\d{3})+$")]
    private static partial Regex GroupedAmount();

    [GeneratedRegex(@"^(?:ngan sach|tam|khoang|duoi|toi da|giam (?:con|xuong)|tang (?:len|them)|doi sang|chuyen sang)\b")]
    private static partial Regex FollowUp();

    [GeneratedRegex(@"\b(?:intel|amd|ryzen|nvidia|geforce|radeon|rtx|gtx|cpu|gpu|vga|ram|ddr[3-5]|ssd|hdd|mainboard|psu|nguon|tan nhiet)\b")]
    private static partial Regex PartPreference();

    [GeneratedRegex(@"^(?:(?:minh|toi|em|can|muon|dung|de|chu yeu|chi)\s+)*(?:van phong|hoc tap|lam viec|office|choi game|gaming|game|valorant|pubg|do hoa|dung phim|render|thiet ke|edit video|livestream|streaming)\b")]
    private static partial Regex PurposeReply();

    [GeneratedRegex(@"\?|\b(?:bao nhieu|gia cua|co hang)\b")]
    private static partial Regex Question();
}
