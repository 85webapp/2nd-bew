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

export function isPlaceholderExampleUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return (
      host === 'example.com' ||
      host.endsWith('.example.com') ||
      host === 'example.org' ||
      host.endsWith('.example.org') ||
      host === 'example.net' ||
      host.endsWith('.example.net')
    );
  } catch {
    return false;
  }
}

export function isApiSathiTestModeKey(apiKey) {
  return String(apiKey || '').trim().toLowerCase().startsWith('test_');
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

function normalizeSingleSignCoordinates(rawCoords, signerIndex, defaultPageNum, totalSigners = 1) {
  if (Array.isArray(rawCoords) && rawCoords.length > 0) {
    const valid = rawCoords
      .filter((c) => c && typeof c === 'object')
      .map((c) => {
        const x = Number(c.x_coord ?? c.x);
        const y = Number(c.y_coord ?? c.y);
        const page = Math.max(1, Math.round(Number(c.page_num ?? c.page ?? defaultPageNum) || 1));
        return {
          x_coord: Number.isFinite(x) ? x : (signerIndex % 2 === 0 ? 70 : 340),
          y_coord: Number.isFinite(y) ? y : 100,
          page_num: page
        };
      });
    if (valid.length > 0) return valid;
  }

  // Non-overlapping A4 signature block coordinates:
  // - 1 signer: bottom-left (70, 100)
  // - 2 parties: left (70, 100) + right (340, 100)
  // - 3-4 signers (e.g. 2 Parties + 2 Witnesses): row 0 at y=170 (parties), row 1 at y=75 (witnesses)
  const col = signerIndex % 2;
  const row = Math.floor(signerIndex / 2);
  const yCoord =
    totalSigners <= 2
      ? 100
      : row === 0
        ? 170
        : Math.max(60, 170 - row * 95);

  return [
    {
      x_coord: col === 0 ? 70 : 340,
      y_coord: yCoord,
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
      defaultPageNum,
      rawList.length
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

  const totalSigners = Array.isArray(signers) ? signers.length : 1;
  const sanitizedSigners = (Array.isArray(signers) ? signers : []).map((s, idx) => ({
    signer_name: String(s.signer_name || '').trim(),
    signer_email: String(s.signer_email || '').trim(),
    signer_phone_number: String(s.signer_phone_number || '').trim(),
    signer_auth_type: ['AADHAAR', 'WHATSAPP', 'AUTO_DSC'].includes(String(s.signer_auth_type || '').toUpperCase())
      ? String(s.signer_auth_type).toUpperCase()
      : 'AADHAAR',
    sign_coordinates: normalizeSingleSignCoordinates(s.sign_coordinates, idx, defaultPageNum, totalSigners),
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

  const normalizedFromRaw = normalizeEsignStatusString(rawStatus);
  const safeCreateStatus = normalizedFromRaw === 'completed' ? 'sent' : normalizedFromRaw;
  const hasPlaceholderSigningUrl =
    isPlaceholderExampleUrl(signingUrl) || requests.some((r) => isPlaceholderExampleUrl(r.signing_url));

  return {
    group_id: groupId || undefined,
    request_id: requestId || undefined,
    signing_url: signingUrl || undefined,
    requests,
    rawStatus,
    normalizedStatus: safeCreateStatus,
    hasPlaceholderSigningUrl
  };
}

export function normalizeEsignStatusString(statusVal) {
  const s = String(statusVal || '').trim().toLowerCase();
  if (!s) return 'sent';
  if (/invitation_success|invitation_sent|invite_sent|invited/.test(s)) return 'sent';
  if (/expired/.test(s)) return 'expired';
  if (/fail|reject|cancel|declin|error/.test(s)) return 'failed';
  if (/completed|signed|verified|^success$/.test(s)) return 'completed';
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

    const isSandbox = isApiSathiTestModeKey(cfg.apiKey) || Boolean(parsed.hasPlaceholderSigningUrl);

    return {
      ok: true,
      statusCode: 200,
      idempotencyKey: reqIdempotencyKey,
      isSandbox,
      environment: isSandbox ? 'sandbox' : 'live',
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
    const rawSignedPdfUrl = signedPdfCandidates.find((u) => isValidHttpUrl(u)) || undefined;
    const rawSigningUrl = isValidHttpUrl(dataObj.signing_url || root.signing_url)
      ? String(dataObj.signing_url || root.signing_url).trim()
      : undefined;

    const isSandbox =
      isApiSathiTestModeKey(cfg.apiKey) ||
      isPlaceholderExampleUrl(rawSignedPdfUrl) ||
      isPlaceholderExampleUrl(rawSigningUrl);

    const rawNormalizedStatus = isSignedBool ? 'completed' : normalizeEsignStatusString(rawStatus);
    const normalizedStatus = isSandbox && rawNormalizedStatus === 'completed' ? 'sent' : rawNormalizedStatus;
    const signedPdfUrl = rawSignedPdfUrl && !isPlaceholderExampleUrl(rawSignedPdfUrl) ? rawSignedPdfUrl : undefined;

    return {
      ok: true,
      statusCode: 200,
      isSandbox,
      environment: isSandbox ? 'sandbox' : 'live',
      request_id: String(dataObj.request_id || root.request_id || cleanReqId).trim(),
      rawStatus: rawStatus || 'PENDING',
      normalizedStatus,
      signedPdfUrl,
      signingUrl: rawSigningUrl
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

function getCloudinaryCredsForSignedPdf() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  const cloudinaryUrl = String(process.env.CLOUDINARY_URL || '').trim();
  if (cloudinaryUrl) {
    const m = cloudinaryUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/i);
    if (m) {
      return { apiKey: decodeURIComponent(m[1]), apiSecret: decodeURIComponent(m[2]), cloudName: m[3] };
    }
  }
  return null;
}

function isPdfBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 32 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

export async function fetchPdfBufferFromHttpUrl(rawUrl, timeoutMs = 20000) {
  if (!isValidHttpUrl(rawUrl) || isPlaceholderExampleUrl(rawUrl)) {
    return { ok: false, error: 'Invalid or placeholder PDF URL' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(String(rawUrl).trim(), {
      method: 'GET',
      headers: { Accept: 'application/pdf,application/octet-stream,*/*' },
      signal: controller.signal
    });
    if (!resp.ok) {
      return { ok: false, statusCode: resp.status, error: `Remote PDF returned HTTP ${resp.status}` };
    }
    const arr = await resp.arrayBuffer();
    const buf = Buffer.from(arr);
    if (!isPdfBuffer(buf)) {
      return { ok: false, error: 'Upstream file is not a valid PDF document' };
    }
    return { ok: true, buffer: buf };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'Signed PDF fetch timed out' : err?.message || 'Fetch error' };
  } finally {
    clearTimeout(timer);
  }
}

export async function archiveSignedPdfFromUrl(signedUrl, orderId) {
  if (!isValidHttpUrl(signedUrl) || isPlaceholderExampleUrl(signedUrl)) {
    return { ok: false };
  }
  const fetched = await fetchPdfBufferFromHttpUrl(signedUrl);
  if (!fetched.ok || !fetched.buffer) {
    return { ok: false, error: fetched.error };
  }

  const buf = fetched.buffer;
  const safeId = String(orderId || 'CTC').replace(/[^a-zA-Z0-9_-]/g, '_');
  let archivedUrl = '';

  const creds = getCloudinaryCredsForSignedPdf();
  if (creds) {
    try {
      const { cloudName, apiKey, apiSecret } = creds;
      const timestamp = Math.round(Date.now() / 1000);
      const publicId = `ctc_signed_${safeId}_${timestamp}.pdf`;
      const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

      const formData = new FormData();
      formData.append('file', `data:application/pdf;base64,${buf.toString('base64')}`);
      formData.append('api_key', apiKey);
      formData.append('timestamp', String(timestamp));
      formData.append('public_id', publicId);
      formData.append('signature', signature);

      const upRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`, {
        method: 'POST',
        body: formData
      });
      const upJson = await upRes.json().catch(() => null);
      if (upRes.ok && (upJson?.secure_url || upJson?.url)) {
        archivedUrl = String(upJson.secure_url || upJson.url).trim();
      }
    } catch {
      // Fallback to compact DB base64 backup below
    }
  }

  // Keep a compact server-side DB base64 backup (<= 1.5 MB) when Cloudinary is not configured
  const signedPdfBackupBase64 = !archivedUrl && buf.length <= 1_500_000 ? buf.toString('base64') : undefined;

  return {
    ok: true,
    buffer: buf,
    archivedUrl: archivedUrl || undefined,
    signedPdfBackupBase64,
    archivedAt: new Date().toISOString()
  };
}

export async function resolveSignedPdfBufferForOrder(order, onPersistOrder) {
  if (!order || typeof order !== 'object') {
    return { ok: false, statusCode: 404, error: 'Order not found' };
  }
  const es = order.esignStatus;
  if (!es || es.isSandbox || isPlaceholderExampleUrl(es.signingUrl) || isPlaceholderExampleUrl(es.signedPdfUrl)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Signed PDF is only available for real completed live e-Sign documents (not Test Mode).'
    };
  }

  // 1. Direct server-archived base64 backup (immune to 24h link expiry)
  if (typeof es.signedPdfBackupBase64 === 'string' && es.signedPdfBackupBase64.length > 32) {
    try {
      const buf = Buffer.from(es.signedPdfBackupBase64, 'base64');
      if (isPdfBuffer(buf)) {
        return { ok: true, buffer: buf, source: 'db_backup' };
      }
    } catch {
      // continue to URL / refresh fallbacks
    }
  }

  // 2. Archived permanent URL or existing signedPdfUrl
  const urlCandidates = [
    es.signedPdfArchivedUrl,
    es.signedPdfUrl,
    ...(Array.isArray(es.requests) ? es.requests.map((r) => r?.signed_document_url) : [])
  ].filter((u) => isValidHttpUrl(u) && !isPlaceholderExampleUrl(u));

  for (const candidateUrl of urlCandidates) {
    const fetched = await fetchPdfBufferFromHttpUrl(candidateUrl);
    if (fetched.ok && fetched.buffer) {
      return { ok: true, buffer: fetched.buffer, source: 'stored_url' };
    }
  }

  // 3. Re-query API Sathi esign-status-v1 if the 24h signed_url expired or wasn't stored yet
  const targetReqId =
    es.requestId ||
    (Array.isArray(es.requests) && es.requests.find((r) => r?.request_id)?.request_id) ||
    '';

  if (targetReqId) {
    const statusRes = await fetchApiSathiEsignStatus(targetReqId).catch(() => null);
    if (statusRes?.ok && !statusRes.isSandbox && statusRes.signedPdfUrl && !isPlaceholderExampleUrl(statusRes.signedPdfUrl)) {
      const archived = await archiveSignedPdfFromUrl(statusRes.signedPdfUrl, order.id);
      if (archived.ok && archived.buffer) {
        if (typeof onPersistOrder === 'function') {
          const updatedOrder = {
            ...order,
            esignStatus: {
              ...es,
              signedPdfUrl: archived.archivedUrl || statusRes.signedPdfUrl,
              ...(archived.archivedUrl ? { signedPdfArchivedUrl: archived.archivedUrl } : {}),
              ...(archived.signedPdfBackupBase64 ? { signedPdfBackupBase64: archived.signedPdfBackupBase64 } : {}),
              signedPdfArchivedAt: archived.archivedAt,
              lastCheckedAt: archived.archivedAt
            },
            updatedAt: archived.archivedAt
          };
          await onPersistOrder(updatedOrder).catch(() => {});
        }
        return { ok: true, buffer: archived.buffer, source: 'refreshed_gateway' };
      }
    }
  }

  return {
    ok: false,
    statusCode: 404,
    error: 'Signed PDF could not be retrieved or its upstream 24-hour link has expired. Try clicking Refresh Status first.'
  };
}

export function computeMultiSignerProgress(requests = []) {
  if (!Array.isArray(requests) || requests.length === 0) {
    return { totalSigners: 0, signedCount: 0, allSigned: false, party1Signed: false, party2Signed: false };
  }
  const signedFlags = requests.map((r) => {
    const st = normalizeEsignStatusString(r?.status);
    return st === 'completed' || (isValidHttpUrl(r?.signed_document_url) && !isPlaceholderExampleUrl(r?.signed_document_url));
  });
  const signedCount = signedFlags.filter(Boolean).length;
  return {
    totalSigners: requests.length,
    signedCount,
    allSigned: signedCount === requests.length,
    party1Signed: Boolean(signedFlags[0]),
    party2Signed: Boolean(signedFlags[1])
  };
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
  const isCompletedEvent =
    eventType === 'esign.completed' ||
    eventType === 'esign.group_completed' ||
    dataObj.signed === true ||
    payload.signed === true ||
    normalizeEsignStatusString(rawStatus) === 'completed';
  const isExpired =
    eventType === 'esign.expired' ||
    /expired/i.test(rawStatus);
  const isFailed =
    !isCompletedEvent &&
    (eventType === 'esign.failed' ||
      eventType === 'esign.rejected' ||
      normalizeEsignStatusString(rawStatus) === 'failed' ||
      isExpired);

  const signedPdfCandidates = [
    dataObj.signed_url,
    dataObj.signed_document_url,
    dataObj.signed_pdf_url,
    dataObj.signedDocumentUrl,
    dataObj.document_url,
    payload.signed_url,
    payload.signed_document_url,
    payload.signed_pdf_url
  ];
  const candidateSignedPdf = signedPdfCandidates.find((u) => isValidHttpUrl(u) && !isPlaceholderExampleUrl(u));
  const existingRealSignedPdf =
    order?.esignStatus?.signedPdfUrl && !isPlaceholderExampleUrl(order.esignStatus.signedPdfUrl)
      ? order.esignStatus.signedPdfUrl
      : undefined;
  const signedPdfUrl = candidateSignedPdf || existingRealSignedPdf;

  const isSandbox = Boolean(
    order?.esignStatus?.isSandbox ||
      isPlaceholderExampleUrl(order?.esignStatus?.signingUrl) ||
      signedPdfCandidates.some((u) => isPlaceholderExampleUrl(u))
  );
  const safeSignerCompleted = !isSandbox && isCompletedEvent;

  const prevRequests = Array.isArray(order?.esignStatus?.requests) ? order.esignStatus.requests : [];
  const updatedRequests = reqId
    ? prevRequests.map((r) =>
        r.request_id === reqId
          ? {
              ...r,
              status: rawStatus || (safeSignerCompleted ? 'COMPLETED' : isExpired ? 'EXPIRED' : isFailed ? 'FAILED' : 'SENT'),
              ...(signedPdfUrl ? { signed_document_url: signedPdfUrl } : {})
            }
          : r
      )
    : prevRequests;

  const progress = computeMultiSignerProgress(updatedRequests);
  const allSignersDone =
    updatedRequests.length > 1
      ? progress.allSigned || eventType === 'esign.group_completed'
      : safeSignerCompleted;

  const safeEnvelopeCompleted = !isSandbox && allSignersDone;

  const nextStatus = safeEnvelopeCompleted
    ? 'completed'
    : isExpired
      ? 'expired'
      : isFailed
        ? 'failed'
        : safeSignerCompleted && updatedRequests.length > 1
          ? 'pending'
          : isSandbox && order?.esignStatus?.status === 'completed'
            ? 'sent'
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
    status: safeEnvelopeCompleted ? 'completed' : order.status,
    esignStatus: {
      ...(order.esignStatus || { provider: 'API Sathi Aadhaar e-Sign', party1Signed: false, party2Signed: false }),
      provider: order?.esignStatus?.provider || 'API Sathi Aadhaar e-Sign',
      status: nextStatus,
      rawStatus: rawStatus || nextStatus.toUpperCase(),
      ...(isSandbox ? { isSandbox: true } : {}),
      ...(signedPdfUrl ? { signedPdfUrl } : {}),
      ...(updatedRequests.length > 0 ? { requests: updatedRequests } : {}),
      party1Signed: !isSandbox && (progress.totalSigners > 0 ? progress.party1Signed : safeEnvelopeCompleted || Boolean(order?.esignStatus?.party1Signed)),
      party2Signed: !isSandbox && (progress.totalSigners > 1 ? progress.party2Signed : Boolean(order?.esignStatus?.party2Signed)),
      ...(safeEnvelopeCompleted ? { completedAt: order?.esignStatus?.completedAt || nowIso } : {}),
      ...(isFailed ? { failedAt: nowIso, failureReason: reason } : {}),
      lastCheckedAt: nowIso,
      processedEventIds: nextProcessedEventIds
    },
    updatedAt: nowIso
  };

  return { duplicate: false, order: updatedOrder, nextStatus, signedPdfUrl, isSandbox };
}
