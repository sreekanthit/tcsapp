/**
 * All API routes, mounted at /api.
 *
 *  GET  /health                       server + database status
 *  POST /auth/login                   sign in → { token, user, company }
 *  POST /auth/signup                  a new company signs up (14 day free trial)
 *  GET/PUT /company                   the company's profile, logo and colours
 *  GET /subscription, POST /subscription/checkout   plans and plan bills (payments in test mode)
 *  /platform/companies, /platform/plans   super admin (The Cubik Spaces team)
 *  GET  /auth/me                      current user
 *  GET/POST /users                    (admin) list / create users
 *  GET/POST/PUT/DELETE /materials     material catalogue (changes: admin)
 *  POST /uploads/texture              (admin) upload a texture image
 *  GET/PUT /pricing                   pricing rules (changes: admin)
 *  GET/POST/PUT/DELETE /customers
 *  GET/POST/PUT/DELETE /projects
 *  GET/POST/PUT/DELETE /agent-designs   Design Agent plans saved per client and project
 *  GET/POST/PUT/DELETE /quotations    (approve/reject: admin)
 *  POST /quotations/:id/pdf           store the quotation PDF
 *  GET /floor-plans                   every customer's floor plan
 *  PUT/DELETE /floor-plans/:customerId  save / remove a customer's plan
 *  POST /floor-plans/analyze          read the words on a scanned plan (AI, when set up)
 *
 *  AI calling (see docs/AI-CALLING.md):
 *  GET/POST/PUT/DELETE /leads         leads (delete: admin); POST /leads/from-customer/:customerId
 *  GET /leads/:id/check               consent / DND / calling-hours checks
 *  GET /leads/:id/consents            consent history (wording, source, who recorded it)
 *  POST /leads/:id/opt-out            customer asked not to be contacted (stops everything, recorded)
 *  POST /leads/:id/call               start a test call (browser) or a live call
 *  POST /leads/:id/message            WhatsApp follow-up or appointment message
 *  POST /calls/:id/turn, /calls/:id/end   test-call turns
 *  GET /calls, /calls/:id             call and message logs
 *  GET /appointments, GET /calling/slots, POST /leads/:id/appointments, PUT /appointments/:id
 *  GET /calling/stats                 dashboard numbers
 *  GET /leads/insights                Dashboard leads insight: owners, dormant leads, stages, sources
 *  GET/PUT /calling/settings          AI calling setup (changes: admin)
 *  GET/POST /leads/:id/site-updates   site updates; saving one messages the client (WhatsApp / email)
 *  /offers, /offers/:id/preview, /offers/:id/send (send: admin)   offers to leads who agreed to them
 *
 *  GET /sales-agents/auto-send, POST /sales-agents/first-message   Lead Agent's first WhatsApp message
 *
 *  Operations (see docs/OPERATIONS.md):
 *  GET /team                          active team members (for chat mentions and attendance)
 *  GET /ops/projects, GET/PATCH /ops/projects/:id, PUT /ops/projects/:id/milestones   site projects, plan
 *  GET /ops/finance                   payments, receivables, payables, TDS, approvals
 *  POST /ops/projects/:id/expenses, PATCH/DELETE (admin) /ops/expenses/:id   site expenses
 *  GET/POST /ops/vendors, PATCH/DELETE (admin) /ops/vendors/:id
 *  GET/POST /ops/purchases, PATCH /ops/purchases/:id (approve: admin), POST /ops/purchases/:id/pay, DELETE (admin)
 *  GET /ops/chat, GET/POST /ops/chat/:id   team chat per project; GET /ops/whatsapp   WhatsApp inbox
 *  GET /ops/attendance, GET /ops/attendance/me, POST /ops/attendance/check-in|check-out|visit,
 *  PUT /ops/attendance/:userId/:day (admin)
 *
 *  Billing (see docs/BILLING.md):
 *  GET/POST /billing/orders, GET/PATCH/DELETE (admin) /billing/orders/:id   orders with a payment schedule
 *  PATCH /billing/orders/:id/consent    client agreed to payment messages on WhatsApp / email
 *  POST /billing/orders/:id/payments    record a payment → invoice (optionally sent by WhatsApp / email)
 *  POST /billing/payments/:id/send, DELETE /billing/payments/:id (admin, latest only)
 *  GET /billing/reminders, POST /billing/reminders/send, POST /billing/instalments/:id/remind
 *  POST /billing/orders/:id/agreement, PATCH /billing/agreements/:id,
 *  POST /billing/agreements/:id/share | /signed | /cancel
 *
 *  Customer journey (see docs/CUSTOMER-JOURNEY.md), all under /journey:
 *  GET /leads, GET/PATCH /leads/:id, POST /leads/:id/stage, GET /leads/:id/stage-check, POST /leads/:id/outcome
 *  GET /consultations, POST /leads/:id/consultations, PATCH /consultations/:id,
 *  POST /consultations/:id/schedule-visit | /request-details
 *  GET /site-visits, POST /leads/:id/site-visits, GET/PATCH /site-visits/:id,
 *  POST /site-visits/:id/start | /photos | /submit
 *  GET /designs, POST /leads/:id/designs, GET/PATCH /designs/:id, POST /designs/:id/rooms,
 *  DELETE /designs/:id/rooms/:roomId, POST /designs/:id/renders, GET /designs/:id/check,
 *  POST /designs/:id/generate-code     the only way a design code is made
 *  GET /codes, GET /codes/:code
 *  GET/POST /quotations, GET /quotations/overview, GET/PATCH/DELETE /quotations/:id,
 *  POST /quotations/:id/share | /revise | /status | /pdf | /duplicate | /follow-up
 *  /quote-templates, /quote-presets (CRUD), GET /quote-customers
 *  GET /follow-ups, POST /leads/:id/follow-ups, PATCH /follow-ups/:id
 *  GET /activity, GET /summary, GET /search
 *  Webhooks without sign-in live under /api/hooks (calling/hooks.ts), including the
 *  signed invoice and agreement pages.
 */
import { Router } from 'express';
import multer from 'multer';
import { asyncHandler as h } from '../middleware/errors.js';
import { loginRateLimit, requireAdmin, requireAuth, requirePlatformAdmin } from '../middleware/auth.js';
import * as company from '../controllers/companyController.js';
import * as auth from '../controllers/authController.js';
import * as salesAgents from '../controllers/salesAgentsController.js';
import * as calling from '../controllers/callingController.js';
import * as offers from '../controllers/offersController.js';
import * as insights from '../controllers/insightsController.js';
import * as ops from '../controllers/opsController.js';
import * as billing from '../controllers/billingController.js';
import * as journey from '../controllers/journeyController.js';
import * as customers from '../controllers/customersController.js';
import * as floorPlans from '../controllers/floorPlansController.js';
import * as materials from '../controllers/materialsController.js';
import * as pricing from '../controllers/pricingController.js';
import * as projects from '../controllers/projectsController.js';
import * as agentDesigns from '../controllers/agentDesignsController.js';
import * as quotations from '../controllers/quotationsController.js';
import { prisma } from '../services/prisma.js';
import { storageMode } from '../services/storage.js';

// Uploads are kept in memory, then sent to S3 or disk by the storage service.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

export const api = Router();

api.get(
  '/health',
  h(async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      // The server is up but the database is not answering (yet).
      return res.status(503).json({ status: 'database-unavailable', error: 'The database is not answering. Check that PostgreSQL or Docker Desktop is running.' });
    }
    res.json({ status: 'ok', database: 'ok', storage: storageMode });
  }),
);

api.post('/auth/login', loginRateLimit, h(auth.login));
// A new interior company signs up for a free trial (no payment details asked).
api.post('/auth/signup', loginRateLimit, h(auth.signup));

// Everything below needs a signed-in user.
api.use(requireAuth);
api.get('/auth/me', h(auth.me));
api.get('/users', requireAdmin, h(auth.listUsers));
api.post('/users', requireAdmin, h(auth.createUser));
api.patch('/users/:id', requireAdmin, h(auth.updateUser));
// The signed-in company: profile, logo and colours, plan and plan bills
api.get('/company', h(company.getCompany));
api.put('/company', h(company.updateCompany));
api.get('/subscription', h(company.subscription));
api.post('/subscription/checkout', h(company.checkout));
// Super admin: every company (The Cubik Spaces team only)
api.get('/platform/companies', requirePlatformAdmin, h(company.platformCompanies));
api.patch('/platform/companies/:id', requirePlatformAdmin, h(company.platformUpdateCompany));
api.get('/platform/plans', requirePlatformAdmin, h(company.platformPlans));
api.patch('/platform/plans/:id', requirePlatformAdmin, h(company.platformUpdatePlan));

api.get('/materials', h(materials.list));
api.post('/materials', requirePlatformAdmin, h(materials.create));
api.put('/materials/:id', requirePlatformAdmin, h(materials.update));
api.delete('/materials/:id', requirePlatformAdmin, h(materials.remove));
api.post('/uploads/texture', requirePlatformAdmin, upload.single('file'), h(materials.uploadTexture));

api.get('/pricing', h(pricing.get));
api.put('/pricing', requireAdmin, h(pricing.update));

api.get('/customers', h(customers.list));
api.post('/customers', h(customers.create));
api.put('/customers/:id', h(customers.update));
api.delete('/customers/:id', h(customers.remove));

api.get('/projects', h(projects.list));
api.post('/projects', h(projects.create));
api.put('/projects/:id', h(projects.update));
api.delete('/projects/:id', h(projects.remove));
api.get('/agent-designs', h(agentDesigns.list));
api.post('/agent-designs', h(agentDesigns.create));
api.put('/agent-designs/:id', h(agentDesigns.update));
api.delete('/agent-designs/:id', h(agentDesigns.remove));

api.get('/quotations', h(quotations.list));
api.post('/quotations', h(quotations.create));
api.put('/quotations/:id', h(quotations.update));
api.delete('/quotations/:id', requireAdmin, h(quotations.remove));
api.post('/quotations/:id/pdf', upload.single('file'), h(quotations.uploadPdf));

api.get('/floor-plans', h(floorPlans.list));
api.post('/floor-plans/analyze', h(floorPlans.analyze));
api.put('/floor-plans/:customerId', h(floorPlans.put));
api.delete('/floor-plans/:customerId', h(floorPlans.remove));

// Customer journey: lead → consultation → site visit → design studio → design code → quotation → follow-up
api.get('/journey/leads', h(journey.listLeads));
api.get('/journey/leads/:id', h(journey.getLead));
api.patch('/journey/leads/:id', h(journey.updateLead));
api.post('/journey/leads/:id/stage', h(journey.moveStage));
api.get('/journey/leads/:id/stage-check', h(journey.stageCheck));
api.post('/journey/leads/:id/outcome', h(journey.setOutcome));
api.get('/journey/consultations', h(journey.listConsultations));
api.post('/journey/leads/:id/consultations', h(journey.createConsultation));
api.patch('/journey/consultations/:id', h(journey.updateConsultation));
api.post('/journey/consultations/:id/schedule-visit', h(journey.scheduleVisitFromConsultation));
api.post('/journey/consultations/:id/request-details', h(journey.requestDetails));
api.get('/journey/site-visits', h(journey.listSiteVisits));
api.post('/journey/leads/:id/site-visits', h(journey.createSiteVisit));
api.get('/journey/site-visits/:id', h(journey.siteVisit));
api.patch('/journey/site-visits/:id', h(journey.updateSiteVisit));
api.post('/journey/site-visits/:id/start', h(journey.startSiteVisit));
api.post('/journey/site-visits/:id/photos', upload.single('file'), h(journey.uploadVisitPhoto));
api.post('/journey/site-visits/:id/submit', h(journey.submitSiteVisit));
api.get('/journey/designs', h(journey.listDesigns));
api.post('/journey/leads/:id/designs', h(journey.createDesign));
api.get('/journey/designs/:id', h(journey.design));
api.patch('/journey/designs/:id', h(journey.updateDesign));
api.post('/journey/designs/:id/rooms', h(journey.saveDesignRoom));
api.delete('/journey/designs/:id/rooms/:roomId', h(journey.removeDesignRoom));
api.post('/journey/designs/:id/renders', upload.single('file'), h(journey.uploadDesignRender));
api.get('/journey/designs/:id/check', h(journey.checkDesign));
api.post('/journey/designs/:id/generate-code', h(journey.generateCode));
api.get('/journey/codes', h(journey.listCodes));
api.get('/journey/codes/:code', h(journey.codeByValue));
api.get('/journey/quotations', h(journey.listQuotations));
api.get('/journey/quotations/overview', h(journey.quotationOverview));
api.get('/journey/quote-templates', h(journey.listQuoteTemplates));
api.post('/journey/quote-templates', h(journey.createQuoteTemplate));
api.patch('/journey/quote-templates/:id', h(journey.updateQuoteTemplate));
api.delete('/journey/quote-templates/:id', h(journey.deleteQuoteTemplate));
api.get('/journey/quote-presets', h(journey.listQuotePresets));
api.post('/journey/quote-presets', h(journey.createQuotePreset));
api.patch('/journey/quote-presets/:id', h(journey.updateQuotePreset));
api.delete('/journey/quote-presets/:id', h(journey.deleteQuotePreset));
api.get('/journey/quote-customers', h(journey.quoteCustomers));
api.post('/journey/quotations', h(journey.createQuotation));
api.get('/journey/quotations/:id', h(journey.getQuotation));
api.patch('/journey/quotations/:id', h(journey.updateQuotation));
api.post('/journey/quotations/:id/share', h(journey.shareQuotation));
api.post('/journey/quotations/:id/revise', h(journey.reviseQuotation));
api.post('/journey/quotations/:id/status', h(journey.setQuotationStatus));
api.post('/journey/quotations/:id/duplicate', h(journey.duplicateQuotation));
api.post('/journey/quotations/:id/follow-up', h(journey.quotationFollowUp));
api.delete('/journey/quotations/:id', h(journey.deleteQuotation));
api.post('/journey/quotations/:id/pdf', upload.single('file'), h(journey.uploadQuotationPdf));
api.get('/journey/follow-ups', h(journey.listFollowUps));
api.post('/journey/leads/:id/follow-ups', h(journey.createFollowUp));
api.patch('/journey/follow-ups/:id', h(journey.updateFollowUp));
api.get('/journey/activity', h(journey.activity));
api.get('/journey/summary', h(journey.summary));
api.get('/journey/search', h(journey.search));

// Sales Agents: the Lead Agent's first WhatsApp message, when automatic sending is on
api.get('/sales-agents/auto-send', h(salesAgents.autoSendStatus));
api.post('/sales-agents/first-message', h(salesAgents.sendFirstMessage));

// AI calling and follow-up
api.get('/leads', h(calling.listLeads));
api.get('/leads/insights', h(insights.insights));
api.post('/leads', h(calling.createLead));
api.post('/leads/from-customer/:customerId', h(calling.leadForCustomer));
api.get('/leads/:id', h(calling.getLead));
api.put('/leads/:id', h(calling.updateLead));
api.delete('/leads/:id', requireAdmin, h(calling.removeLead));
api.get('/leads/:id/check', h(calling.checkLead));
api.get('/leads/:id/consents', h(calling.listConsents));
api.post('/leads/:id/opt-out', h(calling.optOutLead));
api.post('/leads/:id/call', h(calling.startCall));
api.post('/leads/:id/message', h(calling.sendMessage));
api.post('/leads/:id/appointments', h(calling.createAppointment));
api.get('/calls', h(calling.listCalls));
api.get('/calls/:id', h(calling.getCall));
api.post('/calls/:id/turn', h(calling.callTurn));
api.post('/calls/:id/end', h(calling.endCall));
api.get('/appointments', h(calling.listAppointments));
api.put('/appointments/:id', h(calling.updateAppointment));
api.get('/calling/slots', h(calling.slots));
api.get('/calling/stats', h(calling.stats));
api.get('/calling/labels', h(calling.labels));
api.get('/calling/settings', h(calling.getCallingSettings));
api.put('/calling/settings', requireAdmin, h(calling.updateCallingSettings));
// Site updates (saving one messages the client) and offers to leads who agreed to them
api.get('/leads/:id/site-updates', h(offers.listSiteUpdates));
api.post('/leads/:id/site-updates', h(offers.createSiteUpdate));
api.delete('/leads/:id/site-updates/:updateId', h(offers.removeSiteUpdate));
api.get('/offers', h(offers.listOffers));
api.post('/offers', h(offers.createOffer));
api.put('/offers/:id', h(offers.updateOffer));
api.delete('/offers/:id', requireAdmin, h(offers.removeOffer));
api.post('/offers/:id/preview', h(offers.previewOffer));
api.post('/offers/:id/send', requireAdmin, h(offers.sendOffer));

// Billing: orders, payment schedule, invoices, payment reminders, client agreement
api.get('/team', h(ops.team));
api.get('/ops/projects', h(ops.listProjects));
api.get('/ops/projects/:id', h(ops.getProject));
api.patch('/ops/projects/:id', h(ops.updateProject));
api.put('/ops/projects/:id/milestones', h(ops.saveMilestones));
api.post('/ops/projects/:id/expenses', h(ops.createExpense));
api.patch('/ops/expenses/:id', h(ops.updateExpense));
api.delete('/ops/expenses/:id', requireAdmin, h(ops.removeExpense));
api.get('/ops/finance', h(ops.finance));
api.get('/ops/vendors', h(ops.listVendors));
api.post('/ops/vendors', h(ops.createVendor));
api.patch('/ops/vendors/:id', h(ops.updateVendor));
api.delete('/ops/vendors/:id', requireAdmin, h(ops.removeVendor));
api.get('/ops/purchases', h(ops.listPurchases));
api.post('/ops/purchases', h(ops.createPurchase));
api.patch('/ops/purchases/:id', h(ops.updatePurchase));
api.post('/ops/purchases/:id/pay', h(ops.payPurchase));
api.delete('/ops/purchases/:id', requireAdmin, h(ops.removePurchase));
api.get('/ops/chat', h(ops.chatThreads));
api.get('/ops/chat/:id', h(ops.chatMessages));
api.post('/ops/chat/:id', h(ops.postChat));
api.get('/ops/whatsapp', h(ops.whatsappInbox));
api.get('/ops/attendance', h(ops.attendanceDay));
api.get('/ops/attendance/me', h(ops.myAttendance));
api.post('/ops/attendance/check-in', h(ops.checkIn));
api.post('/ops/attendance/check-out', h(ops.checkOut));
api.post('/ops/attendance/visit', h(ops.addVisit));
api.put('/ops/attendance/:userId/:day', requireAdmin, h(ops.setAttendance));

api.get('/billing/orders', h(billing.listOrders));
api.post('/billing/orders', h(billing.createOrder));
api.get('/billing/orders/:id', h(billing.getOrder));
api.patch('/billing/orders/:id', h(billing.updateOrder));
api.delete('/billing/orders/:id', requireAdmin, h(billing.removeOrder));
api.patch('/billing/orders/:id/consent', h(billing.updateClientConsent));
api.post('/billing/orders/:id/payments', h(billing.recordPayment));
api.post('/billing/payments/:id/send', h(billing.resendInvoice));
api.delete('/billing/payments/:id', requireAdmin, h(billing.removePayment));
api.get('/billing/reminders', h(billing.listDueReminders));
api.post('/billing/reminders/send', h(billing.sendDueReminders));
api.post('/billing/instalments/:id/remind', h(billing.remindNow));
api.post('/billing/orders/:id/agreement', h(billing.createAgreement));
api.patch('/billing/agreements/:id', h(billing.updateAgreement));
api.post('/billing/agreements/:id/share', h(billing.shareAgreement));
api.post('/billing/agreements/:id/signed', h(billing.markAgreementSigned));
api.post('/billing/agreements/:id/cancel', h(billing.cancelAgreement));
