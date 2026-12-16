using PCStore.Core.Enums;

namespace PCStore.Core.Entities;

public class User
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? Address { get; set; }
    [System.Text.Json.Serialization.JsonIgnore]
    public Guid SessionVersion { get; set; } = Guid.NewGuid();
    public bool IsActive { get; set; } = true;
    public string? PasswordResetTokenHash { get; set; }
    public DateTime? PasswordResetExpiresAt { get; set; }
    public DateTime? PasswordResetRequestedAt { get; set; }
    public UserRole Role { get; set; } = UserRole.Customer;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // Navigation properties
    public ICollection<PcBuild> PcBuilds { get; set; } = new List<PcBuild>();
    public ICollection<Order> Orders { get; set; } = new List<Order>();
}