-- Modular kitchen designer: kitchen designs, kitchen rates and kitchen quotation snapshots.
-- AlterTable
ALTER TABLE "pricing_rules" ADD COLUMN     "kitchen" JSONB;

-- AlterTable
ALTER TABLE "quotations" ADD COLUMN     "kitchenSnapshot" JSONB;

-- CreateTable
CREATE TABLE "kitchen_configurations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shape" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "kitchen_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "kitchen_configurations_projectId_key" ON "kitchen_configurations"("projectId");

-- AddForeignKey
ALTER TABLE "kitchen_configurations" ADD CONSTRAINT "kitchen_configurations_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The Kitchen designer now exists, so the Kitchen room type is active.
UPDATE "room_types" SET "isActive" = true WHERE "name" = 'Kitchen';
