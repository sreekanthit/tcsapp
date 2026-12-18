-- 1.17.0: the app as a service. Every company's rows carry a companyId.
-- Everything that is already in the database belongs to The Cubik Spaces (company "tcs").

-- DropIndex
DROP INDEX "quotations_number_key";

-- DropIndex
DROP INDEX "leads_phone_key";

-- DropIndex
DROP INDEX "leads_leadCode_key";

-- DropIndex
DROP INDEX "billing_orders_number_key";

-- DropIndex
DROP INDEX "payments_invoiceNumber_key";

-- DropIndex
DROP INDEX "agreements_number_key";

-- DropIndex
DROP INDEX "purchase_orders_number_key";

-- DropIndex
DROP INDEX "design_codes_code_key";

-- DropIndex
DROP INDEX "code_quotations_number_version_key";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs',
ADD COLUMN     "platformAdmin" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "wardrobe_configurations" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "wardrobe_sections" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "kitchen_configurations" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "design_snapshots" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "pricing_rules" ADD COLUMN     "accessories" JSONB,
ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "quotations" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "floor_plans" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "call_logs" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "consent_records" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "offers" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "site_updates" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "billing_orders" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "payment_instalments" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "agreements" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "vendors" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "milestones" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "attendance" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "consultations" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "site_visits" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "room_measurements" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "designs" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "design_rooms" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "design_codes" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "code_quotations" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "quote_templates" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "quote_presets" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "follow_ups" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- AlterTable
ALTER TABLE "activity_logs" ADD COLUMN     "companyId" TEXT NOT NULL DEFAULT 'tcs';

-- CreateTable
CREATE TABLE "companies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "logo" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#252525',
    "accentColor" TEXT NOT NULL DEFAULT '#C6A77B',
    "tagline" TEXT NOT NULL DEFAULT 'Interiors',
    "status" TEXT NOT NULL DEFAULT 'trial',
    "planId" TEXT NOT NULL DEFAULT 'trial',
    "trialEndsAt" TIMESTAMP(3),
    "paidUntil" TIMESTAMP(3),
    "billingCycle" TEXT NOT NULL DEFAULT 'monthly',
    "onboarding" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saas_plans" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceMonthly" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "priceYearly" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "maxUsers" INTEGER NOT NULL DEFAULT 0,
    "maxLeads" INTEGER NOT NULL DEFAULT 0,
    "features" JSONB NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saas_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saas_invoices" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "cycle" TEXT NOT NULL DEFAULT 'monthly',
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "gst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'test_paid',
    "gateway" TEXT NOT NULL DEFAULT 'test',
    "gatewayRef" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saas_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_code_key" ON "companies"("code");

-- CreateIndex
CREATE UNIQUE INDEX "saas_invoices_number_key" ON "saas_invoices"("number");

-- CreateIndex
CREATE INDEX "saas_invoices_companyId_idx" ON "saas_invoices"("companyId");

-- CreateIndex
CREATE INDEX "users_companyId_idx" ON "users"("companyId");

-- CreateIndex
CREATE INDEX "customers_companyId_idx" ON "customers"("companyId");

-- CreateIndex
CREATE INDEX "projects_companyId_idx" ON "projects"("companyId");

-- CreateIndex
CREATE INDEX "wardrobe_configurations_companyId_idx" ON "wardrobe_configurations"("companyId");

-- CreateIndex
CREATE INDEX "wardrobe_sections_companyId_idx" ON "wardrobe_sections"("companyId");

-- CreateIndex
CREATE INDEX "kitchen_configurations_companyId_idx" ON "kitchen_configurations"("companyId");

-- CreateIndex
CREATE INDEX "design_snapshots_companyId_idx" ON "design_snapshots"("companyId");

-- CreateIndex
CREATE INDEX "pricing_rules_companyId_idx" ON "pricing_rules"("companyId");

-- CreateIndex
CREATE INDEX "quotations_companyId_idx" ON "quotations"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_companyId_number_key" ON "quotations"("companyId", "number");

-- CreateIndex
CREATE INDEX "floor_plans_companyId_idx" ON "floor_plans"("companyId");

-- CreateIndex
CREATE INDEX "leads_companyId_idx" ON "leads"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "leads_companyId_phone_key" ON "leads"("companyId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "leads_companyId_leadCode_key" ON "leads"("companyId", "leadCode");

-- CreateIndex
CREATE INDEX "call_logs_companyId_idx" ON "call_logs"("companyId");

-- CreateIndex
CREATE INDEX "consent_records_companyId_idx" ON "consent_records"("companyId");

-- CreateIndex
CREATE INDEX "appointments_companyId_idx" ON "appointments"("companyId");

-- CreateIndex
CREATE INDEX "offers_companyId_idx" ON "offers"("companyId");

-- CreateIndex
CREATE INDEX "site_updates_companyId_idx" ON "site_updates"("companyId");

-- CreateIndex
CREATE INDEX "billing_orders_companyId_idx" ON "billing_orders"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "billing_orders_companyId_number_key" ON "billing_orders"("companyId", "number");

-- CreateIndex
CREATE INDEX "payment_instalments_companyId_idx" ON "payment_instalments"("companyId");

-- CreateIndex
CREATE INDEX "payments_companyId_idx" ON "payments"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_companyId_invoiceNumber_key" ON "payments"("companyId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "agreements_companyId_idx" ON "agreements"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "agreements_companyId_number_key" ON "agreements"("companyId", "number");

-- CreateIndex
CREATE INDEX "vendors_companyId_idx" ON "vendors"("companyId");

-- CreateIndex
CREATE INDEX "purchase_orders_companyId_idx" ON "purchase_orders"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_companyId_number_key" ON "purchase_orders"("companyId", "number");

-- CreateIndex
CREATE INDEX "expenses_companyId_idx" ON "expenses"("companyId");

-- CreateIndex
CREATE INDEX "milestones_companyId_idx" ON "milestones"("companyId");

-- CreateIndex
CREATE INDEX "chat_messages_companyId_idx" ON "chat_messages"("companyId");

-- CreateIndex
CREATE INDEX "attendance_companyId_idx" ON "attendance"("companyId");

-- CreateIndex
CREATE INDEX "consultations_companyId_idx" ON "consultations"("companyId");

-- CreateIndex
CREATE INDEX "site_visits_companyId_idx" ON "site_visits"("companyId");

-- CreateIndex
CREATE INDEX "room_measurements_companyId_idx" ON "room_measurements"("companyId");

-- CreateIndex
CREATE INDEX "designs_companyId_idx" ON "designs"("companyId");

-- CreateIndex
CREATE INDEX "design_rooms_companyId_idx" ON "design_rooms"("companyId");

-- CreateIndex
CREATE INDEX "design_codes_companyId_idx" ON "design_codes"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "design_codes_companyId_code_key" ON "design_codes"("companyId", "code");

-- CreateIndex
CREATE INDEX "code_quotations_companyId_idx" ON "code_quotations"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "code_quotations_companyId_number_version_key" ON "code_quotations"("companyId", "number", "version");

-- CreateIndex
CREATE INDEX "quote_templates_companyId_idx" ON "quote_templates"("companyId");

-- CreateIndex
CREATE INDEX "quote_presets_companyId_idx" ON "quote_presets"("companyId");

-- CreateIndex
CREATE INDEX "follow_ups_companyId_idx" ON "follow_ups"("companyId");

-- CreateIndex
CREATE INDEX "activity_logs_companyId_idx" ON "activity_logs"("companyId");


-- The Cubik Spaces is the first company and owns the app.
INSERT INTO "companies" ("id","name","code","email","phone","city","primaryColor","accentColor","tagline","status","planId","onboarding","updatedAt")
VALUES ('tcs','The Cubik Spaces','TCS','hello@cubikspaces.in','+91-8074553374','Hyderabad','#252525','#C6A77B','Interiors & Architecture','active','enterprise','{"done": true}',CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Starting plans (prices and limits can be changed in Super admin).
INSERT INTO "saas_plans" ("id","name","priceMonthly","priceYearly","maxUsers","maxLeads","features","sortOrder","updatedAt") VALUES
('trial','Free trial',0,0,5,100,'["All features for 14 days","Up to 5 team members","Up to 100 leads"]',0,CURRENT_TIMESTAMP),
('starter','Starter',1999,19990,3,300,'["Leads, consultations and site visits","Design studio and design codes","Quotations with your logo","Up to 3 team members"]',1,CURRENT_TIMESTAMP),
('professional','Professional',4999,49990,10,0,'["Everything in Starter","Kitchen and wardrobe 3D designers","Billing, payments and site projects","Up to 10 team members"]',2,CURRENT_TIMESTAMP),
('enterprise','Enterprise',9999,99990,0,0,'["Everything in Professional","Unlimited team members","Priority support","Help to set up your prices and templates"]',3,CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Today's administrators run the app for everyone.
UPDATE "users" SET "platformAdmin" = true WHERE "role" = 'admin';

-- From now on a new row must get its company from the server. If a row ever arrives
-- without one, the database refuses it instead of filing it under the wrong company.
ALTER TABLE "users" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "customers" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "projects" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "wardrobe_configurations" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "wardrobe_sections" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "kitchen_configurations" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "design_snapshots" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "pricing_rules" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "quotations" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "floor_plans" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "leads" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "call_logs" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "consent_records" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "appointments" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "offers" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "site_updates" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "billing_orders" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "payment_instalments" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "payments" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "agreements" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "vendors" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "purchase_orders" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "expenses" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "milestones" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "chat_messages" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "attendance" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "consultations" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "site_visits" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "room_measurements" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "designs" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "design_rooms" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "design_codes" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "code_quotations" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "quote_templates" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "quote_presets" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "follow_ups" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
ALTER TABLE "activity_logs" ALTER COLUMN "companyId" SET DEFAULT current_setting('app.company_id'::text);
