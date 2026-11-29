/**
 * Vercel Serverless Next.js API Route: /api/receive-order
 * File: app/api/receive-order/route.js
 */

import crypto from 'crypto';
import {
  extractAndSeparateConsentProof,
  saveConsentProofToSecondSupabase,
  isNeonProofConfigured
} from '../../../api/_consentProof.js';
import {
  insertIntoPrimarySupabaseOrders
} from '../../../api/_primarySupabase.js';
import {
  isNeonMainDocConfigured,
  upsertMainDocumentOrderToNeon
} from '../../../api/_neonMainDoc.js';
import { structureLegalDraftWithGemini } from '../../../api/_aiLegalDraft.js';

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

function decryptPayload(encryptedInput, privateKeyOrPass) {
  if (!privateKeyOrPass || !String(privateKeyOrPass).trim()) {
    throw new Error('Server configuration error: PRIVATE_KEY is missing.');
  }

  const trimmed = typeof encryptedInput === 'string' ? encryptedInput.trim() : JSON.stringify(encryptedInput);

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
    }
    const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, iv.subarray(0, 16));
    const decrypted = Buffer.concat([decipher.update(cipherBuf), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted);
  }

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

  const candidateKeys = deriveCandidate32ByteKeys(privateKeyOrPass);

  if (typeof encryptedInput === 'object' && encryptedInput !== null && encryptedInput.iv) {
    const cipherVal = encryptedInput.ciphertext || encryptedInput.encryptedData || encryptedInput.cipher || encryptedInput.data;
    if (cipherVal) {
      const parsed = tryAesPartsDecrypt(
        decodeBufferAuto(encryptedInput.iv),
        decodeBufferAuto(cipherVal),
        (encryptedInput.authTag || encryptedInput.tag) ? decodeBufferAuto(encryptedInput.authTag || encryptedInput.tag) : null,
        candidateKeys
      );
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
      const parsed = tryAesPartsDecrypt(decodeBufferAuto(parts[0]), decodeBufferAuto(parts[1]), decodeBufferAuto(parts[2]), candidateKeys);
      if (parsed !== null) return parsed;
    } else if (parts.length === 2) {
      const parsed = tryAesPartsDecrypt(decodeBufferAuto(parts[0]), decodeBufferAuto(parts[1]), null, candidateKeys);
      if (parsed !== null) return parsed;
    }
  }

  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (decoded.startsWith('{') || decoded.startsWith('[')) {
      return JSON.parse(decoded);
    }
  } catch {}

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return JSON.parse(trimmed);
  }

  throw new Error('Unrecognized encrypted payload format.');
}

function extractMainDocumentBlockHints(data) {
  const hints = {};
  const blocks =
    data?.structuredBlocks ||
    data?.legalData?.structuredBlocks ||
    data?.documentSections?.['Main Document']?.structuredBlocks ||
    data?.documentSections?.mainDocument?.structuredBlocks ||
    [];
  if (!Array.isArray(blocks)) return hints;
  for (const blk of blocks) {
    if (!blk || typeof blk !== 'object') continue;
    const sources = [blk.fields, blk.data, blk.values, blk.items, blk.rows];
    for (const src of sources) {
      if (!src) continue;
      if (Array.isArray(src)) {
        for (const item of src) {
          if (!item || typeof item !== 'object') continue;
          const k = String(item.key || item.name || item.label || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const v = item.value ?? item.text ?? item.content;
          if (k && v !== undefined && v !== null && String(v).trim() !== '') hints[k] = v;
        }
      } else if (typeof src === 'object') {
        for (const [rk, rv] of Object.entries(src)) {
          const k = String(rk).toLowerCase().replace(/[^a-z0-9]/g, '');
          if (k && rv !== undefined && rv !== null && String(rv).trim() !== '') hints[k] = rv;
        }
      }
    }
  }
  return hints;
}

export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-hmac-secret, x-submission-signature, x-hmac-signature, website_secret_key'
    }
  });
}

export async function GET() {
  return new Response(JSON.stringify({
    success: true,
    status: 'active',
    endpoint: '/api/receive-order',
    message: 'Website B Inbound Order Receiver is active and ready for POST requests.'
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
  });
}

export async function POST(request) {
  try {
    let body = {};
    try { body = await request.json(); } catch { body = {}; }
    const payload = body.payload !== undefined ? body.payload : body;

    const candidateKeys = [
      request.headers.get('x-private-key'),
      request.headers.get('x-master-key'),
      body.key,
      body.privateKey,
      process.env.PRIVATE_KEY,
      process.env.PRIVATE_DECRYPTION_KEY,
      process.env.MASTER_ENCRYPTION_KEY,
      process.env.MASTER_KEY
    ].filter(Boolean);

    let decryptedData = null;
    if (typeof payload === 'object' && payload !== null && !payload.cipher && !payload.ciphertext && !payload.encryptedData && !payload.encKey) {
      decryptedData = payload;
    }
    if (!decryptedData) {
      for (const k of candidateKeys) {
        try {
          const out = decryptPayload(payload, k);
          if (out && typeof out === 'object') { decryptedData = out; break; }
        } catch {}
      }
    }
    if (!decryptedData || typeof decryptedData !== 'object') {
      decryptedData = (typeof payload === 'object' && payload !== null) ? payload : { rawInput: payload };
    }

    const rawIp = String(request.headers.get('x-forwarded-for') || '').trim();
    const clientIp = rawIp.includes(',') ? rawIp.split(',')[0].trim() : rawIp;
    const userAgent = request.headers.get('user-agent') || '';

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
    const initialOrderIdHint = (
      decryptedData.orderId ||
      decryptedData.id ||
      decryptedData.docketId ||
      initialHints.orderid ||
      ''
    ).toString().trim();
    const initialClientNameHint = pickNonGenericName(
      decryptedData.clientName,
      decryptedData.customerName,
      decryptedData.party1?.fullName,
      decryptedData.firstParty,
      initialFormFields.clientName,
      initialFormFields.customerName,
      initialFormFields.applicantName,
      initialFormFields.fullName,
      initialFormFields.name,
      initialHints.clientname,
      initialHints.customername
    );

    const { consentProof, sanitizedOrderData } = extractAndSeparateConsentProof(decryptedData, {
      clientIp,
      userAgent,
      orderIdHint: initialOrderIdHint || undefined,
      clientNameHint: initialClientNameHint || undefined
    });
    decryptedData = sanitizedOrderData;

    const initialOrderId = (
      initialOrderIdHint ||
      consentProof?.documentId ||
      consentProof?.draftReferenceId ||
      ''
    ).toString().trim() || `CTC-2026-${Math.floor(2020 + Math.random() * 8000)}`;
    const initialClientName = initialClientNameHint || pickNonGenericName(consentProof?.customerName) || 'Client';

    if (consentProof) {
      consentProof.orderId = initialOrderId;
      if (!consentProof.documentId) consentProof.documentId = initialOrderId;
      if (!consentProof.customerName || consentProof.customerName === 'Client') {
        consentProof.customerName = initialClientName;
      }
      if (consentProof.rawProof) {
        consentProof.rawProof.documentId = consentProof.documentId;
        consentProof.rawProof.customerName = consentProof.customerName;
      }
    }

    const [aiSettled, proofSettled] = await Promise.allSettled([
      process.env.GEMINI_API_KEY?.trim()
        ? structureLegalDraftWithGemini(decryptedData, { timeoutMs: 3500, singleAttempt: true })
        : Promise.resolve({ aiFormatted: false, orderData: decryptedData }),
      consentProof
        ? saveConsentProofToSecondSupabase(consentProof)
        : Promise.resolve({ saved: false, error: null })
    ]);

    let aiFormatted = false;
    if (aiSettled.status === 'fulfilled' && aiSettled.value?.aiFormatted) {
      decryptedData = aiSettled.value.orderData;
      aiFormatted = true;
    }

    const consentProofSaveRes = proofSettled.status === 'fulfilled'
      ? (proofSettled.value || { saved: false, error: null })
      : { saved: false, error: { message: proofSettled.reason?.message || 'Consent proof insert failed' } };
    if (consentProof && isNeonProofConfigured() && !consentProofSaveRes.saved) {
      console.error('NEON PROOF POSTGRESQL INSERT ERROR:', consentProofSaveRes.error);
    }

    console.log('--- RECEIVED & DECRYPTED PAYLOAD (ORDER SANITIZED) ---', decryptedData);

    const blockHints = extractMainDocumentBlockHints(decryptedData);
    const formFields =
      (decryptedData.formData && typeof decryptedData.formData === 'object' ? decryptedData.formData : null) ||
      (decryptedData.fields && typeof decryptedData.fields === 'object' ? decryptedData.fields : null) ||
      (decryptedData.answers && typeof decryptedData.answers === 'object' ? decryptedData.answers : null) ||
      {};
    const orderId = (
      decryptedData.orderId ||
      decryptedData.id ||
      decryptedData.docketId ||
      blockHints.orderid ||
      initialOrderId
    ).toString().trim();
    const docketId = decryptedData.docketId || decryptedData.docket_id || decryptedData.id || orderId;
    const clientName =
      pickNonGenericName(
        decryptedData.clientName,
        decryptedData.customerName,
        decryptedData.party1?.fullName,
        decryptedData.firstParty,
        formFields.clientName,
        formFields.customerName,
        formFields.applicantName,
        formFields.fullName,
        formFields.name,
        blockHints.clientname,
        blockHints.customername,
        initialClientName
      ) || 'Client';
    const formName = decryptedData.formName || decryptedData.documentTitle || formFields.formName || formFields.documentTitle || blockHints.formname || blockHints.documenttitle || 'Legal Service';
    const clientPhone = decryptedData.clientPhone || decryptedData.party1?.phone || formFields.clientPhone || formFields.phone || formFields.mobile || blockHints.clientphone || blockHints.phone || 'Not Provided';
    const duty = Number(decryptedData.stampDutyValue ?? decryptedData.stampDutyAmount ?? blockHints.stampdutyvalue ?? blockHints.stampdutyamount ?? 500) || 0;
    const nowIso = new Date().toISOString();

    const structuredBlocks =
      decryptedData.structuredBlocks ||
      decryptedData.legalData?.structuredBlocks ||
      decryptedData.documentSections?.['Main Document']?.structuredBlocks ||
      decryptedData.documentSections?.mainDocument?.structuredBlocks ||
      undefined;

    const completePayloadObject = {
      ...decryptedData,
      id: orderId,
      orderId,
      docketId,
      clientName,
      clientPhone,
      formName,
      stampDutyAmount: duty,
      ...(Array.isArray(structuredBlocks) ? { structuredBlocks } : {})
    };

    const normalizedLegalData = decryptedData.legalData
      ? {
          ...decryptedData.legalData,
          ...(Array.isArray(structuredBlocks) && !decryptedData.legalData.structuredBlocks ? { structuredBlocks } : {})
        }
      : {
          documentTitle: formName,
          party1: decryptedData.party1,
          party2: decryptedData.party2,
          clauses: decryptedData.clauses,
          propertyDetails: decryptedData.propertyDetails,
          state: decryptedData.state,
          ...(Array.isArray(structuredBlocks) ? { structuredBlocks } : {})
        };

    const fullFieldMap = {
      id: orderId,
      docket_id: docketId,
      customer_name: clientName,
      reference_code: decryptedData.referenceCode || `WA-RECV-${Date.now()}`,
      client_name: clientName,
      client_phone: clientPhone,
      client_email: decryptedData.clientEmail || '',
      form_name: formName,
      category: decryptedData.category || 'legal',
      stamp_duty_value: duty,
      status: 'received',
      legal_data: normalizedLegalData,
      registration_data: decryptedData.registrationData || null,
      raw_payload: completePayloadObject,
      payload: completePayloadObject,
      order_data: completePayloadObject,
      created_at: decryptedData.createdAt || nowIso,
      updated_at: nowIso,
      source: body.source || 'Website A'
    };

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID || '@Quadtrix_Ops_Alerts';
    const sendTelegramPromise = (async () => {
      if (!botToken) return;
      try {
        const msg = `🔔 *नया ऑर्डर आ चुका है!*\n\n• *ऑर्डर आईडी:* \`${orderId}\`\n• *क्लाइंट का नाम:* *${clientName}*\n• *सेवा / फॉर्म:* ${formName}\n• *मोबाइल नंबर:* ${clientPhone}\n• *स्टाम्प ड्यूटी:* ₹${duty}/-\n\n_✓ सारा डेटा प्रोसेस कर दिया गया है_`;
        const tgCtrl = new AbortController();
        const tgTimer = setTimeout(() => tgCtrl.abort(), 2500);
        const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: tgChatId, text: msg, parse_mode: 'Markdown' }),
          signal: tgCtrl.signal
        }).finally(() => clearTimeout(tgTimer));
        if (!tgRes.ok) console.error('TELEGRAM API ERROR:', await tgRes.text());
      } catch (tgErr) {
        console.error('TELEGRAM NOTIFICATION ERROR:', tgErr);
      }
    })();

    const useNeonMainDb = isNeonMainDocConfigured();
    const [primaryDbSettled] = await Promise.allSettled([
      useNeonMainDb
        ? upsertMainDocumentOrderToNeon(fullFieldMap)
        : insertIntoPrimarySupabaseOrders(fullFieldMap, fullFieldMap),
      sendTelegramPromise
    ]);

    const dbResult = primaryDbSettled.status === 'fulfilled'
      ? primaryDbSettled.value
      : { ok: false, networkError: true, error: { message: primaryDbSettled.reason?.message || 'Main DB insert failed' } };
    const mainDbSaved = Boolean(dbResult.ok);
    const dbBackend = useNeonMainDb ? 'Neon PostgreSQL' : 'Primary Supabase';
    const supabaseError = !dbResult.ok ? (dbResult.error || { message: `${dbBackend} insert failed` }) : null;
    if (!dbResult.ok) {
      console.warn(`[${dbBackend}] Main DB insert issue; returning graceful response:`, supabaseError);
    }

    return new Response(JSON.stringify({
      success: true,
      status: mainDbSaved ? 'PROCESSED_AND_STORED' : 'PROCESSED_DB_UNREACHABLE',
      orderId,
      clientName,
      formName,
      mainDbBackend: dbBackend,
      mainDbSaved,
      supabaseSaved: mainDbSaved,
      rawPayloadSaved: mainDbSaved,
      supabaseWarning: !mainDbSaved ? (supabaseError?.message || `${dbBackend} unreachable`) : null,
      supabaseError,
      consentProofDetected: Boolean(consentProof),
      consentProofSaved: consentProofSaveRes.saved,
      consentId: consentProof?.consentId || null,
      draftReferenceId: consentProof?.draftReferenceId || null,
      consentProofError: consentProofSaveRes.error || null,
      aiFormatted,
      order: dbResult.data?.[0] || completePayloadObject
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  } catch (err) {
    console.error('API Error in /app/api/receive-order:', err);
    return new Response(JSON.stringify({ success: false, error: err.message, fullError: err }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
