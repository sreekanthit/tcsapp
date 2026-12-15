-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "campaign" TEXT,
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "leadCode" TEXT,
ADD COLUMN     "lostFeedback" TEXT,
ADD COLUMN     "lostReason" TEXT,
ADD COLUMN     "outcome" TEXT NOT NULL DEFAULT 'open',
ADD COLUMN     "priority" TEXT NOT NULL DEFAULT 'Medium',
ADD COLUMN     "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "requirement" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sourceDetail" TEXT,
ADD COLUMN     "stage" TEXT NOT NULL DEFAULT 'lead_source';

-- CreateTable
CREATE TABLE "consultations" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "mode" TEXT NOT NULL DEFAULT 'phone',
    "participants" TEXT NOT NULL DEFAULT '',
    "consultant" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "propertyType" TEXT,
    "bedrooms" INTEGER,
    "builtUpArea" INTEGER,
    "possession" TEXT,
    "rooms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "style" TEXT NOT NULL DEFAULT '',
    "storage" TEXT NOT NULL DEFAULT '',
    "materials" TEXT NOT NULL DEFAULT '',
    "referenceUrls" JSONB NOT NULL DEFAULT '[]',
    "budgetRange" TEXT,
    "expectedStart" TEXT,
    "decisionMakers" TEXT NOT NULL DEFAULT '',
    "competitors" TEXT NOT NULL DEFAULT '',
    "objections" TEXT NOT NULL DEFAULT '',
    "outcome" TEXT NOT NULL DEFAULT '',
    "missingInfo" TEXT NOT NULL DEFAULT '',
    "nextStep" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "consultations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_visits" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "address" TEXT NOT NULL DEFAULT '',
    "engineer" TEXT,
    "customerAvailability" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'Scheduled',
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "services" JSONB NOT NULL DEFAULT '{}',
    "photos" JSONB NOT NULL DEFAULT '[]',
    "verification" TEXT NOT NULL DEFAULT 'Pending',
    "customerSignoff" TEXT,
    "engineerSignoff" TEXT,
    "revisitNeeded" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_measurements" (
    "id" TEXT NOT NULL,
    "siteVisitId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "roomType" TEXT NOT NULL DEFAULT 'bedroom',
    "name" TEXT NOT NULL,
    "width" DECIMAL(8,2),
    "height" DECIMAL(8,2),
    "depth" DECIMAL(8,2),
    "unit" TEXT NOT NULL DEFAULT 'ft',
    "ceiling" DECIMAL(8,2),
    "wallLengths" TEXT NOT NULL DEFAULT '',
    "offsets" TEXT NOT NULL DEFAULT '',
    "doors" TEXT NOT NULL DEFAULT '',
    "windows" TEXT NOT NULL DEFAULT '',
    "obstructions" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "room_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designs" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "siteVisitId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "meetingAt" TIMESTAMP(3),
    "meetingRoom" TEXT NOT NULL DEFAULT '',
    "attendees" TEXT NOT NULL DEFAULT '',
    "designer" TEXT,
    "discussionStatus" TEXT NOT NULL DEFAULT 'Pending',
    "customerPreference" TEXT NOT NULL DEFAULT '',
    "requestedChanges" TEXT NOT NULL DEFAULT '',
    "approvalStatus" TEXT NOT NULL DEFAULT 'Pending',
    "nextAction" TEXT NOT NULL DEFAULT '',
    "discussionNotes" TEXT NOT NULL DEFAULT '',
    "customerFeedback" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "designs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_rooms" (
    "id" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "roomType" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "configuration" JSONB NOT NULL DEFAULT '{}',
    "dimensions" JSONB NOT NULL DEFAULT '{}',
    "renderUrls" JSONB NOT NULL DEFAULT '[]',
    "projectId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "design_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_codes" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "designVersion" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Generated',
    "snapshot" JSONB NOT NULL,
    "generatedBy" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "design_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "code_quotations" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "designCodeId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "items" JSONB NOT NULL DEFAULT '[]',
    "labour" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "installation" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "transport" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxPercent" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "inclusions" TEXT NOT NULL DEFAULT '',
    "exclusions" TEXT NOT NULL DEFAULT '',
    "assumptions" TEXT NOT NULL DEFAULT '',
    "milestones" JSONB NOT NULL DEFAULT '[]',
    "validUntil" TIMESTAMP(3),
    "deliveryTimeline" TEXT NOT NULL DEFAULT '',
    "sharedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "code_quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "owner" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'phone',
    "status" TEXT NOT NULL DEFAULT 'Due',
    "outcome" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "objections" TEXT NOT NULL DEFAULT '',
    "competitor" TEXT NOT NULL DEFAULT '',
    "requestedChanges" TEXT NOT NULL DEFAULT '',
    "decisionTimeline" TEXT NOT NULL DEFAULT '',
    "priority" TEXT NOT NULL DEFAULT 'Medium',
    "escalationOwner" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" TEXT NOT NULL,
    "leadId" TEXT,
    "userId" TEXT,
    "userName" TEXT NOT NULL DEFAULT '',
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consultations_leadId_idx" ON "consultations"("leadId");

-- CreateIndex
CREATE INDEX "site_visits_leadId_idx" ON "site_visits"("leadId");

-- CreateIndex
CREATE INDEX "room_measurements_siteVisitId_idx" ON "room_measurements"("siteVisitId");

-- CreateIndex
CREATE INDEX "designs_leadId_idx" ON "designs"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "designs_leadId_version_key" ON "designs"("leadId", "version");

-- CreateIndex
CREATE INDEX "design_rooms_designId_idx" ON "design_rooms"("designId");

-- CreateIndex
CREATE UNIQUE INDEX "design_codes_code_key" ON "design_codes"("code");

-- CreateIndex
CREATE INDEX "design_codes_leadId_idx" ON "design_codes"("leadId");

-- CreateIndex
CREATE INDEX "code_quotations_designCodeId_idx" ON "code_quotations"("designCodeId");

-- CreateIndex
CREATE INDEX "code_quotations_leadId_idx" ON "code_quotations"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "code_quotations_number_version_key" ON "code_quotations"("number", "version");

-- CreateIndex
CREATE INDEX "follow_ups_leadId_idx" ON "follow_ups"("leadId");

-- CreateIndex
CREATE INDEX "follow_ups_dueAt_idx" ON "follow_ups"("dueAt");

-- CreateIndex
CREATE INDEX "activity_logs_leadId_idx" ON "activity_logs"("leadId");

-- CreateIndex
CREATE INDEX "activity_logs_createdAt_idx" ON "activity_logs"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "leads_leadCode_key" ON "leads"("leadCode");

-- CreateIndex
CREATE INDEX "leads_stage_idx" ON "leads"("stage");

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_visits" ADD CONSTRAINT "site_visits_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_measurements" ADD CONSTRAINT "room_measurements_siteVisitId_fkey" FOREIGN KEY ("siteVisitId") REFERENCES "site_visits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designs" ADD CONSTRAINT "designs_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designs" ADD CONSTRAINT "designs_siteVisitId_fkey" FOREIGN KEY ("siteVisitId") REFERENCES "site_visits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_rooms" ADD CONSTRAINT "design_rooms_designId_fkey" FOREIGN KEY ("designId") REFERENCES "designs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "design_codes" ADD CONSTRAINT "design_codes_designId_fkey" FOREIGN KEY ("designId") REFERENCES "designs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "code_quotations" ADD CONSTRAINT "code_quotations_designCodeId_fkey" FOREIGN KEY ("designCodeId") REFERENCES "design_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing leads: keep when they came in, give them a lead code and a journey stage.
UPDATE "leads" SET "receivedAt" = "createdAt";
UPDATE "leads" l SET "leadCode" = 'LD-' || to_char(x."createdAt", 'YYYY') || '-' || lpad(x.rn::text, 4, '0')
FROM (SELECT "id", "createdAt", row_number() OVER (PARTITION BY to_char("createdAt", 'YYYY') ORDER BY "createdAt", "id") AS rn FROM "leads") x
WHERE l."id" = x."id";
UPDATE "leads" SET "stage" = 'consultation' WHERE "status" IN ('Appointment');
UPDATE "leads" SET "outcome" = 'won', "closedAt" = "convertedAt" WHERE "status" = 'Converted';
UPDATE "leads" SET "outcome" = 'lost', "closedAt" = "updatedAt", "lostReason" = 'Not interested' WHERE "status" IN ('NotInterested', 'DoNotCall');
