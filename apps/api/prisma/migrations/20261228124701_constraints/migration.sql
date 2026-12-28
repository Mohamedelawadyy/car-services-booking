-- Rules that the Prisma schema cannot express.

-- Single-row tables
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_single_row" CHECK ("id" = 1);
ALTER TABLE "otp_settings" ADD CONSTRAINT "otp_settings_single_row" CHECK ("id" = 1);
ALTER TABLE "otp_settings" ADD CONSTRAINT "otp_settings_fallback_differs" CHECK ("fallback" IS NULL OR ("primary" IS NOT NULL AND "fallback" <> "primary"));

-- A phone or email belongs to one customer once it is confirmed
CREATE UNIQUE INDEX "customers_verified_phone_key" ON "customers" ("phone") WHERE "phone_verified_at" IS NOT NULL;
CREATE UNIQUE INDEX "customers_verified_email_key" ON "customers" ("email") WHERE "email_verified_at" IS NOT NULL;

-- One current owner and one current engine per car, and an engine sits in one car
CREATE UNIQUE INDEX "vehicle_owners_current_key" ON "vehicle_owners" ("vehicle_id") WHERE "to" IS NULL;
CREATE UNIQUE INDEX "vehicle_engines_current_vehicle_key" ON "vehicle_engines" ("vehicle_id") WHERE "removed_at" IS NULL;
CREATE UNIQUE INDEX "vehicle_engines_current_engine_key" ON "vehicle_engines" ("engine_id") WHERE "removed_at" IS NULL;
ALTER TABLE "vehicle_engines" ADD CONSTRAINT "vehicle_engines_removal_complete" CHECK (("removed_at" IS NULL) = ("removed_odometer" IS NULL));

-- "No branch" and "no model" count as values, so they cannot repeat
DROP INDEX "staff_roles_assignment_key";
CREATE UNIQUE INDEX "staff_roles_assignment_key" ON "staff_roles" ("staff_id", "role_id", "branch_id") NULLS NOT DISTINCT;
DROP INDEX "service_prices_scope_key";
CREATE UNIQUE INDEX "service_prices_scope_key" ON "service_prices" ("service_id", "model_id", "branch_id") NULLS NOT DISTINCT;
DROP INDEX "maintenance_rules_scope_key";
CREATE UNIQUE INDEX "maintenance_rules_scope_key" ON "maintenance_rules" ("service_id", "model_id") NULLS NOT DISTINCT;
ALTER TABLE "maintenance_rules" ADD CONSTRAINT "maintenance_rules_has_interval" CHECK ("every_km" > 0 OR "every_months" > 0);

ALTER TABLE "sessions" ADD CONSTRAINT "sessions_one_person" CHECK (num_nonnulls("customer_id", "staff_id") = 1);

ALTER TABLE "branches" ADD CONSTRAINT "branches_capacity_positive" CHECK ("capacity" > 0);
ALTER TABLE "branch_hours" ADD CONSTRAINT "branch_hours_valid" CHECK ("weekday" BETWEEN 0 AND 6 AND "opens_minute" >= 0 AND "opens_minute" < "closes_minute" AND "closes_minute" <= 1440);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_ends_after_start" CHECK ("ends_at" > "starts_at");
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_stars_range" CHECK ("stars" BETWEEN 1 AND 5);

-- Stock can never go below zero or be reserved twice over
ALTER TABLE "part_stock" ADD CONSTRAINT "part_stock_quantities" CHECK ("reserved" >= 0 AND "on_hand" >= "reserved");
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "work_order_items" ADD CONSTRAINT "work_order_items_quantity_positive" CHECK ("quantity" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_branch_matches_kind" CHECK (("kind" = 'BRANCH') = ("branch_id" IS NOT NULL));

-- Issued invoices and stock movements are permanent. Only the tax system's
-- document id may be filled in later.
CREATE FUNCTION "forbid_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are permanent', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER "invoices_permanent" BEFORE DELETE OR UPDATE OF "number", "work_order_id", "customer_id", "issued_by_id", "subtotal", "discount", "vat_rate", "vat_amount", "total", "issued_at"
  ON "invoices" FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "invoice_items_permanent" BEFORE UPDATE OR DELETE ON "invoice_items" FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "stock_movements_permanent" BEFORE UPDATE OR DELETE ON "stock_movements" FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "audit_log_permanent" BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION "forbid_change"();

-- Customers see booking and complaint numbers from 1001
ALTER SEQUENCE "bookings_number_seq" RESTART WITH 1001;
ALTER SEQUENCE "tickets_number_seq" RESTART WITH 1001;
