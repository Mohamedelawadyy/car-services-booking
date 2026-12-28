-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refund" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "work_order_items" ADD COLUMN     "issued" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reserved" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "unit_cost" DECIMAL(12,2);


-- A part is waiting, issued, or neither, and only parts come from a warehouse
ALTER TABLE "work_order_items" ADD CONSTRAINT "work_order_items_stock" CHECK (
  "reserved" >= 0 AND "issued" >= 0 AND "reserved" + "issued" <= "quantity"
  AND ("kind" = 'PART' OR ("reserved" = 0 AND "issued" = 0))
);
ALTER TABLE "work_order_items" ADD CONSTRAINT "work_order_items_price" CHECK ("unit_price" >= 0);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_amounts" CHECK (
  "discount" >= 0 AND "total" >= 0 AND "total" = "subtotal" - "discount"
);

-- Mistakes in money are corrected by a refund or a credit note
CREATE TRIGGER "payments_permanent" BEFORE UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "credit_notes_permanent" BEFORE UPDATE OR DELETE ON "credit_notes" FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
