-- Quotation module: quotations without a design code, customer and project details,
-- GST inclusive or exclusive, materials, packages, follow-ups, templates and presets.
ALTER TABLE "code_quotations" ALTER COLUMN "designCodeId" DROP NOT NULL;
ALTER TABLE "code_quotations"
  ADD COLUMN "customerName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "customerPhone" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "customerEmail" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "projectName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "projectLocation" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "projectType" TEXT NOT NULL DEFAULT 'custom',
  ADD COLUMN "bhk" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "gstMode" TEXT NOT NULL DEFAULT 'exclusive',
  ADD COLUMN "materials" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "packages" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "viewedAt" TIMESTAMP(3),
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "lastFollowUpAt" TIMESTAMP(3),
  ADD COLUMN "nextFollowUpAt" TIMESTAMP(3),
  ADD COLUMN "followUpNote" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "deletedAt" TIMESTAMP(3);

-- New status names; every record is kept.
UPDATE "code_quotations" SET "status" = 'Sent' WHERE "status" = 'Shared';
UPDATE "code_quotations" SET "status" = 'Approved', "approvedAt" = "updatedAt" WHERE "status" = 'Accepted';
UPDATE "code_quotations" SET "status" = 'Draft' WHERE "status" = 'Revised';

-- Customer and project details from the lead, so lists and PDFs can show them.
UPDATE "code_quotations" q SET
  "customerName" = l."name",
  "customerPhone" = l."phone",
  "customerEmail" = COALESCE(l."email", ''),
  "projectLocation" = COALESCE(l."location", ''),
  "bhk" = COALESCE(l."bhk", '')
FROM "leads" l WHERE l."id" = q."leadId";
UPDATE "code_quotations" q SET "projectName" = d."name"
FROM "design_codes" c JOIN "designs" d ON d."id" = c."designId"
WHERE c."id" = q."designCodeId" AND d."name" !~* '^version [0-9]+$';

CREATE TABLE "quote_templates" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "projectType" TEXT NOT NULL DEFAULT 'custom',
  "bhk" TEXT NOT NULL DEFAULT '',
  "items" JSONB NOT NULL DEFAULT '[]',
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "quote_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quote_presets" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "unit" TEXT NOT NULL DEFAULT 'sqft',
  "rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "quote_presets_pkey" PRIMARY KEY ("id")
);
