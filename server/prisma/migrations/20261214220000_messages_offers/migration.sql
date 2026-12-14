-- Call summaries by WhatsApp or email, and offers to leads who agreed to receive them.
ALTER TABLE "leads" ADD COLUMN "consentEmail" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "consentOffers" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "offersConsentAt" TIMESTAMP(3),
ADD COLUMN "lastOfferAt" TIMESTAMP(3);

ALTER TABLE "call_logs" ADD COLUMN "kind" TEXT,
ADD COLUMN "offerId" TEXT;
CREATE INDEX "call_logs_offerId_idx" ON "call_logs"("offerId");

ALTER TABLE "calling_settings" ADD COLUMN "sendCallSummary" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "offerMinGapDays" INTEGER NOT NULL DEFAULT 7;

CREATE TABLE "offers" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" JSONB NOT NULL DEFAULT '{}',
    "channel" TEXT NOT NULL DEFAULT 'whatsapp',
    "audience" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "result" JSONB,
    "createdBy" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "offers_pkey" PRIMARY KEY ("id")
);
