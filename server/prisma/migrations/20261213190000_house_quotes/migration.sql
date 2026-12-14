-- Full-house quotations: one quote with several rooms, each with its own design and price.
-- AlterTable
ALTER TABLE "quotations" ADD COLUMN     "rooms" JSONB,
ADD COLUMN     "houseDiscountPercent" DECIMAL(5,2);
