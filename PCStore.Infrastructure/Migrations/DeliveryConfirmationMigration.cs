namespace PCStore.Infrastructure.Migrations;

public static class DeliveryConfirmationMigration
{
    public const string Sql = """
        ALTER TABLE "OrderStatusHistories"
            ADD COLUMN IF NOT EXISTS "DeliveryConfirmationSource" varchar(30);
        INSERT INTO "RolePermissions" ("Role", "Module", "Action", "IsAllowed", "UpdatedAt")
            VALUES ('Staff', 'delivery', 'update', true, NOW()),
                   ('Manager', 'cod', 'update', true, NOW())
            ON CONFLICT ("Role", "Module", "Action") DO NOTHING;
        """;
}
