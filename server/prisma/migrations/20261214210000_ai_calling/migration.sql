-- AI calling: leads, call logs, appointments and calling settings
-- CreateTable
CREATE TABLE "leads" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "sourceRef" TEXT,
    "customerId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'New',
    "score" TEXT NOT NULL DEFAULT 'COLD',
    "scoreValue" INTEGER NOT NULL DEFAULT 0,
    "language" TEXT,
    "propertyType" TEXT,
    "isNewPurchase" BOOLEAN,
    "sizeSqft" INTEGER,
    "bhk" TEXT,
    "location" TEXT,
    "community" TEXT,
    "siteAvailable" BOOLEAN,
    "startTimeline" TEXT,
    "budgetRange" TEXT,
    "services" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "comparing" BOOLEAN,
    "wantsConsultation" BOOLEAN,
    "assignedTo" TEXT,
    "consentCall" BOOLEAN NOT NULL DEFAULT false,
    "consentWhatsapp" BOOLEAN NOT NULL DEFAULT false,
    "consentNote" TEXT,
    "consentAt" TIMESTAMP(3),
    "dnd" BOOLEAN NOT NULL DEFAULT false,
    "optedOut" BOOLEAN NOT NULL DEFAULT false,
    "optedOutAt" TIMESTAMP(3),
    "preferredCallTime" TEXT,
    "nextFollowUpAt" TIMESTAMP(3),
    "followUpReason" TEXT,
    "unansweredCalls" INTEGER NOT NULL DEFAULT 0,
    "totalCalls" INTEGER NOT NULL DEFAULT 0,
    "lastContactedAt" TIMESTAMP(3),
    "summary" TEXT NOT NULL DEFAULT '',
    "nextAction" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "convertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "call_logs" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "direction" TEXT NOT NULL DEFAULT 'outbound',
    "channel" TEXT NOT NULL DEFAULT 'voice',
    "mode" TEXT NOT NULL DEFAULT 'test',
    "provider" TEXT NOT NULL DEFAULT 'simulator',
    "providerCallId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "outcome" TEXT,
    "language" TEXT,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "durationSec" INTEGER,
    "recordingUrl" TEXT,
    "recordingConsent" BOOLEAN,
    "transcript" JSONB NOT NULL DEFAULT '[]',
    "summary" TEXT,
    "sentiment" TEXT,
    "nextAction" TEXT,
    "extracted" JSONB,
    "handoverReason" TEXT,
    "blockedReason" TEXT,
    "messageText" TEXT,
    "triggeredBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "call_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "location" TEXT,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "assignedTo" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdVia" TEXT NOT NULL DEFAULT 'manual',
    "confirmationSent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calling_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "testMode" BOOLEAN NOT NULL DEFAULT true,
    "autoCallNewLeads" BOOLEAN NOT NULL DEFAULT false,
    "autoFollowUps" BOOLEAN NOT NULL DEFAULT false,
    "callStartHour" INTEGER NOT NULL DEFAULT 10,
    "callEndHour" INTEGER NOT NULL DEFAULT 19,
    "callDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
    "maxUnansweredCalls" INTEGER NOT NULL DEFAULT 3,
    "retryAfterHours" INTEGER NOT NULL DEFAULT 4,
    "warmFollowUpDays" INTEGER NOT NULL DEFAULT 7,
    "coldFollowUpDays" INTEGER NOT NULL DEFAULT 30,
    "afterConsultationDays" INTEGER NOT NULL DEFAULT 2,
    "maxCallsPerLeadPerDay" INTEGER NOT NULL DEFAULT 2,
    "recordCalls" BOOLEAN NOT NULL DEFAULT true,
    "retentionDays" INTEGER NOT NULL DEFAULT 180,
    "appointmentDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
    "appointmentStartHour" INTEGER NOT NULL DEFAULT 10,
    "appointmentEndHour" INTEGER NOT NULL DEFAULT 19,
    "appointmentSlotMin" INTEGER NOT NULL DEFAULT 60,
    "appointmentsPerSlot" INTEGER NOT NULL DEFAULT 1,
    "salesTeam" JSONB NOT NULL DEFAULT '[]',
    "knowledgeBase" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calling_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leads_phone_key" ON "leads"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "leads_customerId_key" ON "leads"("customerId");

-- CreateIndex
CREATE INDEX "leads_status_idx" ON "leads"("status");

-- CreateIndex
CREATE INDEX "leads_nextFollowUpAt_idx" ON "leads"("nextFollowUpAt");

-- CreateIndex
CREATE INDEX "call_logs_leadId_idx" ON "call_logs"("leadId");

-- CreateIndex
CREATE INDEX "call_logs_providerCallId_idx" ON "call_logs"("providerCallId");

-- CreateIndex
CREATE INDEX "call_logs_createdAt_idx" ON "call_logs"("createdAt");

-- CreateIndex
CREATE INDEX "appointments_startsAt_idx" ON "appointments"("startsAt");

-- AddForeignKey
ALTER TABLE "call_logs" ADD CONSTRAINT "call_logs_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

