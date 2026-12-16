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

const DEFAULT_ESIGN_CREATE_URL = 'https://apisathi.in/gw/v1/esign-create-v1/';
const DEFAULT_ESIGN_STATUS_URL = 'https://apisathi.in/gw/v1/esign-status-v1/';

// In-memory idempotent webhook cache (bounded LRU-style) backed by per-order persisted event IDs
const PROCESSED_WEBHOOK_EVENTS = new Map();
const MAX_CACHED_EVENTS = 2000;

function ensureTrailingSlashForApiSathiUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (/apisathi\.in$/i.test(parsed.hostname) && !parsed.pathname.endsWith('/')) {
      parsed.pathname = `${parsed.pathname}/`;
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return clean;
  }
}

export function getApiSathiConfig() {
  const apiKey = String(process.env.APISATHI_API_KEY || '').trim();
  const createUrl =
    ensureTrailingSlashForApiSathiUrl(process.env.APISATHI_ESIGN_CREATE_URL) || DEFAULT_ESIGN_CREATE_URL;
  const statusUrl =
    ensureTrailingSlashForApiSathiUrl(process.env.APISATHI_ESIGN_STATUS_URL) || DEFAULT_ESIGN_STATUS_URL;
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
  return clean.slice(0, 600);
}

export function formatPhoneWithCountryCode(rawPhone) {
  const raw = String(rawPhone || '').trim();
  if (!raw) return '';
  if (raw.startsWith('+')) {
    const digits = raw.slice(1).replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15 && !digits.startsWith('0')) {
      return `+${digits}`;
    }
    return '';
  }
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly.length === 10) {
    return `+91${digitsOnly}`;
  }
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    return `+91${digitsOnly.slice(1)}`;
  }
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    return `+${digitsOnly}`;
  }
  if (digitsOnly.length >= 11 && digitsOnly.length <= 15 && !digitsOnly.startsWith('0')) {
    return `+${digitsOnly}`;
  }
  return '';
}

export function countPdfPagesFromBase64(cleanPdfBase64) {
  try {
    const buf = Buffer.from(String(cleanPdfBase64 || ''), 'base64');
    if (!buf || buf.length < 16) return 1;
    const latin = buf.toString('latin1');
    const matches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
    const count = Array.isArray(matches) ? matches.length : 1;
    return Math.max(1, Math.min(500, count || 1));
  } catch {
    return 1;
  }
}

export function extractApiSathiErrorInfo(parsedBody, httpStatus, secrets = []) {
  const errObj = parsedBody?.error && typeof parsedBody.error === 'object' ? parsedBody.error : null;
  const codeRaw = errObj?.code || parsedBody?.code || '';
  const errorCode = codeRaw ? sanitizeExternalErrorMessage(String(codeRaw), secrets).slice(0, 80) : undefined;

  const baseMessageRaw =
    errObj?.message ||
    parsedBody?.message ||
    (typeof parsedBody?.error === 'string' ? parsedBody.error : '') ||
    parsedBody?.detail ||
    `Upstream e-Sign gateway returned HTTP ${httpStatus}`;
  const baseMessage = sanitizeExternalErrorMessage(baseMessageRaw, secrets);

  const rawDetails =
    errObj?.details ??
    parsedBody?.details ??
    errObj?.errors ??
    parsedBody?.errors ??
    null;

  const validationDetails = [];
  if (Array.isArray(rawDetails)) {
    for (const item of rawDetails.slice(0, 20)) {
      if (typeof item === 'string' && item.trim()) {
        validationDetails.push({
          message: sanitizeExternalErrorMessage(item, secrets)
        });
      } else if (item && typeof item === 'object') {
        const rawPath = item.path || item.field || item.param || (Array.isArray(item.loc) ? item.loc.join('.') : item.loc) || '';
        const cleanPath = rawPath ? sanitizeExternalErrorMessage(String(rawPath), secrets).slice(0, 120) : undefined;
        const rawMsg = item.message || item.msg || item.error || item.detail || JSON.stringify(item);
        const cleanMsg = sanitizeExternalErrorMessage(String(rawMsg), secrets);
        validationDetails.push({
          ...(cleanPath ? { path: cleanPath } : {}),
          message: cleanMsg
        });
      }
    }
  } else if (rawDetails && typeof rawDetails === 'object') {
    for (const [k, v] of Object.entries(rawDetails).slice(0, 20)) {
      validationDetails.push({
        path: sanitizeExternalErrorMessage(String(k), secrets).slice(0, 120),
        message: sanitizeExternalErrorMessage(typeof v === 'string' ? v : JSON.stringify(v), secrets)
      });
    }
  }

  const detailsSummary = validationDetails
    .slice(0, 5)
    .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
    .join('; ');

  const combinedMessage = detailsSummary && !baseMessage.includes(detailsSummary)
    ? `${baseMessage} (${detailsSummary})`
    : baseMessage;

  return {
    errorCode,
    baseMessage,
    combinedMessage: sanitizeExternalErrorMessage(combinedMessage, secrets),
    validationDetails
  };
}

function normalizeSingleSignCoordinates(rawCoords, signerIndex, defaultPageNum) {
  if (Array.isArray(rawCoords) && rawCoords.length > 0) {
    const valid = rawCoords
      .filter((c) => c && typeof c === 'object')
      .map((c) => {
        const x = Number(c.x_coord ?? c.x);
        const y = Number(c.y_coord ?? c.y);
        const page = Math.max(1, Math.round(Number(c.page_num ?? c.page ?? defaultPageNum) || 1));
        return {
          x_coord: Number.isFinite(x) ? x : (signerIndex % 2 === 0 ? 80 : 340),
          y_coord: Number.isFinite(y) ? y : 100,
          page_num: page
        };
      });
    if (valid.length > 0) return valid;
  }

  // Default non-overlapping bottom signature block coordinates on target PDF page
  const col = signerIndex % 2;
  const row = Math.floor(signerIndex / 2);
  return [
    {
      x_coord: col === 0 ? 80 : 340,
      y_coord: Math.max(60, 100 + row * 90),
      page_num: Math.max(1, Math.round(Number(defaultPageNum) || 1))
    }
  ];
}

export function normalizeSignersInput(signersInput, fallbackSigner, options = {}) {
  const rawList = Array.isArray(signersInput) && signersInput.length > 0
    ? signersInput
    : (fallbackSigner ? [fallbackSigner] : []);

  const defaultPageNum = Math.max(1, Math.round(Number(options.defaultPageNum) || 1));
  const defaultCity = String(options.defaultCity || '').trim().slice(0, 80);
  const defaultPurpose = String(options.defaultPurpose || '').trim().slice(0, 100);

  const normalized = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const signerName = String(item.signer_name || item.name || item.fullName || '').trim();
    if (!signerName || /^(client|customer|n\/a|na|unknown|none|null|undefined)$/i.test(signerName)) {
      continue;
    }

    const email = String(item.signer_email || item.email || '').trim();
    const rawPhone = String(
      item.signer_phone_number || item.signerPhoneNumber || item.signer_mobile || item.phone || item.mobile || ''
    ).trim();
    const formattedPhone = formatPhoneWithCountryCode(rawPhone);

    const rawAuth = String(item.signer_auth_type || 'AADHAAR').trim().toUpperCase();
    const authType = ['AADHAAR', 'WHATSAPP', 'AUTO_DSC'].includes(rawAuth) ? rawAuth : 'AADHAAR';

    const city = String(item.signer_city || item.city || defaultCity || '').trim().slice(0, 80);
    const purpose = String(item.signer_purpose || item.purpose || defaultPurpose || '').trim().slice(0, 100);
    const signCoordinates = normalizeSingleSignCoordinates(
      item.sign_coordinates || item.signCoordinates,
      normalized.length,
      defaultPageNum
    );

    const entry = {
      signer_name: signerName,
      signer_email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '',
      signer_phone_number: formattedPhone,
      signer_auth_type: authType,
      sign_coordinates: signCoordinates,
      ...(city ? { signer_city: city } : {}),
      ...(purpose ? { signer_purpose: purpose } : {})
    };
    normalized.push(entry);
  }

  return normalized;
}

export function validateApiSathiSigners(signers) {
  if (!Array.isArray(signers) || signers.length === 0) {
    return {
      ok: false,
      errorCode: 'SIGNER_VALIDATION_ERROR',
      error: 'At least one signer with a valid full name is required.',
      validationDetails: [{ path: '/signers', message: 'At least one signer with a valid full name is required.' }]
    };
  }

  const validationDetails = [];
  signers.forEach((s, idx) => {
    const label = s?.signer_name ? `"${s.signer_name}"` : `Signer ${idx + 1}`;
    if (!s?.signer_name) {
      validationDetails.push({
        path: `/signers/${idx}/signer_name`,
        message: `Signer ${idx + 1} full name (signer_name) is required.`
      });
    }
    if (!s?.signer_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.signer_email)) {
      validationDetails.push({
        path: `/signers/${idx}/signer_email`,
        message: `Valid email (signer_email) is required for ${label} — update email in Edit tab before sending.`
      });
    }
    if (!s?.signer_phone_number || !/^\+[1-9]\d{7,14}$/.test(s.signer_phone_number)) {
      validationDetails.push({
        path: `/signers/${idx}/signer_phone_number`,
        message: `Valid mobile number with country code (e.g. +919876543210) is required for ${label} — update phone in Edit tab before sending.`
      });
    }
    if (!['AADHAAR', 'WHATSAPP', 'AUTO_DSC'].includes(String(s?.signer_auth_type || ''))) {
      validationDetails.push({
        path: `/signers/${idx}/signer_auth_type`,
        message: `signer_auth_type must be one of AADHAAR, WHATSAPP, AUTO_DSC.`
      });
    }
    if (!Array.isArray(s?.sign_coordinates) || s.sign_coordinates.length === 0) {
      validationDetails.push({
        path: `/signers/${idx}/sign_coordinates`,
        message: `sign_coordinates ([{ x_coord, y_coord, page_num }]) is required for ${label}.`
      });
    }
  });

  if (validationDetails.length > 0) {
    const summary = validationDetails.map((d) => `${d.path}: ${d.message}`).join('; ');
    return {
      ok: false,
      errorCode: 'SIGNER_VALIDATION_ERROR',
      error: `e-Sign signer validation failed (${summary})`,
      validationDetails
    };
  }

  return { ok: true };
}

export function buildApiSathiCreatePayload({ documentName, pdfBase64, signers, defaultPageNum = 1 }) {
  const cleanNameBase = String(documentName || 'Legal_Document.pdf')
    .replace(/[^a-zA-Z0-9._\-\s]/g, '_')
    .trim() || 'Legal_Document.pdf';
  const finalName = /\.pdf$/i.test(cleanNameBase) ? cleanNameBase : `${cleanNameBase}.pdf`;
  const cleanData = sanitizeBase64Pdf(pdfBase64);

  const sanitizedSigners = (Array.isArray(signers) ? signers : []).map((s, idx) => ({
    signer_name: String(s.signer_name || '').trim(),
    signer_email: String(s.signer_email || '').trim(),
    signer_phone_number: String(s.signer_phone_number || '').trim(),
    signer_auth_type: ['AADHAAR', 'WHATSAPP', 'AUTO_DSC'].includes(String(s.signer_auth_type || '').toUpperCase())
      ? String(s.signer_auth_type).toUpperCase()
      : 'AADHAAR',
    sign_coordinates: normalizeSingleSignCoordinates(s.sign_coordinates, idx, defaultPageNum),
    ...(s.signer_city ? { signer_city: String(s.signer_city).trim().slice(0, 80) } : {}),
    ...(s.signer_purpose ? { signer_purpose: String(s.signer_purpose).trim().slice(0, 100) } : {})
  }));

  return {
    document: {
      name: finalName,
      data: cleanData
    },
    signers: sanitizedSigners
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
      const phoneVal =
        r.signer_phone_number || r.signerPhoneNumber || r.signer_mobile || r.signerMobile || undefined;
      return {
        request_id: String(r.request_id || r.requestId || r.id || '').trim(),
        signer_name: r.signer_name || r.signerName || r.name || undefined,
        signer_email: r.signer_email || r.signerEmail || undefined,
        signer_phone_number: phoneVal,
        signer_mobile: phoneVal,
        signing_url: isValidHttpUrl(rawUrl) ? String(rawUrl).trim() : '',
        status: String(r.status || r.invitation_status || 'SENT').trim(),
        signed_document_url: isValidHttpUrl(
          r.signed_url || r.signed_document_url || r.signed_pdf_url || r.document_url || ''
        )
          ? String(r.signed_url || r.signed_document_url || r.signed_pdf_url || r.document_url).trim()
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
  if (/pending|progress|initiated|waiting|gateway_opened|paused/.test(s)) return 'pending';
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
      errorCode: 'MISSING_API_KEY',
      error: 'e-Sign gateway key (APISATHI_API_KEY) is not configured on the server.'
    };
  }

  const cleanPdf = sanitizeBase64Pdf(pdfBase64);
  if (!cleanPdf || cleanPdf.length < 32) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: 'INVALID_PDF',
      error: 'Valid base64 PDF content is required for e-Sign.'
    };
  }

  const defaultPageNum = countPdfPagesFromBase64(cleanPdf);
  const normalizedForCheck = normalizeSignersInput(signers, null, { defaultPageNum });
  const validation = validateApiSathiSigners(normalizedForCheck);
  if (!validation.ok) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: validation.errorCode,
      error: validation.error,
      validationDetails: validation.validationDetails
    };
  }

  const reqIdempotencyKey = String(idempotencyKey || '').trim() || crypto.randomUUID();
  const payload = buildApiSathiCreatePayload({
    documentName,
    pdfBase64: cleanPdf,
    signers: normalizedForCheck,
    defaultPageNum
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
      const errInfo = extractApiSathiErrorInfo(parsedBody, response.status, [cfg.apiKey, cfg.webhookSecret]);
      return {
        ok: false,
        statusCode: response.status >= 400 && response.status < 600 ? response.status : 502,
        errorCode: errInfo.errorCode,
        error: errInfo.combinedMessage,
        validationDetails: errInfo.validationDetails,
        idempotencyKey: reqIdempotencyKey
      };
    }

    const parsed = parseApiSathiCreateResponse(parsedBody || {});
    if (!parsed.signing_url) {
      return {
        ok: false,
        statusCode: 502,
        errorCode: 'MISSING_SIGNING_URL',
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
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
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
      errorCode: 'MISSING_API_KEY',
      error: 'e-Sign gateway key (APISATHI_API_KEY) is not configured on the server.'
    };
  }

  const cleanReqId = String(requestId || '').trim();
  if (!cleanReqId) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: 'INVALID_REQUEST',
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
      const errInfo = extractApiSathiErrorInfo(parsedBody, response.status, [cfg.apiKey, cfg.webhookSecret]);
      return {
        ok: false,
        statusCode: response.status >= 400 && response.status < 600 ? response.status : 502,
        errorCode: errInfo.errorCode,
        error: errInfo.combinedMessage,
        validationDetails: errInfo.validationDetails
      };
    }

    const root = parsedBody && typeof parsedBody === 'object' ? parsedBody : {};
    const dataObj = root.data && typeof root.data === 'object' ? root.data : root;
    const isSignedBool = Boolean(dataObj.signed === true || root.signed === true);
    const rawStatus = String(dataObj.status || root.status || (isSignedBool ? 'SUCCESS' : '')).trim();
    const signedPdfCandidates = [
      dataObj.signed_url,
      root.signed_url,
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
      normalizedStatus: isSignedBool ? 'completed' : normalizeEsignStatusString(rawStatus),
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
      errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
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
