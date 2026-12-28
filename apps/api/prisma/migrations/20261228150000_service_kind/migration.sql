-- CreateEnum
CREATE TYPE "ServiceKind" AS ENUM ('PERIODIC', 'OIL', 'BRAKES', 'AIR_CONDITIONING', 'BATTERY', 'TIRES', 'OTHER');

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "kind" "ServiceKind" NOT NULL DEFAULT 'OTHER';

