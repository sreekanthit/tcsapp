-- AlterTable: overhead cabinets, loft and extra boxes measured in a room
ALTER TABLE "room_measurements" ADD COLUMN "boxes" JSONB NOT NULL DEFAULT '[]';
