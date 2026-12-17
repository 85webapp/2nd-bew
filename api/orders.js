/**
 * Vercel Serverless Function: /api/orders
 * File: api/orders.js
 *
 * Fetches & updates orders on Vercel deployment directly from Primary Supabase,
 * mapping both structured columns and flexible JSONB `payload` / `order_data` / `raw_payload` columns,
 * while gracefully handling ENOTFOUND / unreachable DB errors.
 */

import {
  resolvePrimarySupabaseCandidates,
  safeSupabaseFetch,
  insertIntoPrimarySupabaseOrders
} from './_primarySupabase.js';
import {
  isNeonMainDocConfigured,
  fetchMainDocumentOrdersFromNeon,
  upsertMainDocumentOrderToNeon
} from './_neonMainDoc.js';
import { stripConsentFromOrderPayload } from './_consentProof.js';
import { classifyOrderCategoryAndSubCategory, classifySubmissionKind } from './_orderClassification.js';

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
  const { candidates } = resolvePrimarySupabaseCandidates();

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
    if (useNeonMainDb) {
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

    if (candidates.length === 0) {
      return res.status(200).json({
        success: true,
        configured: false,
        count: 0,
        orders: []
      });
    }

    let lastWarning = null;

    for (const { cleanUrl, key } of candidates) {
      const fetchWrap = await safeSupabaseFetch(
        `${cleanUrl}/rest/v1/orders?select=*&order=created_at.desc`,
        {
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`
          }
        }
      );

      if (!fetchWrap.ok) {
        lastWarning = fetchWrap.network?.message || `Unable to reach ${cleanUrl}`;
        console.warn(`[GET /api/orders] Host ${cleanUrl} unreachable: ${lastWarning}`);
        continue;
      }

      const resp = fetchWrap.response;
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.error('SUPABASE GET /api/orders ERROR:', errText);
        lastWarning = errText || `HTTP ${resp.status}`;
        continue;
      }

      const safeJson = (val) => {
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

      const cleanCipher = (val) => {
        if (!val || typeof val !== 'object') return val;
        if (Array.isArray(val)) return val.map(cleanCipher);
        const out = {};
        for (const [k, v] of Object.entries(val)) {
          if (/^(encrypted_?payload|encrypted_?data|cipher_?text|cipher|enc_?key|raw_?input|hmac_?signature|signature)$/i.test(k)) continue;
          if (typeof v === 'string' && /^U2FsdGVk[A-Za-z0-9+/=_-]{12,}$/.test(v.trim())) continue;
          out[k] = cleanCipher(v);
        }
        return out;
      };

      const data = await resp.json().catch(() => []);
      const orders = (Array.isArray(data) ? data : []).map((r) => {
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
        const p = (pClean && typeof pClean === 'object' && !Array.isArray(pClean)) ? pClean : {};
        const rLegal = cleanCipher(safeJson(r.legal_data));
        const pLegal = safeJson(p.legalData);
        const rReg = cleanCipher(safeJson(r.registration_data));
        const pReg = safeJson(p.registrationData);
        const rStamp = safeJson(r.stamp_data);
        const pStamp = safeJson(p.stampData);
        const rMedia = safeJson(r.media_urls);
        const pMedia = safeJson(p.mediaUrls);

        const resolvedId = r.docket_id || p.id || p.orderId || r.reference_code || r.id;
        const resolvedClientName = String(r.client_name || r.customer_name || p.clientName || p.party1?.fullName || p.firstParty || 'Client');
        const resolvedFormName = String(r.form_name || r.doc_type || p.formName || p.docType || p.documentTitle || p.serviceName || p.serviceTitle || pLegal?.documentTitle || 'Legal Document');
        const resolvedState = String(r.state || rLegal?.state || p.state || pLegal?.state || 'Delhi');

        const baseLegalData = rLegal || pLegal || (p.party1 || p.party2 || p.clauses || p.structuredBlocks ? {
          documentType: p.formType || p.documentType || 'custom_document',
          documentTitle: resolvedFormName,
          stampDutyAmount: Number(r.stamp_duty_value ?? p.stampDutyAmount ?? p.stampDutyValue ?? 500),
          state: resolvedState,
          executionDate: p.executionDate || new Date().toISOString().split('T')[0],
          executionPlace: p.executionPlace || resolvedState,
          party1: safeJson(p.party1) || { fullName: resolvedClientName, phone: String(r.client_phone || p.clientPhone || ''), email: String(r.client_email || p.clientEmail || ''), address: '' },
          party2: safeJson(p.party2) || undefined,
          propertyDetails: safeJson(p.propertyDetails) || undefined,
          clauses: safeJson(p.clauses) || p.clauses,
          witnesses: safeJson(p.witnesses) || p.witnesses,
          structuredBlocks: p.structuredBlocks || p.documentSections?.['Main Document']?.structuredBlocks
        } : null);

        const resolvedLegalData = baseLegalData
          ? {
              ...baseLegalData,
              ...(Array.isArray(p.structuredBlocks) && !baseLegalData.structuredBlocks
                ? { structuredBlocks: p.structuredBlocks }
                : {})
            }
          : null;

        const rawCat = r.category === 'registration' || (!r.category && p.category === 'registration') ? 'registration' : (rReg || pReg ? 'registration' : undefined);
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
          mediaUrls: Array.isArray(rMedia) ? rMedia : (Array.isArray(pMedia) ? pMedia : []),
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
      });

      return res.status(200).json({ success: true, configured: true, count: orders.length, orders });
    }

    return res.status(200).json({
      success: true,
      configured: true,
      count: 0,
      orders: [],
      warning: lastWarning || 'Primary Supabase unreachable'
    });
  }

  if (req.method === 'PUT') {
    const incoming = req.body && typeof req.body === 'object' ? (req.body.order || req.body) : null;
    const orderId = req.query?.id || incoming?.id;

    if (!orderId || !incoming) {
      return res.status(400).json({ success: false, error: 'Order ID and payload are required' });
    }

    if (!useNeonMainDb && candidates.length === 0) {
      return res.status(200).json({ success: true, order: incoming, supabaseSaved: false });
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
      ...(incoming.esignStatus ? { esignStatus: incoming.esignStatus } : {})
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
      raw_payload: sanitizedPayload,
      payload: sanitizedPayload,
      order_data: sanitizedPayload,
      data: sanitizedPayload,
      created_at: incoming.createdAt || new Date().toISOString(),
      updated_at: incoming.updatedAt || new Date().toISOString()
    };

    const result = useNeonMainDb
      ? await upsertMainDocumentOrderToNeon(fullFieldMap)
      : await insertIntoPrimarySupabaseOrders(fullFieldMap, fullFieldMap);
    return res.status(200).json({
      success: true,
      storage: useNeonMainDb ? 'Neon PostgreSQL' : 'Primary Supabase',
      order: cleanRawInput(incoming),
      supabaseSaved: Boolean(result.ok),
      supabaseError: result.ok ? null : (result.error || null)
    });
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
