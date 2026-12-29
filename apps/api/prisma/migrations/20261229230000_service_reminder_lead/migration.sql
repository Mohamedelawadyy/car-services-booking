-- AlterTable
ALTER TABLE "business_settings" ADD COLUMN     "remind_before_days" INTEGER NOT NULL DEFAULT 14,
ADD COLUMN     "remind_before_km" INTEGER NOT NULL DEFAULT 500;
