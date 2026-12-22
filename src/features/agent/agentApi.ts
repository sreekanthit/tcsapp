/**
 * Saved Design Agent plans. With the server they are stored per company in the database;
 * in the offline demo they stay in this browser.
 */
import { req } from '../calling/api';
import { getMode } from '../../services/api';
import type { QuoteItem } from '../journey/types';
import type { AgentInput } from './designAgent';

export interface SavedAgentDesign {
  id: string;
  clientName: string;
  projectName: string;
  roomType: string;
  input: AgentInput;
  updatedAt: string;
}

const LOCAL = 'cubik.agentDesigns';
const readLocal = (): SavedAgentDesign[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) ?? '[]') as SavedAgentDesign[];
  } catch {
    return [];
  }
};
const writeLocal = (rows: SavedAgentDesign[]) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(rows));
  } catch {
    /* storage full: nothing to do */
  }
};
const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const agentApi = {
  list: async (): Promise<SavedAgentDesign[]> => (getMode() === 'server' ? req<SavedAgentDesign[]>('/agent-designs') : readLocal().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
  save: async (id: string | null, input: AgentInput): Promise<SavedAgentDesign> => {
    const body = { clientName: input.clientName?.trim() ?? '', projectName: input.projectName?.trim() ?? '', roomType: input.room ?? '', input };
    if (getMode() === 'server') return id ? req<SavedAgentDesign>(`/agent-designs/${id}`, send('PUT', body)) : req<SavedAgentDesign>('/agent-designs', send('POST', body));
    const rows = readLocal();
    const row: SavedAgentDesign = { id: id ?? `local-${Date.now().toString(36)}`, ...body, updatedAt: new Date().toISOString() };
    writeLocal([row, ...rows.filter((r) => r.id !== row.id)]);
    return row;
  },
  remove: async (id: string): Promise<void> => {
    if (getMode() === 'server') return req<void>(`/agent-designs/${id}`, send('DELETE'));
    writeLocal(readLocal().filter((r) => r.id !== id));
  },
};

/* ---------- Hand-off to the quotation builder ---------- */

const HANDOFF = 'cubik.agentQuote';
export interface AgentQuoteHandoff {
  customerName: string;
  projectName: string;
  projectType: 'kitchen' | 'wardrobe' | 'custom';
  items: QuoteItem[];
}
export function putQuoteHandoff(h: AgentQuoteHandoff) {
  try {
    sessionStorage.setItem(HANDOFF, JSON.stringify(h));
  } catch {
    /* ignore */
  }
}
/** What the Design Agent sent to the quotation builder (kept until the draft is made). */
export function peekQuoteHandoff(): AgentQuoteHandoff | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF);
    return raw ? (JSON.parse(raw) as AgentQuoteHandoff) : null;
  } catch {
    return null;
  }
}
export function clearQuoteHandoff() {
  try {
    sessionStorage.removeItem(HANDOFF);
  } catch {
    /* ignore */
  }
}
