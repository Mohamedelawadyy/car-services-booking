-- AlterTable
ALTER TABLE "business_settings" ADD COLUMN     "ticket_reply_hours" INTEGER NOT NULL DEFAULT 24;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "once_key" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "notifications_once_key_key" ON "notifications"("once_key");

ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_reply_hours" CHECK ("ticket_reply_hours" BETWEEN 1 AND 720);
