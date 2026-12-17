/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Main-Document Order Lookup & Persistence Helper for Vercel Serverless Functions.
 * Underscore prefix keeps this module private (not exposed as a public HTTP route).
 */

import {
  isNeonMainDocConfigured,
  getMainDocumentOrderByIdFromNeon,
  fetchMainDocumentOrdersFromNeon,
  upsertMainDocumentOrderToNeon
} from './_neonMainDoc.js';
import {
  resolvePrimarySupabaseCandidates,
  safeSupabaseFetch,
  insertIntoPrimarySupabaseOrders
} from './_primarySupabase.js';
import { stripConsentFromOrderPayload } from './_consentProof.js';
import { classifyOrderCategoryAndSubCategory, classifySubmissionKind } from './_orderClassification.js';

function safeJson(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
  }
  return null;
}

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

function mapSupabaseRowToOrder(r) {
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

  const pClean = cleanCipher(stripConsentFromOrderPayload(pRaw));
  const p = pClean && typeof pClean === 'object' && !Array.isArray(pClean) ? pClean : {};
  const rLegal = cleanCipher(safeJson(r.legal_data));
  const pLegal = safeJson(p.legalData);
  const rReg = cleanCipher(safeJson(r.registration_data));
  const pReg = safeJson(p.registrationData);
  const rStamp = safeJson(r.stamp_data);
  const pStamp = safeJson(p.stampData);
  const rMedia = safeJson(r.media_urls);
  const pMedia = safeJson(p.mediaUrls);

  const resolvedId = r.docket_id || p.id || p.orderId || r.reference_code || r.id;
  const resolvedClientName = String(
    r.client_name || r.customer_name || p.clientName || p.party1?.fullName || p.firstParty || 'Client'
  );
  const resolvedFormName = String(
    r.form_name ||
      r.doc_type ||
      p.formName ||
      p.docType ||
      p.documentTitle ||
      p.serviceName ||
      p.serviceTitle ||
      pLegal?.documentTitle ||
      'Legal Document'
  );
  const resolvedState = String(r.state || rLegal?.state || p.state || pLegal?.state || 'Delhi');

  const resolvedLegalData = rLegal || pLegal || null;
  const rawCat =
    r.category === 'registration' || (!r.category && p.category === 'registration')
      ? 'registration'
      : rReg || pReg
        ? 'registration'
        : undefined;

  const { category: classifiedCat, subCategory: classifiedSub } = classifyOrderCategoryAndSubCategory({
    category: rawCat,
    subCategory: p.subCategory,
    formName: resolvedFormName,
    formType: r.form_type || p.formType,
    legalData: resolvedLegalData,
    registrationData: rReg || pReg || null,
    rawPayload: p
  });

  const mappedOrder = {
    id: String(resolvedId),
    referenceCode: String(r.reference_code || r.docket_id || p.referenceCode || resolvedId),
    clientName: resolvedClientName,
    clientPhone: String(r.client_phone || p.clientPhone || p.party1?.phone || ''),
    clientEmail: String(r.client_email || p.clientEmail || p.party1?.email || ''),
    formType: String(r.form_type || p.formType || 'custom_document'),
    formName: resolvedFormName,
    category: classifiedCat,
    legalGroup: p.legalGroup,
    subCategory: classifiedSub || p.subCategory,
    stampDutyPaidBy: p.stampDutyPaidBy || p.stamp_duty_paid_by,
    state: resolvedState,
    stampDutyValue: Number(r.stamp_duty_value ?? p.stampDutyValue ?? p.stampDutyAmount ?? 0),
    status: r.status || p.status || 'received',
    legalData: resolvedLegalData,
    registrationData: rReg || pReg || null,
    stampData: rStamp || pStamp || null,
    esignStatus: p.esignStatus || undefined,
    photoUrl: r.photo_url || p.photoUrl || null,
    mediaUrls: Array.isArray(rMedia) ? rMedia : Array.isArray(pMedia) ? pMedia : [],
    uploadedFiles: Array.isArray(p.uploadedFiles) ? p.uploadedFiles : [],
    rawPayload: Object.keys(p).length > 0 ? p : cleanCipher(stripConsentFromOrderPayload(r)),
    createdAt: r.created_at || p.createdAt || new Date().toISOString(),
    updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
    source: r.source || p.source || 'Website A',
    signatureVerified: Boolean(p.hmacVerified ?? true)
  };
  mappedOrder.submissionKind = classifySubmissionKind({
    ...mappedOrder,
    submissionKind: p.submissionKind
  });
  return mappedOrder;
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

  if (isNeonMainDocConfigured()) {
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

  const { candidates } = resolvePrimarySupabaseCandidates();
  for (const { cleanUrl, key } of candidates) {
    const fetchWrap = await safeSupabaseFetch(
      `${cleanUrl}/rest/v1/orders?select=*&order=created_at.desc&limit=300`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`
        }
      }
    );
    if (!fetchWrap.ok || !fetchWrap.response.ok) continue;
    const rows = await fetchWrap.response.json().catch(() => []);
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const mapped = mapSupabaseRowToOrder(row);
      if (doesOrderMatchEsignKeys(mapped, { orderId: cleanOrderId, groupId: cleanGroupId, requestId: cleanReqId })) {
        return mapped;
      }
    }
  }
  return null;
}

export async function persistOrderInStorage(order) {
  if (!order || !order.id) return { ok: false, saved: false };

  const cleanBase = cleanCipher(stripConsentFromOrderPayload(order.rawPayload || order));
  const fullPayloadObj = {
    ...(cleanBase && typeof cleanBase === 'object' && !Array.isArray(cleanBase) ? cleanBase : {}),
    ...(order.submissionKind ? { submissionKind: order.submissionKind } : {}),
    ...(order.subCategory ? { subCategory: order.subCategory } : {}),
    ...(order.stampData ? { stampData: order.stampData } : {}),
    ...(order.esignStatus ? { esignStatus: order.esignStatus } : {})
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
    raw_payload: fullPayloadObj,
    payload: fullPayloadObj,
    order_data: fullPayloadObj,
    data: fullPayloadObj,
    source: order.source || 'Website A',
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: order.updatedAt || new Date().toISOString()
  };

  if (isNeonMainDocConfigured()) {
    const res = await upsertMainDocumentOrderToNeon(fullFieldMap);
    return { ok: Boolean(res.ok), saved: Boolean(res.ok), storage: 'Neon PostgreSQL', error: res.error };
  }

  const { candidates } = resolvePrimarySupabaseCandidates();
  if (candidates.length === 0) {
    return { ok: false, saved: false, storage: 'none' };
  }

  const res = await insertIntoPrimarySupabaseOrders(fullFieldMap, fullFieldMap);
  return { ok: Boolean(res.ok), saved: Boolean(res.ok), storage: 'Primary Supabase', error: res.error };
}
