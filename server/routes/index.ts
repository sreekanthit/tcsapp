/**
 * All API routes, mounted at /api.
 *
 *  GET  /health                       server + database status
 *  POST /auth/login                   sign in → { token, user }
 *  GET  /auth/me                      current user
 *  GET/POST /users                    (admin) list / create users
 *  GET/POST/PUT/DELETE /materials     material catalogue (changes: admin)
 *  POST /uploads/texture              (admin) upload a texture image
 *  GET/PUT /pricing                   pricing rules (changes: admin)
 *  GET/POST/PUT/DELETE /customers
 *  GET/POST/PUT/DELETE /projects
 *  GET/POST/PUT/DELETE /quotations    (approve/reject: admin)
 *  POST /quotations/:id/pdf           store the quotation PDF
 *  GET /floor-plans                   every customer's floor plan
 *  PUT/DELETE /floor-plans/:customerId  save / remove a customer's plan
 */
import { Router } from 'express';
import multer from 'multer';
import { asyncHandler as h } from '../middleware/errors.js';
import { loginRateLimit, requireAdmin, requireAuth } from '../middleware/auth.js';
import * as auth from '../controllers/authController.js';
import * as customers from '../controllers/customersController.js';
import * as floorPlans from '../controllers/floorPlansController.js';
import * as materials from '../controllers/materialsController.js';
import * as pricing from '../controllers/pricingController.js';
import * as projects from '../controllers/projectsController.js';
import * as quotations from '../controllers/quotationsController.js';
import { prisma } from '../services/prisma.js';
import { storageMode } from '../services/storage.js';

// Uploads are kept in memory, then sent to S3 or disk by the storage service.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });

export const api = Router();

api.get(
  '/health',
  h(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'ok', storage: storageMode });
  }),
);

api.post('/auth/login', loginRateLimit, h(auth.login));

// Everything below needs a signed-in user.
api.use(requireAuth);
api.get('/auth/me', h(auth.me));
api.get('/users', requireAdmin, h(auth.listUsers));
api.post('/users', requireAdmin, h(auth.createUser));

api.get('/materials', h(materials.list));
api.post('/materials', requireAdmin, h(materials.create));
api.put('/materials/:id', requireAdmin, h(materials.update));
api.delete('/materials/:id', requireAdmin, h(materials.remove));
api.post('/uploads/texture', requireAdmin, upload.single('file'), h(materials.uploadTexture));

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

api.get('/quotations', h(quotations.list));
api.post('/quotations', h(quotations.create));
api.put('/quotations/:id', h(quotations.update));
api.delete('/quotations/:id', requireAdmin, h(quotations.remove));
api.post('/quotations/:id/pdf', upload.single('file'), h(quotations.uploadPdf));

api.get('/floor-plans', h(floorPlans.list));
api.put('/floor-plans/:customerId', h(floorPlans.put));
api.delete('/floor-plans/:customerId', h(floorPlans.remove));
