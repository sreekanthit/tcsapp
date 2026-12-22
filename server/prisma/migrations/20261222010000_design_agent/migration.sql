-- CreateTable
CREATE TABLE "agent_designs" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT current_setting('app.company_id'::text),
    "clientName" TEXT NOT NULL,
    "projectName" TEXT NOT NULL,
    "roomType" TEXT NOT NULL DEFAULT '',
    "input" JSONB NOT NULL DEFAULT '{}',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_designs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_designs_companyId_idx" ON "agent_designs"("companyId");
