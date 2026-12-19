/**
 * Vercel Serverless Function: /api/orders
 * File: api/orders.js
 *
 * Fetches & updates orders directly from Neon PostgreSQL (sole authoritative database).
 * Preserves all canonical fields (dataHash, formattedDoc, formatStatus, formatError,
 * formatAttempts, formatNextRetryAt, canonicalAttachments, canonicalEsign) across hard reloads.
 */

import {
  isNeonMainDocConfigured,
  fetchMainDocumentOrdersFromNeon,
  upsertMainDocumentOrderToNeon
} from './_neonMainDoc.js';
import { stripConsentFromOrderPayload } from './_consentProof.js';

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-hmac-secret, x-submission-signature, x-hmac-signature, website_secret_key');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const useNeonMainDb = isNeonMainDocConfigured();

  const setNoCacheHeaders = () => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  };

  const stripBackupBase64FromOrder = (ord) => {
    if (!ord || typeof ord !== 'object') return ord;
    const hasBackup = Boolean(ord.esignStatus?.signedPdfBackupBase64 || ord.esignStatus?.signedPdfArchivedUrl);
    const cleanEsign = ord.esignStatus
      ? (() => {
          const { signedPdfBackupBase64: _b64, ...restEs } = ord.esignStatus;
          return hasBackup && !restEs.signedPdfArchivedAt
            ? { ...restEs, signedPdfArchivedAt: restEs.completedAt || restEs.lastCheckedAt }
            : restEs;
        })()
      : ord.esignStatus;
    const cleanRaw =
      ord.rawPayload && typeof ord.rawPayload === 'object' && ord.rawPayload.esignStatus?.signedPdfBackupBase64
        ? {
            ...ord.rawPayload,
            esignStatus: (() => {
              const { signedPdfBackupBase64: _b64, ...restRawEs } = ord.rawPayload.esignStatus;
              return restRawEs;
            })()
          }
        : ord.rawPayload;
    return {
      ...ord,
      ...(cleanEsign !== undefined ? { esignStatus: cleanEsign } : {}),
      ...(cleanRaw !== undefined ? { rawPayload: cleanRaw } : {})
    };
  };

  if (req.method === 'GET') {
    setNoCacheHeaders();
    if (!useNeonMainDb) {
      return res.status(200).json({
        success: true,
        configured: false,
        storage: 'Neon PostgreSQL',
        count: 0,
        orders: [],
        warning: 'DATABASE_URL (Neon PostgreSQL) is not configured.'
      });
    }

    const neonRes = await fetchMainDocumentOrdersFromNeon();
    if (neonRes.ok) {
      const cleanOrders = neonRes.orders.map(stripBackupBase64FromOrder);
      return res.status(200).json({
        success: true,
        configured: true,
        storage: 'Neon PostgreSQL',
        count: cleanOrders.length,
        orders: cleanOrders
      });
    }

    console.warn('[GET /api/orders] Neon PostgreSQL read issue:', neonRes.error?.message || neonRes.error);
    return res.status(200).json({
      success: true,
      configured: Boolean(neonRes.configured ?? true),
      storage: 'Neon PostgreSQL',
      count: 0,
      orders: [],
      warning: neonRes.error?.message || 'Unable to query Neon PostgreSQL'
    });
  }

  if (req.method === 'PUT') {
    const incoming = req.body && typeof req.body === 'object' ? (req.body.order || req.body) : null;
    const orderId = req.query?.id || incoming?.id;

    if (!orderId || !incoming) {
      return res.status(400).json({ success: false, error: 'Order ID and payload are required' });
    }

    if (!useNeonMainDb) {
      return res.status(503).json({
        success: false,
        storage: 'Neon PostgreSQL',
        dbSaved: false,
        error: 'DATABASE_URL (Neon PostgreSQL) is not configured.'
      });
    }

    const cleanRawInput = (val) => {
      if (!val || typeof val !== 'object') return val;
      if (Array.isArray(val)) return val.map(cleanRawInput);
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        if (/^(encrypted_?payload|encrypted_?data|cipher_?text|cipher|enc_?key|raw_?input|hmac_?signature|signature)$/i.test(k)) continue;
        if (typeof v === 'string' && /^U2FsdGVk[A-Za-z0-9+/=_-]{12,}$/.test(v.trim())) continue;
        out[k] = cleanRawInput(v);
      }
      return out;
    };

    const rawBase = cleanRawInput(incoming.rawPayload || incoming);
    const sanitizedPayload = stripConsentFromOrderPayload({
      ...(rawBase && typeof rawBase === 'object' && !Array.isArray(rawBase) ? rawBase : {}),
      ...(incoming.submissionKind ? { submissionKind: incoming.submissionKind } : {}),
      ...(incoming.subCategory ? { subCategory: incoming.subCategory } : {}),
      ...(incoming.esignStatus ? { esignStatus: incoming.esignStatus } : {}),
      ...(incoming.dataHash !== undefined ? { dataHash: incoming.dataHash } : {}),
      ...(incoming.formatStatus !== undefined ? { formatStatus: incoming.formatStatus } : {}),
      ...(incoming.formatError !== undefined ? { formatError: incoming.formatError } : {}),
      ...(incoming.formatAttempts !== undefined ? { formatAttempts: incoming.formatAttempts } : {}),
      ...(incoming.formatNextRetryAt !== undefined ? { formatNextRetryAt: incoming.formatNextRetryAt } : {}),
      ...(incoming.formattedDoc !== undefined ? { formattedDoc: incoming.formattedDoc } : {}),
      ...(incoming.canonicalAttachments !== undefined ? { canonicalAttachments: incoming.canonicalAttachments } : {}),
      ...(incoming.canonicalEsign !== undefined ? { canonicalEsign: incoming.canonicalEsign } : {})
    });

    const structuredBlocks =
      incoming.legalData?.structuredBlocks ||
      sanitizedPayload?.structuredBlocks ||
      sanitizedPayload?.legalData?.structuredBlocks ||
      null;

    const fullFieldMap = {
      id: String(orderId),
      docket_id: incoming.docketId || String(orderId),
      customer_name: incoming.clientName,
      reference_code: incoming.referenceCode,
      client_name: incoming.clientName,
      client_phone: incoming.clientPhone,
      client_email: incoming.clientEmail || '',
      form_type: incoming.formType || 'custom_document',
      form_name: incoming.formName,
      category: incoming.category,
      state: incoming.state || 'Delhi',
      stamp_duty_value: Number(incoming.stampDutyValue || 0),
      status: incoming.status || 'decrypted',
      photo_url: incoming.photoUrl || null,
      media_urls: Array.isArray(incoming.mediaUrls) ? incoming.mediaUrls : [],
      structured_blocks: Array.isArray(structuredBlocks) ? structuredBlocks : null,
      legal_data: incoming.legalData || null,
      registration_data: incoming.registrationData || null,
      stamp_data: incoming.stampData || null,
      data_hash: incoming.dataHash !== undefined ? incoming.dataHash : null,
      format_status: incoming.formatStatus !== undefined ? incoming.formatStatus : null,
      format_error: incoming.formatError !== undefined ? incoming.formatError : null,
      format_attempts: incoming.formatAttempts !== undefined ? Number(incoming.formatAttempts) || 0 : 0,
      format_next_retry_at: incoming.formatNextRetryAt !== undefined ? incoming.formatNextRetryAt : null,
      formatted_doc: incoming.formattedDoc !== undefined ? incoming.formattedDoc : null,
      canonical_attachments: incoming.canonicalAttachments !== undefined ? incoming.canonicalAttachments : null,
      canonical_esign: incoming.canonicalEsign !== undefined ? incoming.canonicalEsign : null,
      raw_payload: sanitizedPayload,
      payload: sanitizedPayload,
      order_data: sanitizedPayload,
      data: sanitizedPayload,
      created_at: incoming.createdAt || new Date().toISOString(),
      updated_at: incoming.updatedAt || new Date().toISOString()
    };

    const result = await upsertMainDocumentOrderToNeon(fullFieldMap);
    return res.status(result.ok ? 200 : 500).json({
      success: Boolean(result.ok),
      storage: 'Neon PostgreSQL',
      order: cleanRawInput(incoming),
      dbSaved: Boolean(result.ok),
      dbError: result.ok ? null : (result.error || null)
    });
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
