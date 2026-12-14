-- Site updates: what happened at the client's site, with an automatic WhatsApp / email to the client.
CREATE TABLE "site_updates" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "stage" TEXT,
    "createdBy" TEXT,
    "messageId" TEXT,
    "messageStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "site_updates_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "site_updates_leadId_idx" ON "site_updates"("leadId");
