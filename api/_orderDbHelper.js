/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Main-Document Order Lookup & Persistence Helper for Vercel Serverless Functions.
 * Neon PostgreSQL is the sole authoritative database.
 * Underscore prefix keeps this module private (not exposed as a public HTTP route).
 */

import {
  isNeonMainDocConfigured,
  getMainDocumentOrderByIdFromNeon,
  fetchMainDocumentOrdersFromNeon,
  upsertMainDocumentOrderToNeon
} from './_neonMainDoc.js';
import { stripConsentFromOrderPayload } from './_consentProof.js';

function cleanCipher(val) {
  if (!val || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(cleanCipher);
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (/^(encrypted_?payload|encrypted_?data|cipher_?text|cipher|enc_?key|raw_?input|hmac_?signature|signature)$/i.test(k)) {
      continue;
    }
    if (typeof v === 'string' && /^U2FsdGVk[A-Za-z0-9+/=_-]{12,}$/.test(v.trim())) {
      continue;
    }
    out[k] = cleanCipher(v);
  }
  return out;
}

export function doesOrderMatchEsignKeys(order, keys = {}) {
  if (!order || typeof order !== 'object') return false;
  const { orderId = '', groupId = '', requestId = '' } = keys || {};
  const cleanOrderId = String(orderId || '').trim();
  const cleanGroupId = String(groupId || '').trim();
  const cleanReqId = String(requestId || '').trim();

  if (cleanOrderId && (order.id === cleanOrderId || order.referenceCode === cleanOrderId)) {
    return true;
  }
  const es = order.esignStatus;
  if (!es || typeof es !== 'object') return false;

  if (cleanGroupId && (es.groupId === cleanGroupId || es.transactionId === cleanGroupId)) {
    return true;
  }
  if (cleanReqId) {
    if (es.requestId === cleanReqId || es.transactionId === cleanReqId) {
      return true;
    }
    if (Array.isArray(es.requests) && es.requests.some((r) => r && r.request_id === cleanReqId)) {
      return true;
    }
  }
  return false;
}

export async function findOrderInStorage({ orderId, groupId, requestId }) {
  const cleanOrderId = String(orderId || '').trim();
  const cleanGroupId = String(groupId || '').trim();
  const cleanReqId = String(requestId || '').trim();

  if (!isNeonMainDocConfigured()) return null;

  if (cleanOrderId) {
    const direct = await getMainDocumentOrderByIdFromNeon(cleanOrderId).catch(() => null);
    if (direct) return direct;
  }
  const listRes = await fetchMainDocumentOrdersFromNeon().catch(() => ({ ok: false, orders: [] }));
  if (listRes.ok && Array.isArray(listRes.orders)) {
    const found = listRes.orders.find((o) =>
      doesOrderMatchEsignKeys(o, { orderId: cleanOrderId, groupId: cleanGroupId, requestId: cleanReqId })
    );
    if (found) return found;
  }
  return null;
}

export async function persistOrderInStorage(order) {
  if (!order || !order.id) return { ok: false, saved: false };
  if (!isNeonMainDocConfigured()) {
    return {
      ok: false,
      saved: false,
      storage: 'none',
      error: { message: 'DATABASE_URL (Neon PostgreSQL) is not configured.' }
    };
  }

  const cleanBase = cleanCipher(stripConsentFromOrderPayload(order.rawPayload || order));
  const fullPayloadObj = {
    ...(cleanBase && typeof cleanBase === 'object' && !Array.isArray(cleanBase) ? cleanBase : {}),
    ...(order.submissionKind ? { submissionKind: order.submissionKind } : {}),
    ...(order.subCategory ? { subCategory: order.subCategory } : {}),
    ...(order.stampData ? { stampData: order.stampData } : {}),
    ...(order.esignStatus ? { esignStatus: order.esignStatus } : {}),
    ...(order.dataHash !== undefined ? { dataHash: order.dataHash } : {}),
    ...(order.formatStatus !== undefined ? { formatStatus: order.formatStatus } : {}),
    ...(order.formatError !== undefined ? { formatError: order.formatError } : {}),
    ...(order.formatAttempts !== undefined ? { formatAttempts: order.formatAttempts } : {}),
    ...(order.formatNextRetryAt !== undefined ? { formatNextRetryAt: order.formatNextRetryAt } : {}),
    ...(order.formattedDoc !== undefined ? { formattedDoc: order.formattedDoc } : {}),
    ...(order.canonicalAttachments !== undefined ? { canonicalAttachments: order.canonicalAttachments } : {}),
    ...(order.canonicalEsign !== undefined ? { canonicalEsign: order.canonicalEsign } : {})
  };

  const fullFieldMap = {
    id: String(order.id),
    docket_id: order.rawPayload?.docketId || String(order.id),
    customer_name: order.clientName || 'Client',
    reference_code: order.referenceCode || String(order.id),
    client_name: order.clientName || 'Client',
    client_phone: order.clientPhone || '',
    client_email: order.clientEmail || '',
    form_type: order.formType || 'custom_document',
    form_name: order.formName || 'Legal Document',
    category: order.category || 'legal',
    state: order.state || 'Delhi',
    stamp_duty_value: Number(order.stampDutyValue || 0),
    status: order.status || 'decrypted',
    photo_url: order.photoUrl || null,
    media_urls: Array.isArray(order.mediaUrls) ? order.mediaUrls : [],
    structured_blocks:
      order.legalData?.structuredBlocks ||
      order.structuredBlocks ||
      order.rawPayload?.structuredBlocks ||
      null,
    legal_data: order.legalData || null,
    registration_data: order.registrationData || null,
    stamp_data: order.stampData || null,
    data_hash: order.dataHash ?? null,
    format_status: order.formatStatus ?? null,
    format_error: order.formatError ?? null,
    format_attempts: order.formatAttempts ?? 0,
    format_next_retry_at: order.formatNextRetryAt ?? null,
    formatted_doc: order.formattedDoc ?? null,
    canonical_attachments: order.canonicalAttachments ?? null,
    canonical_esign: order.canonicalEsign ?? null,
    raw_payload: fullPayloadObj,
    payload: fullPayloadObj,
    order_data: fullPayloadObj,
    data: fullPayloadObj,
    source: order.source || 'Website A',
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: order.updatedAt || new Date().toISOString()
  };

  const res = await upsertMainDocumentOrderToNeon(fullFieldMap);
  return { ok: Boolean(res.ok), saved: Boolean(res.ok), storage: 'Neon PostgreSQL', error: res.error };
}
