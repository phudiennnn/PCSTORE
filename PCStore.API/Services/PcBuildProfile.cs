using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using PCStore.Core.Entities;
using PCStore.Core.Enums;

namespace PCStore.API.Services;

internal sealed class PcBuildProfile(string purpose, string notes, decimal budget)
{
    // Relative tiers for catalogue selection, never shown as benchmark or FPS figures.
    private static readonly Dictionary<string, double> GpuTiers = new(StringComparer.OrdinalIgnoreCase)
    {
        ["GTX 1650"] = 0.18, ["RTX 3050"] = 0.27, ["RX 6600"] = 0.40,
        ["RTX 3060"] = 0.42, ["RTX A2000"] = 0.43, ["RTX 4060"] = 0.53,
        ["RX 7600"] = 0.51, ["RX 6700 XT"] = 0.58, ["RTX 4060 TI"] = 0.65,
        ["RX 7700 XT"] = 0.70, ["RTX 4070"] = 0.75, ["RX 7800 XT"] = 0.78,
        ["RTX 4070 SUPER"] = 0.84, ["RTX 4070 TI SUPER"] = 0.94,
        ["RX 7900 XTX"] = 1.02, ["RTX 4080 SUPER"] = 1.04, ["RTX 4090"] = 1.20,
        ["T400"] = 0.08, ["T1000"] = 0.16,
    };

    private readonly string _notes = PcBuildChat.Normalize(notes);

    public decimal PreferredSpend => PrefersSavings ? 0m : budget * 0.95m;

    private bool PrefersSavings =>
        Regex.IsMatch(_notes, @"\b(?:re nhat|tiet kiem(?!\s+(?:dien|nang luong|khong gian))|it ton kem|gia thap nhat|chi can du dung)\b")
        && !Regex.IsMatch(_notes, @"\bkhong (?:can|uu tien)\s+(?:tiet kiem|re nhat)\b");

    private bool UpgradedOffice => purpose == "office" && PreferredSpend > 0m && budget >= 15_000_000m;

    private bool LightGraphics => purpose == "graphics"
        && Regex.IsMatch(_notes, @"\b(?:2d|photoshop|illustrator|lightroom)\b")
        && !Regex.IsMatch(_notes, @"\b(?:3d|render|blender|maya|premiere|4k|dung phim)\b");

    private bool WantsDiscreteGraphics => Regex.IsMatch(_notes, @"\b(?:card roi|gpu roi|vga|rtx|gtx|radeon rx)\b")
        && !Regex.IsMatch(_notes, @"\b(?:khong can|khong co|khong dung|bo)\s+(?:card roi|gpu roi|vga)\b");

    public List<string> DefaultComponents() =>
        (purpose == "office" || LightGraphics) && !WantsDiscreteGraphics
            ? ["CPU", "Mainboard", "RAM", "SSD", "PSU", "Case", "Cooler"]
            : ["CPU", "Mainboard", "RAM", "GPU", "SSD", "PSU", "Case", "Cooler"];

    public bool MatchesWorkload(Product product, ComponentType type)
    {
        if (type != ComponentType.CPU || purpose is not ("gaming" or "streaming"))
            return true;
        using var specs = ReadSpecs(product.TechnicalSpec?.AdditionalSpecsJson);
        var cores = ReadNumber(specs?.RootElement ?? default, "coreCount");
        return cores == 0 || cores >= (purpose == "streaming" ? 6 : 4);
    }

    public static bool MatchesBrand(Product product, ComponentType type, string brand)
    {
        if (string.Equals(product.Brand, brand, StringComparison.OrdinalIgnoreCase))
            return true;
        if (type != ComponentType.GPU) return false;
        var model = product.Name;
        return brand.ToUpperInvariant() switch
        {
            "NVIDIA" => Regex.IsMatch(model, @"\b(?:GeForce|RTX|GTX|Quadro)\b", RegexOptions.IgnoreCase),
            "AMD" => Regex.IsMatch(model, @"\b(?:Radeon|RX)\b", RegexOptions.IgnoreCase),
            "INTEL" => Regex.IsMatch(model, @"\bArc\b", RegexOptions.IgnoreCase),
            _ => false,
        };
    }

    public string Priority => purpose switch
    {
        "office" => "Ưu tiên CPU, RAM và SSD cho công việc văn phòng.",
        "gaming" => "Ưu tiên GPU chơi game, CPU cân đối và RAM đủ dùng.",
        "streaming" => "Ưu tiên GPU có mã hóa video, cùng CPU đủ nhân và RAM cho tác vụ chạy đồng thời.",
        "graphics" when LightGraphics => "Ưu tiên CPU, RAM và SSD cho đồ họa 2D.",
        "graphics" => "Cân đối GPU, CPU đa nhân, VRAM và RAM cho dựng phim hoặc dựng hình.",
        _ => "Cân đối hiệu năng và chi phí giữa CPU, GPU, RAM và SSD.",
    };

    public static string? FirmwareNote(Product? cpu, Product? board)
    {
        if (board?.TechnicalSpec?.Chipset is "A320" or "B450" && cpu is not null
            && Regex.IsMatch(cpu.Name, @"\bRyzen\s+[3579]\s+5\d{3}", RegexOptions.IgnoreCase))
            return "Cần xác nhận BIOS của mainboard hỗ trợ mẫu Ryzen 5000 đã chọn trước khi lắp.";
        return null;
    }

    public double Score(Product product, ComponentType type)
    {
        var specs = ReadSpecs(product.TechnicalSpec?.AdditionalSpecsJson);
        using (specs)
        {
            var details = specs?.RootElement ?? default;
            var cores = ReadNumber(details, "coreCount");
            var clock = Math.Max(ReadNumber(details, "baseClock"), ReadNumber(details, "boostClock"));
            var capacity = ReadNumber(details, "capacityGb");
            var readSpeed = ReadNumber(details, "readSpeed");
            var (cpuWeight, gpuWeight, ramWeight, ssdWeight, ramTarget) = purpose switch
            {
                "office" => (0.38d, 0d, 0.27d, 0.22d, UpgradedOffice ? 32d : 16d),
                "gaming" => (0.24d, 0.56d, 0.10d, 0.07d, 32d),
                "streaming" => (0.32d, 0.46d, 0.11d, 0.08d, 32d),
                "graphics" when LightGraphics => (0.38d, 0.06d, 0.29d, 0.16d, 32d),
                "graphics" => (0.31d, 0.43d, 0.19d, 0.10d, 64d),
                _ => (0.31d, 0.37d, 0.14d, 0.12d, 32d),
            };
            var cpuTarget = UpgradedOffice ? 10d : purpose is "office" || LightGraphics ? 6d : purpose == "gaming" ? 8d : 16d;
            var clockTarget = UpgradedOffice ? 5d : purpose == "office" ? 4.3d : 5.5d;
            var storageTarget = UpgradedOffice || purpose == "graphics" ? 2000 : purpose == "office" ? 512 : 1000;
            var readSpeedTarget = purpose == "office" && !UpgradedOffice ? 2500 : 5000;
            var cpuScore = 0.64 * Progress(cores, cpuTarget) + 0.36 * Progress(clock, clockTarget);
            if (purpose == "gaming" && product.Name.Contains("X3D", StringComparison.OrdinalIgnoreCase))
                cpuScore += 0.09;

            var quality = type switch
            {
                ComponentType.CPU => cpuWeight * cpuScore,
                ComponentType.GPU => gpuWeight * GraphicsScore(product, ReadNumber(details, "vramGb")),
                ComponentType.RAM => ramWeight * (0.91 * Progress(capacity, ramTarget)
                    + 0.09 * Progress(product.TechnicalSpec?.RamBusSpeed ?? 0, 5600)),
                ComponentType.SSD or ComponentType.HDD => ssdWeight * (
                    0.72 * Progress(capacity, storageTarget) + 0.28 * Progress(readSpeed, readSpeedTarget)),
                ComponentType.Mainboard => 0.035 * Progress(ReadNumber(details, "m2Slots"), 3)
                    + 0.025 * Progress(product.TechnicalSpec?.RamSlots ?? 0, 4),
                _ => 0d,
            };

            // Once a part meets supported power, fit or cooling requirements, spending more
            // on it must compete with measurable gains in parts relevant to the workload.
            var costScale = PrefersSavings && (purpose == "office" || LightGraphics) ? Math.Min(budget, 15_000_000m) : budget;
            var costWeight = PrefersSavings ? 0.62 : purpose == "general" ? 0.28 : 0.20;
            if (type is ComponentType.Case or ComponentType.Cooler or ComponentType.PSU)
                costWeight += 0.35;
            return quality - costWeight * (double)(product.Price / costScale);
        }
    }

    public static bool HasIntegratedGraphics(Product product)
    {
        if (product.Name.Contains("Intel", StringComparison.OrdinalIgnoreCase))
        {
            if (Regex.IsMatch(product.Name, @"\bPentium\s+Gold\s+G\d{4}\b", RegexOptions.IgnoreCase))
                return true;
            var core = Regex.Match(product.Name, @"\bCore\s+i[3579]-?\s*(\d{5})([A-Z]*)\b", RegexOptions.IgnoreCase);
            return core.Success && !core.Groups[2].Value.Contains("F", StringComparison.OrdinalIgnoreCase);
        }

        var ryzen = Regex.Match(product.Name, @"\bRyzen\s+[3579]\s+([578]\d{3})([A-Z0-9]*)\b", RegexOptions.IgnoreCase);
        if (!ryzen.Success) return false;
        var suffix = ryzen.Groups[2].Value.ToUpperInvariant();
        return ryzen.Groups[1].Value[0] == '7' ? suffix != "F" : suffix is "G" or "GE";
    }

    public static int CpuLoadWatts(Product cpu, int? specifiedTurbo)
    {
        var cataloguePower = cpu.TechnicalSpec?.TdpWattage ?? 0;
        var model = Regex.Match(cpu.Name, @"\bCore\s+i[579]-?\s*(\d{5}[A-Z]*)\b", RegexOptions.IgnoreCase);
        var publishedTurbo = model.Groups[1].Value.ToUpperInvariant() switch
        {
            "14700K" or "14700KF" or "14900K" or "14900KF" or "14900KS" or "13900K" or "13900KS" or "13700K" => 253,
            "14600K" or "14600KF" => 181,
            "13500" => 154,
            _ => 0,
        };
        return Math.Max(cataloguePower, specifiedTurbo ?? publishedTurbo);
    }

    private double GraphicsScore(Product product, double memory)
    {
        var match = Regex.Match(product.Name,
            @"\b(?:(?:RTX|GTX|RX)\s*(?:[A-Z]\d{4}|\d{4})(?:\s+TI)?(?:\s+(?:SUPER|XTX|XT))?|T(?:400|1000))\b",
            RegexOptions.IgnoreCase);
        var model = match.Success ? Regex.Replace(
            Regex.Replace(match.Value, @"^(RTX|GTX|RX)\s*", "$1 ", RegexOptions.IgnoreCase), @"\s+", " ") : string.Empty;
        var tier = GpuTiers.GetValueOrDefault(model, 0.12);
        var rtx = model.StartsWith("RTX ", StringComparison.OrdinalIgnoreCase);
        return purpose switch
        {
            "graphics" => 0.72 * tier + 0.28 * Progress(memory, LightGraphics ? 6 : 16) + (rtx && !LightGraphics ? 0.11 : 0),
            "streaming" => 0.84 * tier + 0.16 * Progress(memory, 12)
                + (model.StartsWith("RTX 40", StringComparison.OrdinalIgnoreCase) ? 0.09 : rtx ? 0.04 : 0),
            _ => 0.9 * tier + 0.1 * Progress(memory, 12),
        };
    }

    private static double Progress(double value, double target) => Math.Clamp(value / target, 0d, 1d);

    private static JsonDocument? ReadSpecs(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try { return JsonDocument.Parse(json); }
        catch (JsonException) { return null; }
    }

    private static double ReadNumber(JsonElement specs, string field)
    {
        if (specs.ValueKind != JsonValueKind.Object || !specs.TryGetProperty(field, out var value))
            return 0d;
        if (value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number))
            return number;
        if (value.ValueKind == JsonValueKind.String && double.TryParse(
                value.GetString()?.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault(),
                NumberStyles.Float, CultureInfo.InvariantCulture, out number))
            return number;
        return 0d;
    }
}
