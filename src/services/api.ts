/**
 * Data service.
 *
 * The app can run in two ways:
 *  1. SERVER mode  – talks to the Node/Express API (PostgreSQL via Prisma).
 *  2. DEMO mode    – no server found (e.g. the online demo). Data is kept in the
 *                    browser's localStorage so everything still works.
 *
 * `detectBackend()` is called once at startup. All screens use the functions
 * exported here and never need to know which mode is active.
 */
import type { Company, CompanyUsage, Customer, FloorPlan, Material, PlatformCompany, PricingRules, Project, Quotation, SaasInvoice, SaasPlan, SubscriptionInfo, User } from '../types';
import { DEFAULT_MATERIALS } from '../features/materials/catalogue';
import { DEFAULT_PRICING } from '../features/pricing/engine';
import { withKitchenDefaults } from '../features/kitchen/pricing';

export type BackendMode = 'server' | 'demo';

let mode: BackendMode = 'demo';
/** localStorage can be blocked (private mode, embedded demo) – never let that crash the app. */
const safeStorage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
  remove: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

let token: string | null = safeStorage.get('cubik.token');

export const getMode = () => mode;

/** Custom error class so screens can show the server's message. */
export class ApiError extends Error {
  constructor(message: string, public status = 0) {
    super(message);
  }
}

/**
 * Checks whether the API server is there. Demo mode is used only when there is no server at all
 * (the health address is missing). A server that is still starting, or whose database is slow
 * to answer, is asked again for up to about 20 seconds, so the app never falls back to demo
 * mode by mistake (where the real email and password would not work).
 */
export async function detectBackend(): Promise<BackendMode> {
  let sawServer = false;
  const once = async (): Promise<'server' | 'demo' | 'retry'> => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch('./api/health', { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      const json = await res.json().catch(() => null);
      if (json?.status === 'ok') return 'server';
      // Our server answered, but its database is not ready yet: ask again.
      if (json && (json.status || json.error)) {
        sawServer = true;
        return 'retry';
      }
      // No server here (a static copy of the app, or the address is not ours).
      return res.status === 404 || !json ? 'demo' : 'retry';
    } catch {
      return 'retry';
    }
  };
  for (let i = 0; i < 6; i++) {
    const r = await once();
    if (r !== 'retry') {
      mode = r;
      return mode;
    }
    await new Promise((ok) => setTimeout(ok, 1500));
  }
  // Still no clear answer: if our server answered at all, stay with it (its errors then show on screen).
  mode = sawServer ? 'server' : 'demo';
  return mode;
}

async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (!(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`./api${path}`, { ...init, headers });
  } catch {
    throw new ApiError('Cannot reach the server. Check that the backend is running.');
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body?.error ?? `Request failed (${res.status})`, res.status);
  return body as T;
}

/* ------------------------------------------------------------------ */
/* Local (demo) storage helpers                                        */
/* ------------------------------------------------------------------ */

const LS = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = safeStorage.get(`cubik.${key}`);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`cubik.${key}`, JSON.stringify(value));
    } catch {
      // Storage full (large screenshots). Drop images and retry once.
      if (Array.isArray(value)) {
        safeStorage.set(`cubik.${key}`, JSON.stringify(value.map((v) => ({ ...v, thumbnail: undefined, snapshotImage: undefined }))));
      }
    }
  },
};

function upsertLocal<T extends { id: string }>(key: string, item: T, fallback: T[] = []): T {
  const list = LS.get<T[]>(key, fallback);
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = item;
  else list.unshift(item);
  LS.set(key, list);
  return item;
}

function removeLocal(key: string, id: string) {
  LS.set(key, LS.get<{ id: string }[]>(key, []).filter((x) => x.id !== id));
}

/** Demo-mode users. In server mode real users live in PostgreSQL. */
const DEMO_USERS: (User & { password: string })[] = [
  { id: 'u_admin', name: 'Cubik Admin', email: 'admin@cubikspaces.in', role: 'admin', password: 'admin123' },
  { id: 'u_designer', name: 'Design Team', email: 'designer@cubikspaces.in', role: 'designer', password: 'designer123' },
];

/** Reads a File as a data-URL (used for texture uploads in demo mode). */
export function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new ApiError('Could not read the file.'));
    r.readAsDataURL(file);
  });
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export const api = {
  /* ---------- Auth ---------- */
  async login(email: string, password: string): Promise<{ user: User; company: Company | null }> {
    if (mode === 'server') {
      const res = await http<{ token: string; user: User; company: Company | null }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      token = res.token;
      safeStorage.set('cubik.token', res.token);
      return { user: res.user, company: res.company };
    }
    const u = DEMO_USERS.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password);
    if (!u) throw new ApiError('Incorrect email or password.', 401);
    const { password: _pw, ...user } = u;
    void _pw;
    LS.set('user', user);
    return { user, company: null };
  },
  /** A new company starts its free trial. Server mode only. */
  async signup(data: { companyName: string; city?: string; phone?: string; name: string; email: string; password: string }): Promise<{ user: User; company: Company }> {
    if (mode !== 'server') throw new ApiError('Company sign-up needs the server. The online demo uses The Cubik Spaces only.');
    const res = await http<{ token: string; user: User; company: Company }>('/auth/signup', { method: 'POST', body: JSON.stringify(data) });
    token = res.token;
    safeStorage.set('cubik.token', res.token);
    return { user: res.user, company: res.company };
  },
  async me(): Promise<{ user: User; company: Company | null } | null> {
    if (mode === 'server') {
      if (!token) return null;
      try {
        return await http<{ user: User; company: Company | null }>('/auth/me');
      } catch {
        return null;
      }
    }
    const user = LS.get<User | null>('user', null);
    return user ? { user, company: null } : null;
  },
  logout() {
    token = null;
    safeStorage.remove('cubik.token');
    safeStorage.remove('cubik.user');
  },
  async listUsers(): Promise<User[]> {
    if (mode === 'server') return http<User[]>('/users');
    return DEMO_USERS.map(({ password: _p, ...u }) => (void _p, u));
  },
  async createUser(data: { name: string; email: string; password: string; role: User['role'] }): Promise<User> {
    if (mode === 'server') return http<User>('/users', { method: 'POST', body: JSON.stringify(data) });
    throw new ApiError('Creating users needs the server (demo mode has two fixed users).');
  },
  async updateUser(id: string, data: { name?: string; role?: User['role']; isActive?: boolean; password?: string }): Promise<User> {
    if (mode === 'server') return http<User>(`/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    throw new ApiError('Changing team members needs the server.');
  },

  /* ---------- Company (app as a service) ---------- */
  async getCompany(): Promise<{ company: Company; plan: SaasPlan | null; usage: CompanyUsage }> {
    return http('/company');
  },
  async updateCompany(data: Partial<Pick<Company, 'name' | 'email' | 'phone' | 'city' | 'tagline' | 'logo' | 'primaryColor' | 'accentColor' | 'onboarding'>>): Promise<Company> {
    return (await http<{ company: Company }>('/company', { method: 'PUT', body: JSON.stringify(data) })).company;
  },
  async subscription(): Promise<SubscriptionInfo> {
    return http('/subscription');
  },
  /** Test mode only: no card is asked for and no money moves. */
  async checkout(planId: string, cycle: 'monthly' | 'yearly'): Promise<{ company: Company; invoice: SaasInvoice; paymentsMode: string }> {
    return http('/subscription/checkout', { method: 'POST', body: JSON.stringify({ planId, cycle }) });
  },
  async platformCompanies(): Promise<PlatformCompany[]> {
    return http('/platform/companies');
  },
  async platformUpdateCompany(id: string, data: { status?: Company['status']; planId?: string; extendTrialDays?: number; paidUntil?: string | null; notes?: string }): Promise<Company> {
    return http(`/platform/companies/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
  },
  async platformPlans(): Promise<SaasPlan[]> {
    return http('/platform/plans');
  },
  async platformUpdatePlan(id: string, data: Partial<Omit<SaasPlan, 'id' | 'sortOrder'>>): Promise<SaasPlan> {
    return http(`/platform/plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
  },

  /* ---------- Materials ---------- */
  async listMaterials(): Promise<Material[]> {
    if (mode === 'server') return http<Material[]>('/materials');
    const list = LS.get('materials', DEFAULT_MATERIALS);
    // Catalogue v2 added pastel and digital laminates: add any new defaults once,
    // without bringing back materials the user deleted earlier.
    if (LS.get<number>('materialsVersion', 1) < 2) {
      const have = new Set(list.map((m) => m.id));
      const added = DEFAULT_MATERIALS.filter((m) => !have.has(m.id) && (m.category === 'pastel' || m.category === 'digital'));
      if (added.length) list.push(...added);
      LS.set('materials', list);
      LS.set('materialsVersion', 2);
    }
    return list;
  },
  async saveMaterial(m: Material, isNew: boolean): Promise<Material> {
    if (mode === 'server') {
      return isNew
        ? http<Material>('/materials', { method: 'POST', body: JSON.stringify(m) })
        : http<Material>(`/materials/${m.id}`, { method: 'PUT', body: JSON.stringify(m) });
    }
    const list = LS.get('materials', DEFAULT_MATERIALS);
    const i = list.findIndex((x) => x.id === m.id);
    if (i >= 0) list[i] = m;
    else list.push(m);
    LS.set('materials', list);
    return m;
  },
  async deleteMaterial(id: string): Promise<void> {
    if (mode === 'server') return http<void>(`/materials/${id}`, { method: 'DELETE' });
    LS.set('materials', LS.get('materials', DEFAULT_MATERIALS).filter((x) => x.id !== id));
  },
  /** Uploads a texture image. Returns the URL to store on the material. */
  async uploadTexture(file: File): Promise<string> {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new ApiError('Please choose a PNG, JPG or WEBP image.');
    if (file.size > 8 * 1024 * 1024) throw new ApiError('Image is larger than 8 MB.');
    if (mode === 'server') {
      const fd = new FormData();
      fd.append('file', file);
      const res = await http<{ url: string }>('/uploads/texture', { method: 'POST', body: fd });
      return res.url;
    }
    return downscaleImage(file, 1024);
  },

  /* ---------- Pricing ---------- */
  async getPricing(): Promise<PricingRules> {
    if (mode === 'server') return http<PricingRules>('/pricing');
    const saved = LS.get<Partial<PricingRules>>('pricing', {});
    return { ...DEFAULT_PRICING, ...saved, kitchen: withKitchenDefaults(saved.kitchen) };
  },
  async savePricing(rules: PricingRules): Promise<PricingRules> {
    if (mode === 'server') {
      const saved = await http<PricingRules>('/pricing', { method: 'PUT', body: JSON.stringify(rules) });
      // Ticks "Set your rates" on a new company's getting-started card.
      http('/company', { method: 'PUT', body: JSON.stringify({ onboarding: { prices: true } }) }).catch(() => undefined);
      return saved;
    }
    LS.set('pricing', rules);
    return rules;
  },

  /* ---------- Customers ---------- */
  async listCustomers(): Promise<Customer[]> {
    if (mode === 'server') return http<Customer[]>('/customers');
    return LS.get<Customer[]>('customers', []);
  },
  async saveCustomer(c: Customer, isNew: boolean): Promise<Customer> {
    if (mode === 'server') {
      return isNew
        ? http<Customer>('/customers', { method: 'POST', body: JSON.stringify(c) })
        : http<Customer>(`/customers/${c.id}`, { method: 'PUT', body: JSON.stringify(c) });
    }
    return upsertLocal('customers', c);
  },
  async deleteCustomer(id: string): Promise<void> {
    if (mode === 'server') return http<void>(`/customers/${id}`, { method: 'DELETE' });
    removeLocal('customers', id);
  },

  /* ---------- Projects ---------- */
  async listProjects(): Promise<Project[]> {
    if (mode === 'server') return http<Project[]>('/projects');
    return LS.get<Project[]>('projects', []);
  },
  async saveProject(p: Project, isNew: boolean): Promise<Project> {
    if (mode === 'server') {
      return isNew
        ? http<Project>('/projects', { method: 'POST', body: JSON.stringify(p) })
        : http<Project>(`/projects/${p.id}`, { method: 'PUT', body: JSON.stringify(p) });
    }
    return upsertLocal('projects', p);
  },
  async deleteProject(id: string): Promise<void> {
    if (mode === 'server') return http<void>(`/projects/${id}`, { method: 'DELETE' });
    removeLocal('projects', id);
  },

  /* ---------- Quotations ---------- */
  async listQuotations(): Promise<Quotation[]> {
    if (mode === 'server') return http<Quotation[]>('/quotations');
    return LS.get<Quotation[]>('quotations', []);
  },
  async saveQuotation(q: Quotation, isNew: boolean): Promise<Quotation> {
    if (mode === 'server') {
      return isNew
        ? http<Quotation>('/quotations', { method: 'POST', body: JSON.stringify(q) })
        : http<Quotation>(`/quotations/${q.id}`, { method: 'PUT', body: JSON.stringify(q) });
    }
    return upsertLocal('quotations', q);
  },
  /** Stores the generated PDF (S3 or server disk). Demo mode keeps no copy. */
  async uploadQuotationPdf(quotationId: string, pdf: Blob): Promise<string | undefined> {
    if (mode !== 'server') return undefined;
    const fd = new FormData();
    fd.append('file', pdf, `${quotationId}.pdf`);
    const res = await http<{ url: string }>(`/quotations/${quotationId}/pdf`, { method: 'POST', body: fd });
    return res.url;
  },
  async deleteQuotation(id: string): Promise<void> {
    if (mode === 'server') return http<void>(`/quotations/${id}`, { method: 'DELETE' });
    removeLocal('quotations', id);
  },

  /* ---------- Floor plans (one per customer) ---------- */
  async listFloorPlans(): Promise<FloorPlan[]> {
    if (mode === 'server') return http<FloorPlan[]>('/floor-plans');
    return LS.get<FloorPlan[]>('floorPlans', []);
  },
  async saveFloorPlan(plan: FloorPlan): Promise<FloorPlan> {
    if (mode === 'server') return http<FloorPlan>(`/floor-plans/${plan.customerId}`, { method: 'PUT', body: JSON.stringify(plan) });
    const list = LS.get<FloorPlan[]>('floorPlans', []).filter((p) => p.customerId !== plan.customerId);
    list.unshift(plan);
    try {
      localStorage.setItem('cubik.floorPlans', JSON.stringify(list));
    } catch {
      throw new ApiError('The browser is out of space for this drawing. Use a smaller image or the server.');
    }
    return plan;
  },
  async deleteFloorPlan(customerId: string): Promise<void> {
    if (mode === 'server') return http<void>(`/floor-plans/${customerId}`, { method: 'DELETE' });
    LS.set('floorPlans', LS.get<FloorPlan[]>('floorPlans', []).filter((p) => p.customerId !== customerId));
  },
  /** Reads the words on a scanned plan with the server's AI model (when set up). */
  async analyzePlan(image: string, imageW: number, imageH: number): Promise<{ labels: PlanLabel[]; method: string }> {
    if (mode !== 'server') throw new ApiError('Reading scanned plans needs the server with an AI model set up.');
    return http(`/floor-plans/analyze`, { method: 'POST', body: JSON.stringify({ image, imageW, imageH }) });
  },
};

export type PlanLabel = { text: string; x: number; y: number; w: number; h: number };

/**
 * Turns an uploaded floor plan (photo, scan or PDF) into one image the app can
 * draw on: PDFs are rendered page 1, big photos are scaled down.
 */
export async function planImageFromFile(file: File): Promise<{ dataUrl: string; width: number; height: number; labels: PlanLabel[] }> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf && !/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new ApiError('Choose a PNG, JPG or WEBP image, or a PDF.');
  if (file.size > 25 * 1024 * 1024) throw new ApiError('The file is larger than 25 MB.');
  let source: CanvasImageSource & { width: number; height: number };
  let labels: PlanLabel[] = [];
  if (isPdf) {
    const pdfjs = await import('pdfjs-dist');
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = worker;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(4, 2200 / Math.max(vp1.width, vp1.height)) });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    source = c;
    // The words printed on the plan, in the picture's pixels (room names, sizes, wardrobe marks).
    try {
      const tc = await page.getTextContent();
      for (const it of tc.items as { str?: string; transform?: number[]; width?: number }[]) {
        const str = (it.str ?? '').trim();
        if (!str || !it.transform) continue;
        const t = pdfjs.Util.transform(vp.transform, it.transform) as number[];
        const fh = Math.hypot(t[2], t[3]) || 10;
        const w = (it.width ?? str.length * fh * 0.5) * vp.scale;
        const vertical = Math.abs(t[1]) > Math.abs(t[0]);
        labels.push(vertical ? { text: str, x: t[4] - fh, y: t[5] - w, w: fh, h: w } : { text: str, x: t[4], y: t[5] - fh, w, h: fh });
      }
    } catch {
      labels = [];
    }
  } else {
    const url = await fileToDataUrl(file);
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new ApiError('That file is not a valid image.'));
      img.src = url;
    });
    source = img;
  }
  const scale = Math.min(1, 2200 / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  labels = labels.map((l) => ({ ...l, x: l.x * scale, y: l.y * scale, w: l.w * scale, h: l.h * scale }));
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.86), width: canvas.width, height: canvas.height, labels };
}

/** Shrinks big photos before keeping them in the browser (demo mode). */
async function downscaleImage(file: File, maxSize: number): Promise<string> {
  const url = await fileToDataUrl(file);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new ApiError('That file is not a valid image.'));
    img.src = url;
  });
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}
