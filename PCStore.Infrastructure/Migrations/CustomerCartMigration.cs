using Microsoft.EntityFrameworkCore;
using PCStore.Infrastructure.Data;

namespace PCStore.Infrastructure.Migrations;

public static class CustomerCartMigration
{
    // Existing installations use EnsureCreated plus idempotent schema upgrades at startup.
    public const string Sql = """
        CREATE TABLE IF NOT EXISTS "CartItems" (
            "UserId" integer NOT NULL REFERENCES "Users" ("Id") ON DELETE CASCADE,
            "ProductId" integer NOT NULL REFERENCES "Products" ("Id") ON DELETE CASCADE,
            "Quantity" integer NOT NULL,
            CONSTRAINT "PK_CartItems" PRIMARY KEY ("UserId", "ProductId"),
            CONSTRAINT "CK_CartItems_Quantity" CHECK ("Quantity" > 0)
        );
        CREATE INDEX IF NOT EXISTS "IX_CartItems_ProductId" ON "CartItems" ("ProductId");
        """;

    public static Task ApplyAsync(AppDbContext context) => context.Database.ExecuteSqlRawAsync(Sql);
}
