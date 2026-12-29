-- CreateEnum
CREATE TYPE "CallOutcome" AS ENUM ('WILL_BOOK', 'NO_ANSWER', 'NOT_INTERESTED', 'WRONG_NUMBER', 'OTHER');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'RUNNING', 'ENDED');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "offer_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "offer_id" UUID;

-- AlterTable
ALTER TABLE "business_settings" ADD COLUMN     "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "follow_up_days" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "marketing_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "insurance_ends_on" DATE,
ADD COLUMN     "licence_ends_on" DATE;

-- AlterTable
ALTER TABLE "work_order_attachments" ADD COLUMN     "arrival" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "item_id" UUID;

-- AlterTable
ALTER TABLE "work_order_items" ADD COLUMN     "recall_id" UUID;

-- CreateTable
CREATE TABLE "inspections" (
    "work_order_id" UUID NOT NULL,
    "fuel" INTEGER NOT NULL,
    "damages" JSONB NOT NULL DEFAULT '[]',
    "belongings" TEXT NOT NULL DEFAULT '',
    "recorded_by_id" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMPTZ(3),
    "confirmed_here" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "inspections_pkey" PRIMARY KEY ("work_order_id")
);

-- CreateTable
CREATE TABLE "customer_calls" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "outcome" "CallOutcome" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "audience" JSONB NOT NULL,
    "title_ar" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "service_id" UUID,
    "offer_percent" INTEGER,
    "offer_days" INTEGER NOT NULL DEFAULT 14,
    "repeats" BOOLEAN NOT NULL DEFAULT false,
    "repeat_days" INTEGER NOT NULL DEFAULT 180,
    "quiet_days" INTEGER NOT NULL DEFAULT 7,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_recipients" (
    "id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "notification_id" UUID,
    "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "offer_ends_at" TIMESTAMPTZ(3),

    CONSTRAINT "campaign_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recalls" (
    "id" UUID NOT NULL,
    "title_ar" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "year_from" INTEGER,
    "year_to" INTEGER,
    "chassis_numbers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "service_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recalls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recall_models" (
    "recall_id" UUID NOT NULL,
    "model_id" UUID NOT NULL,

    CONSTRAINT "recall_models_pkey" PRIMARY KEY ("recall_id","model_id")
);

-- CreateIndex
CREATE INDEX "customer_calls_customer_id_created_at_idx" ON "customer_calls"("customer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_recipients_notification_id_key" ON "campaign_recipients"("notification_id");

-- CreateIndex
CREATE INDEX "campaign_recipients_campaign_id_customer_id_idx" ON "campaign_recipients"("campaign_id", "customer_id");

-- CreateIndex
CREATE INDEX "campaign_recipients_customer_id_sent_at_idx" ON "campaign_recipients"("customer_id", "sent_at");

-- CreateIndex
CREATE INDEX "work_order_attachments_item_id_idx" ON "work_order_attachments"("item_id");

-- CreateIndex
CREATE INDEX "work_order_items_recall_id_idx" ON "work_order_items"("recall_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "campaign_recipients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_items" ADD CONSTRAINT "work_order_items_recall_id_fkey" FOREIGN KEY ("recall_id") REFERENCES "recalls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_attachments" ADD CONSTRAINT "work_order_attachments_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "work_order_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_calls" ADD CONSTRAINT "customer_calls_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_calls" ADD CONSTRAINT "customer_calls_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recalls" ADD CONSTRAINT "recalls_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recall_models" ADD CONSTRAINT "recall_models_recall_id_fkey" FOREIGN KEY ("recall_id") REFERENCES "recalls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recall_models" ADD CONSTRAINT "recall_models_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "car_models"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- An offer is used once. A cancelled booking gives it back.
CREATE UNIQUE INDEX "bookings_offer_key" ON "bookings" ("offer_id") WHERE "status" NOT IN ('CANCELLED', 'NO_SHOW');
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_offer_discount" CHECK ("offer_discount" >= 0 AND ("offer_id" IS NOT NULL OR "offer_discount" = 0));

ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_follow_up" CHECK ("follow_up_days" BETWEEN 1 AND 365);
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_fuel" CHECK ("fuel" BETWEEN 0 AND 8);
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_offer" CHECK ("offer_percent" BETWEEN 1 AND 100 AND "offer_days" BETWEEN 1 AND 365);
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_pauses" CHECK ("repeat_days" BETWEEN 1 AND 3650 AND "quiet_days" BETWEEN 0 AND 365);
