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
  upsertMainDocumentOrderToNeon,
  deleteMainDocumentOrdersFromNeon
} from './_neonMainDoc.js';
import {
  stripConsentFromOrderPayload,
  deleteProofsFromNeonDb
} from './_consentProof.js';

function getActionFromReq(req) {
  if (req.query?.action) return String(req.query.action).trim().toLowerCase();
  try {
    return String(new URL(req.url || '/', 'http://localhost').searchParams.get('action') || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

function getPathnameFromReq(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    return String(req.url || '').split('?')[0];
  }
}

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
  const action = getActionFromReq(req);
  const pathname = getPathnameFromReq(req);

  // Merged route: POST /api/orders/delete (rewritten to /api/orders?action=delete)
  if (action === 'delete' || /\/orders\/delete\/?$/i.test(pathname)) {
    if (req.method !== 'POST') {
      return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed. Use POST.` });
    }

    try {
      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = {};
        }
      }
      const {
        mode,
        ids,
        matchIds,
        confirmStep1,
        confirmStep2,
        deleteProofsAlso = true
      } = body && typeof body === 'object' ? body : {};

      if (mode !== 'all' && mode !== 'selected') {
        return res.status(400).json({
          success: false,
          error: 'Invalid deletion mode. Expected "all" or "selected".'
        });
      }

      if (confirmStep1 !== true || confirmStep2 !== true) {
        return res.status(400).json({
          success: false,
          error: 'Two-step confirmation is required before permanently deleting stored rows.'
        });
      }

      const cleanIdList = (arr) =>
        Array.isArray(arr)
          ? Array.from(new Set(arr.map((id) => String(id || '').trim()).filter((s) => s.length > 0 && s.length <= 200))).slice(0, 400)
          : [];

      const sanitizedIds = cleanIdList(ids);
      const sanitizedMatchIds = Array.from(new Set([...sanitizedIds, ...cleanIdList(matchIds)])).slice(0, 400);

      if (mode === 'selected' && sanitizedMatchIds.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'At least one record ID is required for selected deletion.'
        });
      }

      const [mainSettled, proofSettled] = await Promise.all([
        useNeonMainDb
          ? deleteMainDocumentOrdersFromNeon({ mode, ids: sanitizedMatchIds })
              .then((v) => ({ status: 'fulfilled', value: v }))
              .catch((reason) => ({ status: 'rejected', reason }))
          : Promise.resolve({
              status: 'fulfilled',
              value: { ok: false, configured: false, deletedCount: 0, error: { message: 'DATABASE_URL (Neon PostgreSQL) is not configured.' } }
            }),
        deleteProofsAlso !== false
          ? deleteProofsFromNeonDb({ mode, ids: sanitizedMatchIds })
              .then((v) => ({ status: 'fulfilled', value: v }))
              .catch((reason) => ({ status: 'rejected', reason }))
          : Promise.resolve({ status: 'fulfilled', value: { ok: true, configured: false, deletedCount: 0, skipped: true } })
      ]);

      const mainRes =
        mainSettled.status === 'fulfilled'
          ? mainSettled.value
          : { ok: false, configured: true, deletedCount: 0, error: { message: mainSettled.reason?.message || 'Neon delete failed' } };

      const proofRes =
        proofSettled.status === 'fulfilled'
          ? proofSettled.value
          : { ok: false, configured: true, deletedCount: 0, error: { message: proofSettled.reason?.message || 'Proof delete failed' } };

      const primaryConfigured = Boolean(mainRes.configured);
      const primaryDeleted = primaryConfigured ? Boolean(mainRes.ok) : true;
      const deletedOrdersCount = Number(mainRes.deletedCount || 0);

      const dbLabel = useNeonMainDb ? 'Neon PostgreSQL (DATABASE_URL)' : 'Local Memory Store';
      const proofDbLabel = 'Neon PostgreSQL (PROOF_DATABASE_URL)';
      const warnings = [];

      let primaryError = null;
      if (primaryConfigured && !primaryDeleted) {
        const msg = mainRes.error?.message || 'Delete failed';
        warnings.push(`${dbLabel}: ${msg}`);
        primaryError = mainRes.error || { message: msg };
      }
      if (proofRes.configured && !proofRes.ok && proofRes.error?.message) {
        warnings.push(`${proofDbLabel}: ${proofRes.error.message}`);
      }

      return res.status(200).json({
        success: (!primaryConfigured || primaryDeleted) && (!proofRes.configured || deleteProofsAlso === false || Boolean(proofRes.ok)),
        mode,
        mainDbBackend: dbLabel,
        proofDbBackend: proofDbLabel,
        deletedOrdersCount,
        deletedProofsCount: proofRes.deletedCount || 0,
        primaryDeleted,
        primaryConfigured,
        proofDeleted: Boolean(proofRes.ok),
        proofConfigured: Boolean(proofRes.configured),
        warnings,
        primaryError,
        proofError: proofRes.ok ? null : (proofRes.error || null)
      });
    } catch (err) {
      console.error('API Error in /api/orders/delete:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to delete records from database'
      });
    }
  }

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
