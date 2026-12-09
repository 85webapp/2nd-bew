/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Supabase Persistence & Database Sync Utility for CTC System
 * Stores genuine orders, audit trails, and document metadata permanently in Supabase.
 */

import { Order, AuditLog } from '../types';
import { stripEncryptedGarbageClient } from './qaPayloadUtils';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

const STORAGE_KEY_CONFIG = 'ctc_supabase_config_v1';

export function getStoredSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    url: (import.meta as any).env?.VITE_SUPABASE_URL || '',
    anonKey: (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || ''
  };
}

export function saveStoredSupabaseConfig(config: SupabaseConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
  } catch (err) {
    console.error('Failed to save Supabase config', err);
  }
}

/**
 * Test connectivity with Supabase project
 */
export async function testSupabaseConnection(url: string, key: string): Promise<{ success: boolean; message: string }> {
  if (!url || !key) {
    return { success: false, message: 'Supabase URL and Anon Key are required.' };
  }

  try {
    const cleanUrl = url.replace(/\/+$/, '');
    const res = await fetch(`${cleanUrl}/rest/v1/`, {
      method: 'GET',
      headers: {
        'apikey': key,
        'Authorization': `Bearer ${key}`
      }
    });

    if (res.ok || res.status === 200 || res.status === 404) {
      return { success: true, message: 'Successfully connected to Supabase API gateway!' };
    }
    return { success: false, message: `Supabase returned status HTTP ${res.status}: ${res.statusText}` };
  } catch (err: any) {
    return { success: false, message: `Connection failed: ${err.message || 'Network error'}` };
  }
}

/**
 * Persists an order to Supabase
 */
export async function syncOrderToSupabase(order: Order, customConfig?: SupabaseConfig): Promise<boolean> {
  const config = customConfig || getStoredSupabaseConfig();
  if (!config.url || !config.anonKey) {
    // Supabase not configured yet - local storage handles persistence
    return false;
  }

  const cleanUrl = config.url.replace(/\/+$/, '');
  let rowPayload: Record<string, any> = {
    id: order.id,
    docket_id: order.referenceCode || order.id,
    customer_name: order.clientName,
    reference_code: order.referenceCode,
    client_name: order.clientName,
    client_phone: order.clientPhone,
    client_email: order.clientEmail || '',
    form_type: order.formType || 'custom_document',
    form_name: order.formName,
    category: order.category,
    state: order.state || 'Delhi',
    stamp_duty_value: order.stampDutyValue,
    status: order.status,
    legal_data: order.legalData || null,
    registration_data: order.registrationData || null,
    stamp_data: order.stampData || null,
    raw_payload: order.rawPayload || order,
    payload: order.rawPayload || order,
    order_data: order.rawPayload || order,
    photo_url: order.photoUrl || null,
    media_urls: order.mediaUrls || [],
    created_at: order.createdAt,
    updated_at: order.updatedAt,
    source: order.source
  };

  let conflictTarget: string | null = 'id';

  for (let attempt = 0; attempt < 15; attempt++) {
    try {
      const currentTarget: string | null = conflictTarget;
      const endpoint: string = currentTarget
        ? `${cleanUrl}/rest/v1/orders?on_conflict=${encodeURIComponent(currentTarget)}`
        : `${cleanUrl}/rest/v1/orders`;

      const res: Response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'apikey': config.anonKey,
          'Authorization': `Bearer ${config.anonKey}`,
          'Content-Type': 'application/json',
          'Prefer': currentTarget ? 'resolution=merge-duplicates,return=representation' : 'return=representation'
        },
        body: JSON.stringify(rowPayload)
      });

      if (res.ok) return true;

      const errText: string = await res.text();
      const colMatch: RegExpMatchArray | null =
        errText.match(/Could not find the '([^']+)' column/i) ||
        errText.match(/column "([^"]+)" of relation "orders" does not exist/i);
      if (colMatch && colMatch[1] && colMatch[1] in rowPayload) {
        const nextPayload = { ...rowPayload };
        delete nextPayload[colMatch[1]];
        if (colMatch[1] === conflictTarget) conflictTarget = null;
        rowPayload = nextPayload;
        continue;
      }
      if (/invalid input syntax/i.test(errText) && 'id' in rowPayload) {
        const nextPayload = { ...rowPayload };
        delete nextPayload.id;
        conflictTarget = null;
        rowPayload = nextPayload;
        continue;
      }
      console.error('Supabase sync error:', errText);
      return false;
    } catch (err) {
      console.warn('Supabase sync skipped / failed:', err);
      return false;
    }
  }
  return false;
}

/**
 * Fetches remote orders from Supabase
 */
export async function fetchOrdersFromSupabase(customConfig?: SupabaseConfig): Promise<Order[]> {
  const config = customConfig || getStoredSupabaseConfig();
  if (!config.url || !config.anonKey) return [];

  try {
    const cleanUrl = config.url.replace(/\/+$/, '');
    const res = await fetch(`${cleanUrl}/rest/v1/orders?select=*&order=created_at.desc`, {
      method: 'GET',
      headers: {
        'apikey': config.anonKey,
        'Authorization': `Bearer ${config.anonKey}`,
        'Content-Type': 'application/json'
      }
    });

    if (!res.ok) return [];
    const safeJson = (val: any): any => {
      if (!val) return null;
      if (typeof val === 'object') return val;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          try { return JSON.parse(trimmed); } catch {}
        }
      }
      return null;
    };

    const rows = await res.json();
    return (Array.isArray(rows) ? rows : []).map((r: any) => {
      const payloadCandidates = [
        safeJson(r.payload),
        safeJson(r.order_data),
        safeJson(r.raw_payload),
        safeJson(r.data)
      ].filter((obj) => obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).length > 0);
      const pRaw =
        payloadCandidates.find((obj) => obj.qaDocument && Array.isArray(obj.qaDocument.sections)) ||
        payloadCandidates.find((obj) => obj.originalReceivedPayload && typeof obj.originalReceivedPayload === 'object') ||
        payloadCandidates[0] ||
        {};
      const pClean = stripEncryptedGarbageClient(pRaw);
      const p = (pClean && typeof pClean === 'object' && !Array.isArray(pClean)) ? pClean : {};
      const rLegal = stripEncryptedGarbageClient(safeJson(r.legal_data));
      const pLegal = safeJson(p.legalData);
      const rReg = stripEncryptedGarbageClient(safeJson(r.registration_data));
      const pReg = safeJson(p.registrationData);
      const rStamp = safeJson(r.stamp_data);
      const pStamp = safeJson(p.stampData);
      const rMedia = safeJson(r.media_urls);
      const pMedia = safeJson(p.mediaUrls);

      const resolvedId = r.docket_id || p.id || p.orderId || r.id;
      const resolvedClientName = String(r.client_name || r.customer_name || p.clientName || p.party1?.fullName || p.firstParty || 'Client');
      const resolvedFormName = String(r.form_name || p.formName || p.documentTitle || pLegal?.documentTitle || 'Legal Document');
      const resolvedState = String(r.state || rLegal?.state || p.state || pLegal?.state || 'Delhi');

      return {
        id: String(resolvedId),
        referenceCode: String(r.reference_code || r.docket_id || p.referenceCode || resolvedId),
        category: r.category || p.category || (rReg || pReg ? 'registration' : 'legal'),
        legalGroup: p.legalGroup,
        subCategory: p.subCategory,
        stampDutyPaidBy: p.stampDutyPaidBy || p.stamp_duty_paid_by,
        formType: String(r.form_type || p.formType || 'custom_document'),
        formName: resolvedFormName,
        clientName: resolvedClientName,
        clientPhone: String(r.client_phone || p.clientPhone || p.party1?.phone || ''),
        clientEmail: String(r.client_email || p.clientEmail || p.party1?.email || ''),
        state: resolvedState,
        stampDutyValue: Number(r.stamp_duty_value ?? p.stampDutyValue ?? p.stampDutyAmount ?? 0),
        createdAt: r.created_at || p.createdAt || new Date().toISOString(),
        updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
        status: r.status || p.status || 'received',
        legalData: rLegal || pLegal,
        registrationData: rReg || pReg,
        stampData: rStamp || pStamp,
        photoUrl: r.photo_url || p.photoUrl || null,
        mediaUrls: Array.isArray(rMedia) ? rMedia : (Array.isArray(pMedia) ? pMedia : []),
        uploadedFiles: Array.isArray(p.uploadedFiles) ? p.uploadedFiles : [],
        rawPayload: Object.keys(p).length > 0 ? p : stripEncryptedGarbageClient(r),
        source: r.source || p.source || 'Website A',
        signatureVerified: Boolean(p.hmacVerified ?? true)
      };
    });
  } catch (err) {
    console.error('Failed to load from Supabase', err);
    return [];
  }
}

/**
 * Permanently deletes stored rows from browser-configured Supabase (ctc_supabase_config_v1 / VITE_SUPABASE_*).
 */
export async function deleteOrdersFromSupabase(
  params: { mode: 'all' | 'selected'; ids?: string[] },
  customConfig?: SupabaseConfig
): Promise<{ configured: boolean; ok: boolean; deletedCount: number; error?: string }> {
  const config = customConfig || getStoredSupabaseConfig();
  if (!config.url || !config.anonKey) {
    return { configured: false, ok: true, deletedCount: 0 };
  }

  const cleanUrl = config.url.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    apikey: config.anonKey,
    Authorization: `Bearer ${config.anonKey}`,
    Prefer: 'return=representation'
  };

  try {
    if (params.mode === 'all') {
      for (const filter of ['id=not.is.null', 'created_at=not.is.null', 'created_at=gte.1900-01-01T00:00:00Z']) {
        const res = await fetch(`${cleanUrl}/rest/v1/orders?${filter}`, { method: 'DELETE', headers });
        if (res.ok) {
          const rows = await res.json().catch(() => []);
          const check = await fetch(`${cleanUrl}/rest/v1/orders?select=id&limit=1`, {
            headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}` }
          });
          if (check.ok) {
            const rem = await check.json().catch(() => []);
            if (Array.isArray(rem) && rem.length > 0) {
              return {
                configured: true,
                ok: false,
                deletedCount: Array.isArray(rows) ? rows.length : 0,
                error: 'Client Supabase RLS policy blocked row deletion.'
              };
            }
          }
          return { configured: true, ok: true, deletedCount: Array.isArray(rows) ? rows.length : 0 };
        }
        if (res.status === 401 || res.status === 403) {
          return { configured: true, ok: false, deletedCount: 0, error: `Supabase HTTP ${res.status} permission denied.` };
        }
      }
      return { configured: true, ok: false, deletedCount: 0, error: 'Client Supabase delete all failed.' };
    }

    const sanitized = Array.from(
      new Set((params.ids || []).map((v) => String(v || '').trim()).filter((s) => s.length > 0 && s.length <= 200))
    ).slice(0, 400);
    if (sanitized.length === 0) return { configured: true, ok: true, deletedCount: 0 };

    const inList = `(${sanitized.map((s) => `"${s.replace(/["\\]/g, '')}"`).join(',')})`;
    const cols = ['id', 'docket_id', 'reference_code', 'payload->>id', 'raw_payload->>id', 'order_data->>id'];
    let total = 0;
    let anyOk = false;

    for (const col of cols) {
      const res = await fetch(`${cleanUrl}/rest/v1/orders?${col}=in.${encodeURIComponent(inList)}`, {
        method: 'DELETE',
        headers
      });
      if (res.ok) {
        anyOk = true;
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows)) total += rows.length;
      } else if (res.status === 401 || res.status === 403) {
        return { configured: true, ok: false, deletedCount: total, error: `Supabase HTTP ${res.status} permission denied.` };
      }
    }

    return {
      configured: true,
      ok: anyOk,
      deletedCount: total,
      error: anyOk ? undefined : 'Client Supabase selected delete failed.'
    };
  } catch (err: any) {
    return { configured: true, ok: false, deletedCount: 0, error: err?.message || 'Client Supabase delete error.' };
  }
}

