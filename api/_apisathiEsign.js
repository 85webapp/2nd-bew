/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Modular API Sathi Aadhaar e-Sign Integration Service
 * - Reads API key, endpoint URLs, and webhook secret exclusively from server process.env
 * - Never exposes secrets or raw customer PII in logs or error payloads
 * - Supports safe Test -> Live switching purely via environment variables
 */

import crypto from 'crypto';

const DEFAULT_ESIGN_CREATE_URL = 'https://apisathi.in/gw/v1/esign-create-v1';
const DEFAULT_ESIGN_STATUS_URL = 'https://apisathi.in/gw/v1/esign-status-v1';

// In-memory idempotent webhook cache (bounded LRU-style) backed by per-order persisted event IDs
const PROCESSED_WEBHOOK_EVENTS = new Map();
const MAX_CACHED_EVENTS = 2000;

export function getApiSathiConfig() {
  const apiKey = String(process.env.APISATHI_API_KEY || '').trim();
  const createUrl = String(process.env.APISATHI_ESIGN_CREATE_URL || '').trim() || DEFAULT_ESIGN_CREATE_URL;
  const statusUrl = String(process.env.APISATHI_ESIGN_STATUS_URL || '').trim() || DEFAULT_ESIGN_STATUS_URL;
  const webhookSecret = String(process.env.APISATHI_WEBHOOK_SECRET || '').trim();

  return {
    apiKey,
    createUrl,
    statusUrl,
    webhookSecret
  };
}

export function isValidHttpUrl(val) {
  if (typeof val !== 'string' || !val.trim()) return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeBase64Pdf(rawInput) {
  if (typeof rawInput !== 'string') return '';
  let trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) return '';
    trimmed = trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed.replace(/\s+/g, '');
}

export function sanitizeExternalErrorMessage(msg, secrets = []) {
  let clean = String(msg || 'API Sathi request failed').trim();
  for (const s of secrets) {
    if (s && s.length >= 6) {
      clean = clean.split(s).join('[REDACTED]');
    }
  }
  clean = clean.replace(/(?:test|live|sk|key|secret)_[A-Za-z0-9_-]{6,}/gi, '[REDACTED]');
  return clean.slice(0, 400);
}

export function normalizeSignersInput(signersInput, fallbackSigner) {
  const rawList = Array.isArray(signersInput) && signersInput.length > 0
    ? signersInput
    : (fallbackSigner ? [fallbackSigner] : []);

  const normalized = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const signerName = String(item.signer_name || item.name || item.fullName || '').trim();
    if (!signerName || /^(client|customer|n\/a|na|unknown|none|null|undefined)$/i.test(signerName)) {
      continue;
    }

    const email = String(item.signer_email || item.email || '').trim();
    const rawPhone = String(item.signer_mobile || item.phone || item.mobile || '').trim();
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const cleanPhone = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : '';
    const authType = String(item.signer_auth_type || 'AADHAAR').trim().toUpperCase() || 'AADHAAR';

    const entry = {
      signer_name: signerName,
      signer_auth_type: authType,
      ...(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { signer_email: email } : {}),
      ...(cleanPhone ? { signer_mobile: cleanPhone } : {})
    };
    normalized.push(entry);
  }

  return normalized;
}

export function buildApiSathiCreatePayload({ documentName, pdfBase64, signers }) {
  const cleanNameBase = String(documentName || 'Legal_Document.pdf')
    .replace(/[^a-zA-Z0-9._\-\s]/g, '_')
    .trim() || 'Legal_Document.pdf';
  const finalName = /\.pdf$/i.test(cleanNameBase) ? cleanNameBase : `${cleanNameBase}.pdf`;
  const cleanData = sanitizeBase64Pdf(pdfBase64);

  return {
    document: {
      name: finalName,
      data: cleanData
    },
    signers
  };
}

export function parseApiSathiCreateResponse(rawJson) {
  const root = rawJson && typeof rawJson === 'object' ? rawJson : {};
  const dataObj = root.data && typeof root.data === 'object' ? root.data : root;
  const resultObj = dataObj.result && typeof dataObj.result === 'object' ? dataObj.result : dataObj;

  const rawRequests = Array.isArray(resultObj.requests)
    ? resultObj.requests
    : Array.isArray(dataObj.requests)
      ? dataObj.requests
      : Array.isArray(root.requests)
        ? root.requests
        : [];

  const requests = rawRequests
    .filter((r) => r && typeof r === 'object')
    .map((r) => {
      const rawUrl = r.signing_url || r.signingUrl || r.sign_url || r.url || '';
      return {
        request_id: String(r.request_id || r.requestId || r.id || '').trim(),
        signer_name: r.signer_name || r.signerName || r.name || undefined,
        signer_email: r.signer_email || r.signerEmail || undefined,
        signer_mobile: r.signer_mobile || r.signerMobile || undefined,
        signing_url: isValidHttpUrl(rawUrl) ? String(rawUrl).trim() : '',
        status: String(r.status || 'SENT').trim(),
        signed_document_url: isValidHttpUrl(r.signed_document_url || r.signed_pdf_url || r.document_url || '')
          ? String(r.signed_document_url || r.signed_pdf_url || r.document_url).trim()
          : undefined
      };
    });

  const directSigningUrlCandidates = [
    requests[0]?.signing_url,
    resultObj.signing_url,
    resultObj.signingUrl,
    resultObj.sign_url,
    dataObj.signing_url,
    dataObj.signingUrl,
    root.signing_url,
    root.signingUrl
  ];
  const signingUrl = directSigningUrlCandidates.find((u) => isValidHttpUrl(u)) || '';

  const groupId = String(
    resultObj.group_id ||
      resultObj.groupId ||
      dataObj.group_id ||
      dataObj.groupId ||
      root.group_id ||
      root.groupId ||
      ''
  ).trim();

  const requestId = String(
    requests[0]?.request_id ||
      resultObj.request_id ||
      resultObj.requestId ||
      dataObj.request_id ||
      root.request_id ||
      ''
  ).trim();

  const rawStatus = String(
    resultObj.status || dataObj.status || root.status || requests[0]?.status || 'SENT'
  ).trim();

  return {
    group_id: groupId || undefined,
    request_id: requestId || undefined,
    signing_url: signingUrl || undefined,
    requests,
    rawStatus,
    normalizedStatus: normalizeEsignStatusString(rawStatus)
  };
}

export function normalizeEsignStatusString(statusVal) {
  const s = String(statusVal || '').trim().toLowerCase();
  if (!s) return 'sent';
  if (/completed|signed|success|verified/.test(s)) return 'completed';
  if (/expired/.test(s)) return 'expired';
  if (/fail|reject|cancel|declin|error/.test(s)) return 'failed';
  if (/pending|progress|initiated|waiting/.test(s)) return 'pending';
  return 'sent';
}

export async function createApiSathiEsignRequest({
  documentName,
  pdfBase64,
  signers,
  idempotencyKey
}) {
  const cfg = getApiSathiConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: 'e-Sign gateway key (APISATHI_API_KEY) is not configured on the server.'
    };
  }

  const cleanPdf = sanitizeBase64Pdf(pdfBase64);
  if (!cleanPdf || cleanPdf.length < 32) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Valid base64 PDF content is required for e-Sign.'
    };
  }

  if (!Array.isArray(signers) || signers.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: 'At least one signer with a valid name is required.'
    };
  }

  const reqIdempotencyKey = String(idempotencyKey || '').trim() || crypto.randomUUID();
  const payload = buildApiSathiCreatePayload({
    documentName,
    pdfBase64: cleanPdf,
    signers
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(cfg.createUrl, {
      method: 'POST',
      headers: {
        'X-API-Key': cfg.apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': reqIdempotencyKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const textBody = await response.text().catch(() => '');
    let parsedBody = null;
    if (textBody) {
      try {
        parsedBody = JSON.parse(textBody);
      } catch {
        parsedBody = null;
      }
    }

    if (!response.ok || (parsedBody && parsedBody.success === false)) {
      const upstreamMsg =
        parsedBody?.message ||
        parsedBody?.error?.message ||
        parsedBody?.error ||
        parsedBody?.detail ||
        `Upstream e-Sign gateway returned HTTP ${response.status}`;
      return {
        ok: false,
        statusCode: response.status >= 400 && response.status < 600 ? response.status : 502,
        error: sanitizeExternalErrorMessage(upstreamMsg, [cfg.apiKey, cfg.webhookSecret]),
        idempotencyKey: reqIdempotencyKey
      };
    }

    const parsed = parseApiSathiCreateResponse(parsedBody || {});
    if (!parsed.signing_url) {
      return {
        ok: false,
        statusCode: 502,
        error: 'e-Sign gateway did not return a signing_url.',
        idempotencyKey: reqIdempotencyKey
      };
    }

    return {
      ok: true,
      statusCode: 200,
      idempotencyKey: reqIdempotencyKey,
      ...parsed
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      statusCode: isAbort ? 504 : 502,
      error: sanitizeExternalErrorMessage(
        isAbort ? 'e-Sign gateway request timed out.' : err?.message || 'Network error reaching e-Sign gateway.',
        [cfg.apiKey, cfg.webhookSecret]
      ),
      idempotencyKey: reqIdempotencyKey
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchApiSathiEsignStatus(requestId) {
  const cfg = getApiSathiConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: 'e-Sign gateway key (APISATHI_API_KEY) is not configured on the server.'
    };
  }

  const cleanReqId = String(requestId || '').trim();
  if (!cleanReqId) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Signer request_id is required to check e-Sign status.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(cfg.statusUrl, {
      method: 'POST',
      headers: {
        'X-API-Key': cfg.apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID()
      },
      body: JSON.stringify({ request_id: cleanReqId }),
      signal: controller.signal
    });

    const textBody = await response.text().catch(() => '');
    let parsedBody = null;
    if (textBody) {
      try {
        parsedBody = JSON.parse(textBody);
      } catch {
        parsedBody = null;
      }
    }

    if (!response.ok || (parsedBody && parsedBody.success === false)) {
      const upstreamMsg =
        parsedBody?.message ||
        parsedBody?.error?.message ||
        parsedBody?.error ||
        parsedBody?.detail ||
        `Status check failed with HTTP ${response.status}`;
      return {
        ok: false,
        statusCode: response.status >= 400 && response.status < 600 ? response.status : 502,
        error: sanitizeExternalErrorMessage(upstreamMsg, [cfg.apiKey, cfg.webhookSecret])
      };
    }

    const root = parsedBody && typeof parsedBody === 'object' ? parsedBody : {};
    const dataObj = root.data && typeof root.data === 'object' ? root.data : root;
    const rawStatus = String(dataObj.status || root.status || '').trim();
    const signedPdfCandidates = [
      dataObj.signed_document_url,
      dataObj.signed_pdf_url,
      dataObj.signedDocumentUrl,
      dataObj.document_url,
      dataObj.pdf_url,
      root.signed_document_url,
      root.signed_pdf_url,
      root.document_url
    ];
    const signedPdfUrl = signedPdfCandidates.find((u) => isValidHttpUrl(u)) || undefined;

    return {
      ok: true,
      statusCode: 200,
      request_id: String(dataObj.request_id || root.request_id || cleanReqId).trim(),
      rawStatus: rawStatus || 'PENDING',
      normalizedStatus: normalizeEsignStatusString(rawStatus),
      signedPdfUrl,
      signingUrl: isValidHttpUrl(dataObj.signing_url || root.signing_url)
        ? String(dataObj.signing_url || root.signing_url).trim()
        : undefined
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      statusCode: isAbort ? 504 : 502,
      error: sanitizeExternalErrorMessage(
        isAbort ? 'e-Sign status request timed out.' : err?.message || 'Unable to query e-Sign status.',
        [cfg.apiKey, cfg.webhookSecret]
      )
    };
  } finally {
    clearTimeout(timer);
  }
}

export function verifyApiSathiWebhookSignature({
  rawBody,
  signatureHeader,
  timestampHeader,
  secret
}) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) {
    return { ok: true, verified: false, skipped: true };
  }

  const rawSig = String(signatureHeader || '').trim();
  const rawTs = String(timestampHeader || '').trim();
  if (!rawSig) {
    return { ok: false, verified: false, error: 'Missing X-ApiSathi-Signature header' };
  }
  if (!rawTs) {
    return { ok: false, verified: false, error: 'Missing X-ApiSathi-Timestamp header' };
  }

  const cleanedSig = rawSig.replace(/^(sha256=|v1=)/i, '').trim();
  const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody || {});
  const signedPayload = `${rawTs}.${bodyStr}`;

  const expectedHex = crypto.createHmac('sha256', cleanSecret).update(signedPayload, 'utf8').digest('hex');
  const expectedB64 = crypto.createHmac('sha256', cleanSecret).update(signedPayload, 'utf8').digest('base64');

  const incomingBuf = Buffer.from(cleanedSig, 'utf8');
  const candidates = [
    Buffer.from(expectedHex.toLowerCase(), 'utf8'),
    Buffer.from(expectedHex.toUpperCase(), 'utf8'),
    Buffer.from(expectedB64, 'utf8')
  ];

  for (const expectedBuf of candidates) {
    if (incomingBuf.length === expectedBuf.length && crypto.timingSafeEqual(incomingBuf, expectedBuf)) {
      return { ok: true, verified: true };
    }
  }

  return { ok: false, verified: false, error: 'Invalid webhook signature' };
}

export function markAndCheckWebhookEventMemory(eventId) {
  const cleanId = String(eventId || '').trim();
  if (!cleanId) return { duplicate: false };
  if (PROCESSED_WEBHOOK_EVENTS.has(cleanId)) {
    return { duplicate: true };
  }
  if (PROCESSED_WEBHOOK_EVENTS.size >= MAX_CACHED_EVENTS) {
    const oldestKey = PROCESSED_WEBHOOK_EVENTS.keys().next().value;
    if (oldestKey) PROCESSED_WEBHOOK_EVENTS.delete(oldestKey);
  }
  PROCESSED_WEBHOOK_EVENTS.set(cleanId, Date.now());
  return { duplicate: false };
}

export function applyEsignWebhookToOrder({ order, eventPayload }) {
  const payload = eventPayload && typeof eventPayload === 'object' ? eventPayload : {};
  const dataObj = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  const eventType = String(payload.event || payload.event_type || payload.type || dataObj.event || '').trim().toLowerCase();
  const eventId = String(payload.event_id || payload.eventId || payload.id || dataObj.event_id || '').trim();
  const reqId = String(dataObj.request_id || payload.request_id || '').trim();
  const rawStatus = String(dataObj.status || payload.status || eventType || '').trim();

  const existingIds = Array.isArray(order?.esignStatus?.processedEventIds)
    ? order.esignStatus.processedEventIds
    : [];
  if (eventId && existingIds.includes(eventId)) {
    return { duplicate: true, order };
  }

  const nowIso = new Date().toISOString();
  const isCompleted =
    eventType === 'esign.completed' ||
    normalizeEsignStatusString(rawStatus) === 'completed';
  const isExpired =
    eventType === 'esign.expired' ||
    /expired/i.test(rawStatus);
  const isFailed =
    !isCompleted &&
    (eventType === 'esign.failed' ||
      eventType === 'esign.rejected' ||
      normalizeEsignStatusString(rawStatus) === 'failed' ||
      isExpired);

  const signedPdfCandidates = [
    dataObj.signed_document_url,
    dataObj.signed_pdf_url,
    dataObj.signedDocumentUrl,
    dataObj.document_url,
    payload.signed_document_url,
    payload.signed_pdf_url
  ];
  const signedPdfUrl =
    signedPdfCandidates.find((u) => isValidHttpUrl(u)) ||
    order?.esignStatus?.signedPdfUrl;

  const prevRequests = Array.isArray(order?.esignStatus?.requests) ? order.esignStatus.requests : [];
  const updatedRequests = reqId
    ? prevRequests.map((r) =>
        r.request_id === reqId
          ? {
              ...r,
              status: rawStatus || (isCompleted ? 'COMPLETED' : isExpired ? 'EXPIRED' : 'FAILED'),
              ...(signedPdfUrl ? { signed_document_url: signedPdfUrl } : {})
            }
          : r
      )
    : prevRequests;

  const nextStatus = isCompleted
    ? 'completed'
    : isExpired
      ? 'expired'
      : isFailed
        ? 'failed'
        : order?.esignStatus?.status || 'sent';

  const nextProcessedEventIds = eventId
    ? [...existingIds.slice(-49), eventId]
    : existingIds;

  const reason = isFailed
    ? sanitizeExternalErrorMessage(
        dataObj.reason || dataObj.failure_reason || payload.reason || (isExpired ? 'Signing link expired' : 'e-Sign failed or declined')
      )
    : undefined;

  const updatedOrder = {
    ...order,
    status: isCompleted ? 'completed' : order.status,
    esignStatus: {
      ...(order.esignStatus || { provider: 'API Sathi Aadhaar e-Sign', party1Signed: false, party2Signed: false }),
      provider: order?.esignStatus?.provider || 'API Sathi Aadhaar e-Sign',
      status: nextStatus,
      rawStatus: rawStatus || nextStatus.toUpperCase(),
      ...(signedPdfUrl ? { signedPdfUrl } : {}),
      ...(updatedRequests.length > 0 ? { requests: updatedRequests } : {}),
      ...(isCompleted ? { completedAt: nowIso, party1Signed: true } : {}),
      ...(isFailed ? { failedAt: nowIso, failureReason: reason } : {}),
      lastCheckedAt: nowIso,
      processedEventIds: nextProcessedEventIds
    },
    updatedAt: nowIso
  };

  return { duplicate: false, order: updatedOrder, nextStatus, signedPdfUrl };
}
