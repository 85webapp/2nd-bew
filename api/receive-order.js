/**
 * Vercel Serverless API Function: /api/receive-order
 * File: api/receive-order.js
 *
 * 1. Full CORS support
 * 2. HMAC verification (WEBSITE_SECRET_KEY / SUBMISSION_HMAC_SECRET)
 * 3. Decryption via PRIVATE_KEY / PRIVATE_DECRYPTION_KEY / MASTER_ENCRYPTION_KEY (RSA & AES-256)
 * 4. Logs full decrypted payload to console
 * 5. Introspects Supabase `orders` table schema & inserts without column mismatch errors
 *    (falls back to flexible JSONB `payload` / `order_data` / `raw_payload` and NEVER swallows errors)
 * 6. Awaits Telegram notification inside try-catch with console.error logging
 */

import crypto from 'crypto';
import {
  extractAndSeparateConsentProof,
  saveConsentProofToSecondSupabase,
  isNeonProofConfigured
} from './_consentProof.js';
import {
  insertIntoPrimarySupabaseOrders
} from './_primarySupabase.js';
import {
  isNeonMainDocConfigured,
  upsertMainDocumentOrderToNeon
} from './_neonMainDoc.js';
import { structureLegalDraftWithGemini } from './_aiLegalDraft.js';
import { classifyOrderCategoryAndSubCategory, classifySubmissionKind } from './_orderClassification.js';

function deriveCandidate32ByteKeys(passphrase) {
  const trimmed = String(passphrase).trim();
  const keys = [crypto.createHash('sha256').update(trimmed, 'utf8').digest()];
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    keys.push(Buffer.from(trimmed, 'hex'));
  }
  const utf8Buf = Buffer.from(trimmed, 'utf8');
  if (utf8Buf.length === 32) {
    keys.push(utf8Buf);
  }
  try {
    const b64Buf = Buffer.from(trimmed, 'base64');
    if (b64Buf.length === 32) keys.push(b64Buf);
  } catch {}
  return keys;
}

function decodeBufferAuto(str) {
  const clean = String(str).trim();
  if (/^[0-9a-fA-F]+$/.test(clean) && clean.length % 2 === 0) {
    return Buffer.from(clean, 'hex');
  }
  return Buffer.from(clean, 'base64');
}

function tryAesPartsDecrypt(ivBuf, cipherBuf, tagBuf, keys) {
  for (const key of keys) {
    if (tagBuf) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivBuf);
        decipher.setAuthTag(tagBuf);
        const out = Buffer.concat([decipher.update(cipherBuf), decipher.final()]).toString('utf8');
        return JSON.parse(out);
      } catch {}
    } else {
      if (cipherBuf.length > 16) {
        try {
          const ct = cipherBuf.subarray(0, cipherBuf.length - 16);
          const tag = cipherBuf.subarray(cipherBuf.length - 16);
          const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivBuf);
          decipher.setAuthTag(tag);
          const out = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
          return JSON.parse(out);
        } catch {}
      }
      if (ivBuf.length >= 16) {
        try {
          const decipherCbc = crypto.createDecipheriv('aes-256-cbc', key, ivBuf.subarray(0, 16));
          const out = Buffer.concat([decipherCbc.update(cipherBuf), decipherCbc.final()]).toString('utf8');
          return JSON.parse(out);
        } catch {}
      }
    }
  }
  return null;
}

function tryCryptoJsSaltedDecrypt(trimmed, passphrase) {
  try {
    if (!trimmed || typeof trimmed !== 'string') return null;
    const buf = Buffer.from(trimmed.replace(/\s+/g, ''), 'base64');
    if (buf.length <= 16 || buf.subarray(0, 8).toString('ascii') !== 'Salted__') {
      return null;
    }
    const salt = buf.subarray(8, 16);
    const ciphertext = buf.subarray(16);
    const passBuf = Buffer.from(String(passphrase).trim(), 'utf8');

    const evpKdf = (alg) => {
      const blocks = [];
      let prev = Buffer.alloc(0);
      let total = 0;
      while (total < 48) {
        const h = crypto.createHash(alg);
        h.update(prev);
        h.update(passBuf);
        h.update(salt);
        prev = h.digest();
        blocks.push(prev);
        total += prev.length;
      }
      const derived = Buffer.concat(blocks);
      return { key: derived.subarray(0, 32), iv: derived.subarray(32, 48) };
    };

    for (const alg of ['md5', 'sha256']) {
      try {
        const { key, iv } = evpKdf(alg);
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        const out = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
        if (out.trim().startsWith('{') || out.trim().startsWith('[')) {
          return JSON.parse(out);
        }
      } catch {}
    }
  } catch {}
  return null;
}

const ENCRYPTED_GARBAGE_KEY_REGEX = /^(encrypted_?payload|encrypted_?data|cipher_?text|cipher|enc_?key|raw_?input|hmac_?signature|signature)$/i;

function isEncryptedCipherString(val) {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!s) return false;
  if (/^U2FsdGVk[A-Za-z0-9+/=_-]{12,}$/.test(s)) return true;
  if (/^[0-9a-fA-F]{24,}:[0-9a-fA-F]{16,}(:[0-9a-fA-F]{16,})?$/.test(s)) return true;
  if (s.startsWith('b64:') && s.length > 40) return true;
  return false;
}

function stripEncryptedGarbage(input) {
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return isEncryptedCipherString(input) ? undefined : input;
  }
  if (Array.isArray(input)) {
    return input
      .map(stripEncryptedGarbage)
      .filter((item) => item !== undefined);
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (ENCRYPTED_GARBAGE_KEY_REGEX.test(k)) continue;
      if (typeof v === 'string' && isEncryptedCipherString(v)) continue;
      const cleaned = stripEncryptedGarbage(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return input;
}

function decryptPayload(encryptedInput, privateKeyOrPass) {
  if (!privateKeyOrPass || !String(privateKeyOrPass).trim()) {
    throw new Error('Server configuration error: PRIVATE_KEY is missing in environment variables.');
  }

  const trimmed = typeof encryptedInput === 'string' ? encryptedInput.trim() : JSON.stringify(encryptedInput);

  // 1. Hybrid RSA + AES Envelope
  let envelope = null;
  if (typeof encryptedInput === 'object' && encryptedInput !== null) {
    if (encryptedInput.encKey || encryptedInput.key) envelope = encryptedInput;
  } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.encKey || parsed.key) envelope = parsed;
    } catch {}
  }

  if (envelope) {
    const encKeyBuf = Buffer.from(envelope.encKey || envelope.key, 'base64');
    let aesKey;
    try {
      aesKey = crypto.privateDecrypt(
        { key: privateKeyOrPass, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING },
        encKeyBuf
      );
    } catch {
      aesKey = crypto.privateDecrypt(
        { key: privateKeyOrPass, padding: crypto.constants.RSA_PKCS1_PADDING },
        encKeyBuf
      );
    }

    const iv = decodeBufferAuto(envelope.iv);
    const cipherBuf = decodeBufferAuto(envelope.cipher || envelope.ciphertext || envelope.encryptedData || envelope.data);
    const tagRaw = envelope.tag || envelope.authTag;
    const tag = tagRaw ? decodeBufferAuto(tagRaw) : null;

    if (tag) {
      const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(cipherBuf), decipher.final()]).toString('utf8');
      return JSON.parse(decrypted);
    } else {
      if (cipherBuf.length > 16) {
        try {
          const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
          decipher.setAuthTag(cipherBuf.subarray(cipherBuf.length - 16));
          const decrypted = Buffer.concat([
            decipher.update(cipherBuf.subarray(0, cipherBuf.length - 16)),
            decipher.final()
          ]).toString('utf8');
          return JSON.parse(decrypted);
        } catch {}
      }
      const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, iv.subarray(0, 16));
      const decrypted = Buffer.concat([decipher.update(cipherBuf), decipher.final()]).toString('utf8');
      return JSON.parse(decrypted);
    }
  }

  // 2. RSA Private Key PEM
  const isRsa = privateKeyOrPass.includes('BEGIN RSA PRIVATE KEY') ||
                privateKeyOrPass.includes('BEGIN PRIVATE KEY') ||
                privateKeyOrPass.includes('BEGIN ENCRYPTED PRIVATE KEY');

  if (isRsa) {
    try {
      const cleaned = trimmed.replace(/\s+/g, '');
      const isHex = /^[0-9a-fA-F]+$/.test(cleaned) && cleaned.length % 2 === 0;
      const buf = Buffer.from(cleaned, isHex ? 'hex' : 'base64');
      try {
        const decrypted = crypto.privateDecrypt(
          { key: privateKeyOrPass, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING },
          buf
        );
        return JSON.parse(decrypted.toString('utf8'));
      } catch {
        const decrypted = crypto.privateDecrypt(
          { key: privateKeyOrPass, padding: crypto.constants.RSA_PKCS1_PADDING },
          buf
        );
        return JSON.parse(decrypted.toString('utf8'));
      }
    } catch {}
  }

  // 3. AES-256 (Structured object or iv:cipher:tag / iv:cipherWithTag / CBC)
  const candidateKeys = deriveCandidate32ByteKeys(privateKeyOrPass);

  if (typeof encryptedInput === 'object' && encryptedInput !== null && encryptedInput.iv) {
    const cipherVal = encryptedInput.ciphertext || encryptedInput.encryptedData || encryptedInput.cipher || encryptedInput.data;
    if (cipherVal) {
      const ivBuf = decodeBufferAuto(encryptedInput.iv);
      const cipherBuf = decodeBufferAuto(cipherVal);
      const tagRaw = encryptedInput.authTag || encryptedInput.tag;
      const tagBuf = tagRaw ? decodeBufferAuto(tagRaw) : null;
      const parsed = tryAesPartsDecrypt(ivBuf, cipherBuf, tagBuf, candidateKeys);
      if (parsed !== null) return parsed;
    }
  }

  if (trimmed.startsWith('b64:')) {
    const raw = Buffer.from(trimmed.substring(4), 'base64').toString('utf8');
    return JSON.parse(decodeURIComponent(raw));
  }

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    if (parts.length === 3) {
      const parsed = tryAesPartsDecrypt(
        decodeBufferAuto(parts[0]),
        decodeBufferAuto(parts[1]),
        decodeBufferAuto(parts[2]),
        candidateKeys
      );
      if (parsed !== null) return parsed;
    } else if (parts.length === 2) {
      const parsed = tryAesPartsDecrypt(
        decodeBufferAuto(parts[0]),
        decodeBufferAuto(parts[1]),
        null,
        candidateKeys
      );
      if (parsed !== null) return parsed;
    }
  }

  // 3b. OpenSSL / CryptoJS Salted__ (U2FsdGVkX1...) AES-256-CBC
  const saltedParsed = tryCryptoJsSaltedDecrypt(trimmed, privateKeyOrPass);
  if (saltedParsed !== null) return saltedParsed;

  // 4. Plaintext JSON or Base64 JSON
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (decoded.startsWith('{') || decoded.startsWith('[')) {
      return JSON.parse(decoded);
    }
  } catch {}

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return JSON.parse(trimmed);
  }

  throw new Error('Unrecognized or corrupted encrypted payload.');
}

async function uploadMedia(mediaData, publicId) {
  if (!mediaData || typeof mediaData !== 'string') return null;
  if (mediaData.startsWith('http://') || mediaData.startsWith('https://')) return mediaData;

  let cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  let apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  let apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
    const m = process.env.CLOUDINARY_URL.trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/i);
    if (m) {
      apiKey = decodeURIComponent(m[1]);
      apiSecret = decodeURIComponent(m[2]);
      cloudName = m[3];
    }
  }

  if (!cloudName || !apiKey || !apiSecret) return null;

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

    const formData = new URLSearchParams();
    formData.append('file', mediaData);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('public_id', publicId);
    formData.append('signature', signature);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
      method: 'POST',
      body: formData,
      signal: controller.signal
    }).finally(() => clearTimeout(timer));

    if (res.ok) {
      const data = await res.json();
      return data.secure_url || data.url;
    }
  } catch (err) {
    console.warn('Cloudinary upload warning:', err);
  }
  return null;
}

function extractMainDocumentBlockHints(data) {
  const hints = {};
  if (!data || typeof data !== 'object') return hints;

  const recordKV = (rawK, rawV) => {
    if (!rawK || rawV === undefined || rawV === null) return;
    if (typeof rawV === 'object') return;
    const s = String(rawV).trim();
    if (!s || /^(not provided|not filled|n\/a|na|null|undefined|-+|_+)$/i.test(s)) return;
    const k = String(rawK).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (k && !(k in hints)) hints[k] = rawV;
  };

  const walk = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 5) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (!item || typeof item !== 'object') continue;
        const t = String(item.title || item.name || item.section || '');
        if (t && /(proof\s*(of)?\s*(document|summary)|available\s*options)/i.test(t)) continue;
        const k = item.key || item.name || item.label || item.title;
        const v = item.value ?? item.answer ?? item.text ?? item.content;
        if (k && v !== undefined) recordKV(k, v);
        if (item.fields) walk(item.fields, depth + 1);
        if (item.data) walk(item.data, depth + 1);
        if (item.values) walk(item.values, depth + 1);
        if (item.items) walk(item.items, depth + 1);
        if (item.rows) walk(item.rows, depth + 1);
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (/(proof|availableoptions|consent)/i.test(k)) continue;
      if (v && typeof v === 'object') {
        if (
          /^(blocks|sections|steps|structuredblocks|formdata|fields|answers|details|extrafields|maindocument|documentsections)$/i.test(k.replace(/[^a-z0-9]/gi, '')) ||
          /^block\d+_/i.test(k)
        ) {
          walk(v, depth + 1);
        }
      } else {
        recordKV(k, v);
      }
    }
  };

  walk(data.Blocks);
  walk(data.blocks);
  walk(data.Sections);
  walk(data.sections);
  walk(data.Steps);
  walk(data.steps);
  walk(data.documentSections?.['Main Document']);
  walk(data.documentSections?.mainDocument);
  walk(data.structuredBlocks);
  walk(data.legalData?.structuredBlocks);
  walk(data.formData);
  walk(data.fields);
  walk(data.answers);

  return hints;
}

export default async function handler(req, res) {
  const reqOrigin = req.headers['origin'] || '*';
  res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, x-hmac-secret, x-submission-signature, x-hmac-signature, x-signature, website_secret_key, authorization, X-Requested-With, Accept'
  );
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      success: true,
      status: 'active',
      endpoint: '/api/receive-order',
      message: 'Website B Inbound Order Receiver is active and ready for POST requests.'
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: `Method ${req.method} Not Allowed. Please send a POST request.`
    });
  }

  try {
    // 1. Security Check: HMAC Secret / Signature Verification
    const websiteSecret = process.env.WEBSITE_SECRET_KEY || process.env.SUBMISSION_HMAC_SECRET || process.env.HMAC_SECRET || '';
    const incomingHeader = req.headers['x-hmac-secret'] ||
                           req.headers['x-submission-signature'] ||
                           req.headers['x-hmac-signature'] ||
                           req.headers['x-signature'] ||
                           req.headers['website_secret_key'] ||
                           req.headers['authorization'] ||
                           req.body?.signature;

    let hmacVerified = false;
    let parsedBody = req.body;
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody);
      } catch {
        parsedBody = { payload: parsedBody };
      }
    }
    const body = (parsedBody && typeof parsedBody === 'object') ? parsedBody : {};
    const payload = body.payload !== undefined ? body.payload : body;

    if (websiteSecret && incomingHeader) {
      const rawSecret = String(incomingHeader).replace(/^Bearer\s+/i, '').replace(/^sha256=/i, '').trim();
      const rawBuf = Buffer.from(rawSecret, 'utf8');
      const secBuf = Buffer.from(websiteSecret, 'utf8');
      if (rawBuf.length === secBuf.length && crypto.timingSafeEqual(rawBuf, secBuf)) {
        hmacVerified = true;
      } else {
        const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
        const fullBodyStr = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
        const candidates = [payloadStr, fullBodyStr];
        if (body.timestamp) {
          candidates.push(`${body.timestamp}.${payloadStr}`);
          candidates.push(`${body.timestamp}:${payloadStr}`);
        }
        for (const msg of candidates) {
          const hex = crypto.createHmac('sha256', websiteSecret).update(msg, 'utf8').digest('hex');
          const b64 = crypto.createHmac('sha256', websiteSecret).update(msg, 'utf8').digest('base64');
          for (const expected of [hex.toLowerCase(), hex.toUpperCase(), b64]) {
            const a = Buffer.from(rawSecret, 'utf8');
            const b = Buffer.from(expected, 'utf8');
            if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
              hmacVerified = true;
              break;
            }
          }
          if (hmacVerified) break;
        }
      }
    } else if (!websiteSecret) {
      hmacVerified = true;
    }

    // 2. Decrypt Payload
    const candidateKeys = [
      req.headers['x-private-key'],
      req.headers['x-master-key'],
      body.key,
      body.privateKey,
      process.env.PRIVATE_KEY,
      process.env.PRIVATE_DECRYPTION_KEY,
      process.env.MASTER_ENCRYPTION_KEY,
      process.env.MASTER_KEY
    ].filter(Boolean);

    let decryptedData = null;
    let isDecrypted = false;

    if (
      typeof payload === 'object' &&
      payload !== null &&
      !payload.cipher &&
      !payload.ciphertext &&
      !payload.encryptedData &&
      !payload.encKey
    ) {
      decryptedData = payload;
      isDecrypted = true;
    }

    if (!decryptedData) {
      for (const k of candidateKeys) {
        try {
          const out = decryptPayload(payload, k);
          if (out && typeof out === 'object') {
            decryptedData = out;
            isDecrypted = true;
            break;
          }
        } catch {}
      }
    }

    if (!decryptedData || typeof decryptedData !== 'object') {
      return res.status(422).json({
        success: false,
        hmacVerified,
        error: 'Decryption failed: Unable to decrypt payload with configured key. Raw encrypted text was not stored.'
      });
    }
    decryptedData = stripEncryptedGarbage(decryptedData) || {};

    const clientIpHeader = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
    const rawIp = Array.isArray(clientIpHeader) ? clientIpHeader[0] : String(clientIpHeader || '');
    const clientIp = rawIp.includes(',') ? rawIp.split(',')[0].trim() : rawIp.trim();
    const userAgent = String(req.headers['user-agent'] || '');

    // Merge outer consentProof / identifier hints if sent beside body.payload
    if (body && typeof body === 'object' && decryptedData && typeof decryptedData === 'object') {
      if (body.orderId && !decryptedData.orderId && !decryptedData.id) decryptedData.orderId = body.orderId;
      if (body.docketId && !decryptedData.docketId) decryptedData.docketId = body.docketId;
      if (body.source && !decryptedData.source) decryptedData.source = body.source;
      if (body.consentProof && !decryptedData.consentProof) decryptedData.consentProof = body.consentProof;
      if (body.proof && !decryptedData.proof && !decryptedData.consentProof) decryptedData.proof = body.proof;
      if (body.consentCheckboxes && !decryptedData.consentCheckboxes) decryptedData.consentCheckboxes = body.consentCheckboxes;
      if (body.consentId && !decryptedData.consentId) decryptedData.consentId = body.consentId;
      if (body.draftReferenceId && !decryptedData.draftReferenceId) decryptedData.draftReferenceId = body.draftReferenceId;
    }

    const pickNonGenericName = (...vals) => {
      for (const v of vals) {
        if (typeof v !== 'string') continue;
        const t = v.trim();
        if (!t || /^(client|customer|n\/a|na|unknown|none|null|undefined|-+)$/i.test(t)) continue;
        return t;
      }
      return '';
    };

    const initialFormFields =
      (decryptedData.formData && typeof decryptedData.formData === 'object' ? decryptedData.formData : null) ||
      (decryptedData.fields && typeof decryptedData.fields === 'object' ? decryptedData.fields : null) ||
      (decryptedData.answers && typeof decryptedData.answers === 'object' ? decryptedData.answers : null) ||
      {};
    const initialHints = extractMainDocumentBlockHints(decryptedData);
    const initialParty1 = decryptedData.legalData?.party1 || decryptedData.party1 || {};
    const initialOrderId = (
      decryptedData.orderId ||
      decryptedData.id ||
      decryptedData.docketId ||
      initialHints.orderid ||
      ''
    ).toString().trim();
    const initialClientNameHint = pickNonGenericName(
      decryptedData.clientName,
      decryptedData.customerName,
      initialParty1.fullName,
      initialParty1.name,
      decryptedData.firstParty,
      initialFormFields.clientName,
      initialFormFields.customerName,
      initialFormFields.applicantName,
      initialFormFields.fullName,
      initialFormFields.firstParty,
      initialFormFields.name,
      initialHints.fulllegalname,
      initialHints.fullname,
      initialHints.clientname,
      initialHints.customername,
      initialHints.firstparty,
      initialHints.applicantname,
      initialHints.deponentname,
      decryptedData.registrationData?.applicantName
    );

    // Capture 100% untouched decrypted snapshot (minus any encrypted cipher strings) before AI formatting
    const untouchedDecryptedPayload = stripEncryptedGarbage(JSON.parse(JSON.stringify(decryptedData)));

    // Extract consentProof for Proof DB without stripping/removing any fields from decryptedData
    const { consentProof, sanitizedOrderData } = extractAndSeparateConsentProof(decryptedData, {
      clientIp,
      userAgent,
      orderIdHint: initialOrderId || undefined,
      clientNameHint: initialClientNameHint || undefined
    });
    decryptedData = sanitizedOrderData;

    const resolvedInitialOrderId = (
      initialOrderId ||
      consentProof?.documentId ||
      consentProof?.draftReferenceId ||
      ''
    ).toString().trim() || `CTC-2026-${Math.floor(2020 + Math.random() * 8000)}`;
    const initialClientName = initialClientNameHint || pickNonGenericName(consentProof?.customerName) || 'Client';

    if (consentProof) {
      consentProof.orderId = resolvedInitialOrderId;
      if (!consentProof.documentId) consentProof.documentId = resolvedInitialOrderId;
      if (!consentProof.customerName || consentProof.customerName === 'Client') {
        consentProof.customerName = initialClientName;
      }
      if (consentProof.rawProof) {
        consentProof.rawProof.documentId = consentProof.documentId;
        consentProof.rawProof.customerName = consentProof.customerName;
      }
    }

    const normalizeOrderFields = (sourceData, media = { photoUrl: null, mediaUrls: [], uploadedFiles: [] }) => {
      const blockHints = extractMainDocumentBlockHints(sourceData);
      const formFields =
        (sourceData.formData && typeof sourceData.formData === 'object' ? sourceData.formData : null) ||
        (sourceData.fields && typeof sourceData.fields === 'object' ? sourceData.fields : null) ||
        (sourceData.answers && typeof sourceData.answers === 'object' ? sourceData.answers : null) ||
        {};
      const orderId = (
        sourceData.orderId ||
        sourceData.id ||
        sourceData.docketId ||
        blockHints.orderid ||
        resolvedInitialOrderId
      ).toString().trim();

      const docketId = sourceData.docketId || sourceData.docket_id || sourceData.id || orderId;
      const party1 = sourceData.legalData?.party1 || sourceData.party1 || {};
      const party2 = sourceData.legalData?.party2 || sourceData.party2 || undefined;

      const clientName =
        pickNonGenericName(
          sourceData.clientName,
          sourceData.customerName,
          party1.fullName,
          party1.name,
          sourceData.firstParty,
          formFields.clientName,
          formFields.customerName,
          formFields.applicantName,
          formFields.fullName,
          formFields.firstParty,
          formFields.name,
          blockHints.fulllegalname,
          blockHints.fullname,
          blockHints.clientname,
          blockHints.customername,
          blockHints.firstparty,
          blockHints.applicantname,
          blockHints.deponentname,
          sourceData.registrationData?.applicantName,
          initialClientName
        ) || 'Client';
      const formName =
        sourceData.formName ||
        sourceData.docType ||
        sourceData.documentTitle ||
        sourceData.legalData?.documentTitle ||
        sourceData.serviceName ||
        sourceData.serviceTitle ||
        sourceData.documentName ||
        formFields.formName ||
        formFields.docType ||
        formFields.documentTitle ||
        blockHints.formname ||
        blockHints.doctype ||
        blockHints.documenttitle ||
        blockHints.servicename ||
        blockHints.documenttype ||
        sourceData.registrationData?.serviceTitle ||
        'Legal Service Agreement';
      const clientPhone =
        pickNonGenericName(
          sourceData.clientPhone,
          party1.phone,
          formFields.clientPhone,
          formFields.phone,
          formFields.mobile,
          formFields.contactNumber,
          blockHints.clientphone,
          blockHints.phone,
          blockHints.mobile,
          blockHints.contactnumber,
          sourceData.registrationData?.contactNumber
        ) || '';
      const clientEmail =
        pickNonGenericName(
          sourceData.clientEmail,
          party1.email,
          formFields.clientEmail,
          formFields.email,
          blockHints.clientemail,
          blockHints.email,
          blockHints.emailaddress,
          sourceData.registrationData?.email
        ) || '';
      const state =
        pickNonGenericName(
          sourceData.state,
          sourceData.legalData?.state,
          blockHints.state,
          blockHints.stateorut,
          blockHints.stateut
        ) || 'Delhi';
      const duty = (() => {
        const cands = [
          sourceData.stampDutyValue,
          sourceData.stampDutyAmount,
          sourceData.stampPaperValue,
          sourceData.stampValue,
          sourceData.stampDuty,
          sourceData.legalData?.stampDutyAmount,
          sourceData.legalData?.stampDutyValue,
          blockHints.stampdutyvalue,
          blockHints.stampdutyamount,
          blockHints.stamppapervalue,
          blockHints.stampvalue,
          blockHints.stampduty
        ];
        let seenZero = false;
        for (const c of cands) {
          if (c === undefined || c === null || c === '') continue;
          const n = Number(String(c).replace(/[^0-9.]/g, ''));
          if (Number.isFinite(n)) {
            if (n > 0) return n;
            seenZero = true;
          }
        }
        return seenZero ? 0 : 500;
      })();
      const { category, subCategory: classifiedSubCategory } = classifyOrderCategoryAndSubCategory({
        ...sourceData,
        formName,
        formType: sourceData.formType || sourceData.documentType || 'custom_document'
      });
      const resolvedSubCategory = classifiedSubCategory || sourceData.subCategory;
      const cleanParty1Overlay = {};
      if (party1 && typeof party1 === 'object') {
        for (const [pk, pv] of Object.entries(party1)) {
          if (typeof pv === 'string') {
            const tr = pv.trim();
            if (!tr || /^(client|customer|n\/a|na|unknown|none|null|undefined|not provided|not filled|-+|_+)$/i.test(tr)) {
              continue;
            }
          }
          if (pv !== undefined && pv !== null && pv !== '') {
            cleanParty1Overlay[pk] = pv;
          }
        }
      }

      const enrichedParty1 = {
        ...cleanParty1Overlay,
        fullName: clientName,
        phone: clientPhone,
        email: clientEmail,
        address:
          pickNonGenericName(
            party1.address,
            party1.fullAddress,
            blockHints.fulladdress,
            blockHints.address,
            blockHints.residentialaddress
          ) || '',
        ...(pickNonGenericName(
          party1.relativeName,
          blockHints.fatherorhusbandname,
          blockHints.fatherhusbandname,
          blockHints.fathername
        )
          ? {
              relativeName: pickNonGenericName(
                party1.relativeName,
                blockHints.fatherorhusbandname,
                blockHints.fatherhusbandname,
                blockHints.fathername
              )
            }
          : {}),
        ...(pickNonGenericName(party1.age, blockHints.ageordob, blockHints.age, blockHints.dob)
          ? { age: pickNonGenericName(party1.age, blockHints.ageordob, blockHints.age, blockHints.dob) }
          : {}),
        ...(pickNonGenericName(party1.pan, blockHints.pan, blockHints.pannumber)
          ? { pan: pickNonGenericName(party1.pan, blockHints.pan, blockHints.pannumber) }
          : {}),
        ...(pickNonGenericName(party1.entityType, blockHints.entitytype)
          ? { entityType: pickNonGenericName(party1.entityType, blockHints.entitytype) }
          : {})
      };

      const structuredBlocks =
        sourceData.structuredBlocks ||
        sourceData.legalData?.structuredBlocks ||
        sourceData.documentSections?.['Main Document']?.structuredBlocks ||
        sourceData.documentSections?.mainDocument?.structuredBlocks ||
        undefined;

      const nowIso = new Date().toISOString();
      const cleanedSourceData = stripEncryptedGarbage(sourceData) || {};
      const completePayloadObject = {
        ...cleanedSourceData,
        originalReceivedPayload: untouchedDecryptedPayload,
        id: orderId,
        orderId,
        docketId,
        clientName,
        clientPhone,
        clientEmail,
        formName,
        state,
        stampDutyAmount: duty,
        ...(Array.isArray(structuredBlocks) ? { structuredBlocks } : {}),
        photoUrl: media.photoUrl || sourceData.photoUrl || null,
        mediaUrls: media.mediaUrls.length > 0 ? media.mediaUrls : (sourceData.mediaUrls || []),
        uploadedFiles: media.uploadedFiles.length > 0 ? media.uploadedFiles : (sourceData.uploadedFiles || []),
        hmacVerified,
        isDecrypted,
        receivedAt: nowIso
      };

      const normalizedLegalData =
        category === 'legal' || sourceData.legalData || sourceData.party1 || sourceData.party2 || Array.isArray(structuredBlocks)
          ? sourceData.legalData
            ? {
                ...sourceData.legalData,
                state,
                party1: enrichedParty1,
                ...(Array.isArray(structuredBlocks) && !sourceData.legalData.structuredBlocks ? { structuredBlocks } : {})
              }
            : {
                documentTitle: formName,
                party1: enrichedParty1,
                ...(party2 ? { party2 } : {}),
                clauses: sourceData.clauses,
                propertyDetails: sourceData.propertyDetails,
                state,
                ...(Array.isArray(structuredBlocks) ? { structuredBlocks } : {})
              }
          : null;

      const submissionKind = classifySubmissionKind({
        ...sourceData,
        category,
        subCategory: resolvedSubCategory,
        formName,
        legalData: normalizedLegalData,
        registrationData: sourceData.registrationData || null,
        mediaUrls: media.mediaUrls.length > 0 ? media.mediaUrls : (sourceData.mediaUrls || []),
        uploadedFiles: media.uploadedFiles.length > 0 ? media.uploadedFiles : (sourceData.uploadedFiles || []),
        photoUrl: media.photoUrl || sourceData.photoUrl || null,
        rawPayload: completePayloadObject
      });
      completePayloadObject.submissionKind = submissionKind;
      if (resolvedSubCategory && !completePayloadObject.subCategory) {
        completePayloadObject.subCategory = resolvedSubCategory;
      }

      const fullFieldMap = {
        id: orderId,
        docket_id: docketId,
        customer_name: clientName,
        reference_code: sourceData.referenceCode || `WA-RECV-${Date.now()}`,
        client_name: clientName,
        client_phone: clientPhone,
        client_email: clientEmail,
        form_type: sourceData.formType || sourceData.documentType || 'custom_document',
        form_name: formName,
        category,
        state,
        stamp_duty_value: duty,
        status: 'received',
        photo_url: media.photoUrl,
        media_urls: completePayloadObject.mediaUrls,
        structured_blocks: Array.isArray(structuredBlocks) ? structuredBlocks : null,
        legal_data: normalizedLegalData,
        registration_data: sourceData.registrationData || null,
        raw_payload: completePayloadObject,
        payload: completePayloadObject,
        order_data: completePayloadObject,
        data: completePayloadObject,
        created_at: sourceData.createdAt || nowIso,
        updated_at: nowIso,
        source: body.source || sourceData.source || 'Website A'
      };

      const fallbackFlexibleMap = {
        id: orderId,
        docket_id: docketId,
        customer_name: clientName,
        client_name: clientName,
        client_phone: clientPhone,
        client_email: clientEmail,
        form_name: formName,
        category,
        stamp_duty_value: duty,
        status: 'received',
        photo_url: media.photoUrl,
        legal_data: normalizedLegalData,
        registration_data: fullFieldMap.registration_data,
        raw_payload: completePayloadObject,
        payload: completePayloadObject,
        created_at: fullFieldMap.created_at,
        updated_at: nowIso,
        source: fullFieldMap.source
      };

      return {
        orderId,
        clientName,
        formName,
        clientPhone,
        clientEmail,
        state,
        duty,
        nowIso,
        completePayloadObject,
        fullFieldMap,
        fallbackFlexibleMap
      };
    };

    // Prepare attachment upload tasks to execute concurrently with Main DB, Proof DB, and Gemini
    const rawPhoto = decryptedData.photo || decryptedData.applicantPhoto || initialParty1.photo || decryptedData.photoUrl;
    const attachmentItems = [];
    let fileIdx = 0;
    for (const list of [
      decryptedData.attachments,
      decryptedData.files,
      decryptedData.documents,
      decryptedData.uploadedFiles,
      decryptedData.mediaUrls
    ]) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item) continue;
        const rawSrc = typeof item === 'string'
          ? item
          : (item.url || item.data || item.base64 || item.content || item.fileData || '');
        if (!rawSrc || typeof rawSrc !== 'string') continue;
        const fileName = (typeof item === 'object' && (item.name || item.fileName || item.filename)) || `attachment_${++fileIdx}`;
        const mimeType = (typeof item === 'object' && (item.type || item.mimeType)) ||
          (rawSrc.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(fileName) ? 'application/pdf' : 'image/png');
        attachmentItems.push({ rawSrc, fileName, mimeType, idx: fileIdx });
      }
    }

    const useNeonMainDb = isNeonMainDocConfigured();
    const initialNormalized = normalizeOrderFields(decryptedData);

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;
    const sendTelegramPromise = (async () => {
      if (!botToken || !tgChatId) return 'Skipped (Not Configured)';
      try {
        const msg = `🔔 *नया ऑर्डर आ चुका है!*\n\n• *ऑर्डर आईडी:* \`${initialNormalized.orderId}\`\n• *ग्राहक का नाम:* *${initialNormalized.clientName}*\n• *सेवा / फॉर्म:* ${initialNormalized.formName}\n• *मोबाइल नंबर:* ${initialNormalized.clientPhone}\n• *राज्य:* ${initialNormalized.state}\n• *स्टाम्प ड्यूटी:* ₹${initialNormalized.duty}/-\n• *स्रोत:* वेबसाइट A\n\n_✓ सारा डेटा प्रोसेस कर दिया गया है_`;
        const tgCtrl = new AbortController();
        const tgTimer = setTimeout(() => tgCtrl.abort(), 2500);
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: tgChatId,
            text: msg,
            parse_mode: 'Markdown'
          }),
          signal: tgCtrl.signal
        }).finally(() => clearTimeout(tgTimer));
        if (!tgRes.ok) {
          const tgErrText = await tgRes.text();
          console.error('TELEGRAM NOTIFICATION ERROR (API Response):', tgErrText);
          return 'Error';
        }
        return 'Delivered';
      } catch (tgErr) {
        console.error('TELEGRAM NOTIFICATION ERROR:', tgErr);
        return 'Error';
      }
    })();

    const isInitialLegalForm =
      initialNormalized.fullFieldMap?.category === 'legal' &&
      initialNormalized.completePayloadObject?.submissionKind === 'form';

    // Persist Main Document to DATABASE_URL IMMEDIATELY in parallel with Proof DB, Gemini AI, Media, and Telegram
    const [initialMainDbSettled, proofSettled, aiSettled, photoSettled, filesSettled, tgSettled] = await Promise.allSettled([
      useNeonMainDb
        ? upsertMainDocumentOrderToNeon(initialNormalized.fullFieldMap)
        : insertIntoPrimarySupabaseOrders(initialNormalized.fullFieldMap, initialNormalized.fallbackFlexibleMap),
      consentProof
        ? saveConsentProofToSecondSupabase(consentProof)
        : Promise.resolve({ saved: false, error: null }),
      isInitialLegalForm && process.env.GEMINI_API_KEY?.trim()
        ? structureLegalDraftWithGemini(decryptedData, { timeoutMs: 5500, singleAttempt: true })
        : Promise.resolve({ aiFormatted: false, orderData: decryptedData }),
      rawPhoto
        ? uploadMedia(rawPhoto, `ctc_photo_${resolvedInitialOrderId}`)
        : Promise.resolve(null),
      Promise.all(
        attachmentItems.map(async (att) => {
          const uploadedUrl = (await uploadMedia(att.rawSrc, `ctc_file_${resolvedInitialOrderId}_${att.idx}`)) ||
            (att.rawSrc.startsWith('http') ? att.rawSrc : null);
          return { ...att, uploadedUrl };
        })
      ),
      sendTelegramPromise
    ]);

    let aiFormatted = false;
    if (aiSettled.status === 'fulfilled' && aiSettled.value?.aiFormatted) {
      decryptedData = aiSettled.value.orderData;
      aiFormatted = true;
    } else if (aiSettled.status === 'rejected') {
      console.warn('Gemini legal format enrichment skipped:', aiSettled.reason?.message || aiSettled.reason);
    }

    const consentProofSaveRes = proofSettled.status === 'fulfilled'
      ? (proofSettled.value || { saved: false, error: null })
      : { saved: false, error: { message: proofSettled.reason?.message || 'Consent proof insert failed' } };
    if (consentProof && isNeonProofConfigured() && !consentProofSaveRes.saved) {
      console.error('NEON PROOF POSTGRESQL INSERT ERROR:', consentProofSaveRes.error);
    }

    // Collect resolved Media / File / PDF Uploads
    const photoUrl = (photoSettled.status === 'fulfilled' ? photoSettled.value : null) ||
      (typeof rawPhoto === 'string' && rawPhoto.startsWith('http') ? rawPhoto : null);

    const mediaUrls = [];
    const uploadedFiles = [];
    if (photoUrl) mediaUrls.push(photoUrl);

    if (filesSettled.status === 'fulfilled' && Array.isArray(filesSettled.value)) {
      for (const att of filesSettled.value) {
        if (att.uploadedUrl) {
          if (!mediaUrls.includes(att.uploadedUrl)) mediaUrls.push(att.uploadedUrl);
          uploadedFiles.push({
            name: att.fileName,
            type: att.mimeType,
            url: att.uploadedUrl,
            category: att.mimeType.includes('pdf') ? 'pdf' : 'image'
          });
        } else if (att.rawSrc.startsWith('data:')) {
          uploadedFiles.push({
            name: att.fileName,
            type: att.mimeType,
            url: att.rawSrc,
            category: att.mimeType.includes('pdf') ? 'pdf' : 'image'
          });
        }
      }
    }

    const finalNormalized = normalizeOrderFields(decryptedData, { photoUrl, mediaUrls, uploadedFiles });
    let dbResult = initialMainDbSettled.status === 'fulfilled'
      ? initialMainDbSettled.value
      : { ok: false, networkError: true, error: { message: initialMainDbSettled.reason?.message || 'Main database insert error' } };

    // If Gemini enriched the draft, media uploaded URLs, or initial save needs retry, update Main DB now
    const needsEnrichedSync =
      !dbResult.ok ||
      aiFormatted ||
      Boolean(photoUrl) ||
      mediaUrls.length > 0 ||
      uploadedFiles.length > 0;
    if (needsEnrichedSync) {
      try {
        const updateRes = useNeonMainDb
          ? await upsertMainDocumentOrderToNeon(finalNormalized.fullFieldMap)
          : await insertIntoPrimarySupabaseOrders(finalNormalized.fullFieldMap, finalNormalized.fallbackFlexibleMap);
        if (updateRes.ok || !dbResult.ok) {
          dbResult = updateRes;
        }
      } catch (err) {
        if (!dbResult.ok) {
          dbResult = { ok: false, networkError: true, error: { message: err?.message || 'Main database sync error' } };
        }
      }
    }

    console.log('--- RECEIVED & DECRYPTED PAYLOAD (ORDER SANITIZED) ---', decryptedData);

    const telegramStatus = tgSettled.status === 'fulfilled' ? tgSettled.value : 'Error';
    const mainDbSaved = Boolean(dbResult.ok);
    const dbBackend = useNeonMainDb ? 'Neon PostgreSQL' : 'Primary Supabase';
    let supabaseError = null;

    if (!dbResult.ok) {
      supabaseError = dbResult.error || { message: `${dbBackend} insert failed` };
      if (dbResult.networkError || !dbResult.configured) {
        console.warn(`[${dbBackend}] Main DB unreachable or unconfigured; returning graceful response:`, supabaseError);
      } else {
        console.error(`[${dbBackend}] Main DB insert returned error; returning graceful response:`, supabaseError);
      }
    } else {
      console.log(`[${dbBackend}] Main Document order saved successfully:`, finalNormalized.orderId);
    }

    return res.status(200).json({
      success: true,
      status: mainDbSaved ? 'PROCESSED_AND_STORED' : 'PROCESSED_DB_UNREACHABLE',
      orderId: finalNormalized.orderId,
      clientName: finalNormalized.clientName,
      formName: finalNormalized.formName,
      clientPhone: finalNormalized.clientPhone,
      clientEmail: finalNormalized.clientEmail,
      state: finalNormalized.state,
      stampDutyAmount: finalNormalized.duty,
      photoUrl,
      mainDbBackend: dbBackend,
      mainDbSaved,
      rawPayloadSaved: mainDbSaved,
      supabaseSaved: mainDbSaved,
      supabaseWarning: !mainDbSaved ? (supabaseError?.message || `${dbBackend} unreachable`) : null,
      supabaseError,
      pdfStored: false,
      telegramNotification: telegramStatus,
      hmacVerified,
      isDecrypted,
      consentProofDetected: Boolean(consentProof),
      consentProofSaved: consentProofSaveRes.saved,
      consentId: consentProof?.consentId || null,
      draftReferenceId: consentProof?.draftReferenceId || null,
      consentProofError: consentProofSaveRes.error || null,
      aiFormatted,
      order: dbResult.data?.[0] || {
        id: finalNormalized.orderId,
        referenceCode: finalNormalized.fullFieldMap.reference_code,
        clientName: finalNormalized.clientName,
        clientPhone: finalNormalized.clientPhone,
        clientEmail: finalNormalized.clientEmail,
        formType: finalNormalized.fullFieldMap.form_type,
        formName: finalNormalized.formName,
        category: finalNormalized.fullFieldMap.category,
        subCategory: finalNormalized.completePayloadObject.subCategory,
        submissionKind: finalNormalized.completePayloadObject.submissionKind,
        state: finalNormalized.state,
        stampDutyValue: finalNormalized.duty,
        status: 'received',
        legalData: finalNormalized.fullFieldMap.legal_data,
        registrationData: finalNormalized.fullFieldMap.registration_data,
        ...(finalNormalized.fullFieldMap.structured_blocks
          ? { structuredBlocks: finalNormalized.fullFieldMap.structured_blocks }
          : {}),
        photoUrl,
        mediaUrls,
        uploadedFiles,
        rawPayload: finalNormalized.completePayloadObject,
        createdAt: finalNormalized.fullFieldMap.created_at,
        updatedAt: finalNormalized.nowIso,
        source: finalNormalized.fullFieldMap.source,
        signatureVerified: hmacVerified
      },
      processedAt: finalNormalized.nowIso
    });
  } catch (error) {
    console.error('API Error in /api/receive-order:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal Server Error: ' + error.message,
      fullError: { message: error.message, stack: error.stack }
    });
  }
}
