import { Migration } from '@medusajs/framework/mikro-orm/migrations'

export class Migration20261215164902 extends Migration {
  override async up(): Promise<void> {
    this.addSql(
      `create table if not exists "product_details" ("id" text not null, "ean_barcode" text null, "ic_code" text null, "selection_category" text not null default 'UNCATEGORISED', "allergens" text[] null, "may_contain" text[] null, "nutrition" jsonb null, "ingredients" text[] null, "enrichment_source" text null, "enriched_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "product_details_pkey" primary key ("id"));`,
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_product_details_deleted_at" ON "product_details" ("deleted_at") WHERE deleted_at IS NULL;`,
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_product_details_ean_barcode" ON "product_details" ("ean_barcode") WHERE deleted_at IS NULL;`,
    )
    this.addSql(
      `CREATE INDEX IF NOT EXISTS "IDX_product_details_selection_category" ON "product_details" ("selection_category") WHERE deleted_at IS NULL;`,
    )
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "product_details" cascade;`)
  }
}
