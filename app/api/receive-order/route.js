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
import { classifyOrderCategoryAndSubCategory, classifySubmissionKind } from '../../../api/_orderClassification.js';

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
          /^(blocks|sections|steps|structuredblocks|formdata|fields|answers|details|extrafields|maindocument|documentsections)$/i.test(
            k.replace(/[^a-z0-9]/gi, '')
          ) ||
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

    const buildNormalized = (sourceData) => {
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
        initialOrderId
      ).toString().trim();
      const docketId = sourceData.docketId || sourceData.docket_id || sourceData.id || orderId;
      const clientName =
        pickNonGenericName(
          sourceData.clientName,
          sourceData.customerName,
          sourceData.party1?.fullName,
          sourceData.firstParty,
          formFields.clientName,
          formFields.customerName,
          formFields.applicantName,
          formFields.fullName,
          formFields.name,
          blockHints.fulllegalname,
          blockHints.fullname,
          blockHints.clientname,
          blockHints.customername,
          initialClientName
        ) || 'Client';
      const formName =
        sourceData.formName ||
        sourceData.docType ||
        sourceData.documentTitle ||
        sourceData.serviceName ||
        formFields.formName ||
        formFields.docType ||
        formFields.documentTitle ||
        blockHints.formname ||
        blockHints.doctype ||
        blockHints.documenttitle ||
        blockHints.servicename ||
        'Legal Service';
      const clientPhone =
        pickNonGenericName(
          sourceData.clientPhone,
          sourceData.party1?.phone,
          formFields.clientPhone,
          formFields.phone,
          formFields.mobile,
          blockHints.clientphone,
          blockHints.phone,
          blockHints.mobile
        ) || '';
      const clientEmail =
        pickNonGenericName(
          sourceData.clientEmail,
          sourceData.party1?.email,
          formFields.clientEmail,
          formFields.email,
          blockHints.clientemail,
          blockHints.email
        ) || '';
      const state =
        pickNonGenericName(sourceData.state, sourceData.legalData?.state, blockHints.state, blockHints.stateorut) || 'Delhi';
      const duty = Number(String(sourceData.stampDutyValue ?? sourceData.stampDutyAmount ?? blockHints.stampdutyvalue ?? blockHints.stampdutyamount ?? 500).replace(/[^0-9.]/g, '')) || 0;
      const nowIso = new Date().toISOString();

      const structuredBlocks =
        sourceData.structuredBlocks ||
        sourceData.legalData?.structuredBlocks ||
        sourceData.documentSections?.['Main Document']?.structuredBlocks ||
        sourceData.documentSections?.mainDocument?.structuredBlocks ||
        undefined;

      const completePayloadObject = {
        ...sourceData,
        id: orderId,
        orderId,
        docketId,
        clientName,
        clientPhone,
        clientEmail,
        formName,
        state,
        stampDutyAmount: duty,
        ...(Array.isArray(structuredBlocks) ? { structuredBlocks } : {})
      };

      const normalizedLegalData = sourceData.legalData
        ? {
            ...sourceData.legalData,
            state,
            ...(Array.isArray(structuredBlocks) && !sourceData.legalData.structuredBlocks ? { structuredBlocks } : {})
          }
        : {
            documentTitle: formName,
            party1: sourceData.party1 || { fullName: clientName, phone: clientPhone, email: clientEmail, address: '' },
            party2: sourceData.party2,
            clauses: sourceData.clauses,
            propertyDetails: sourceData.propertyDetails,
            state,
            ...(Array.isArray(structuredBlocks) ? { structuredBlocks } : {})
          };

      const { category: classifiedCategory, subCategory: classifiedSubCategory } = classifyOrderCategoryAndSubCategory({
        ...sourceData,
        formName,
        formType: sourceData.formType || sourceData.documentType || 'custom_document'
      });
      const resolvedSubCategory = classifiedSubCategory || sourceData.subCategory;
      const computedSubmissionKind = classifySubmissionKind({
        ...sourceData,
        category: classifiedCategory,
        subCategory: resolvedSubCategory,
        formName,
        legalData: normalizedLegalData,
        registrationData: sourceData.registrationData || null,
        rawPayload: completePayloadObject
      });
      completePayloadObject.submissionKind = computedSubmissionKind;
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
        category: classifiedCategory,
        state,
        stamp_duty_value: duty,
        status: 'received',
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

      return { orderId, clientName, formName, clientPhone, duty, completePayloadObject, fullFieldMap };
    };

    const useNeonMainDb = isNeonMainDocConfigured();
    const initialNorm = buildNormalized(decryptedData);

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID || '@Quadtrix_Ops_Alerts';
    const sendTelegramPromise = (async () => {
      if (!botToken) return;
      try {
        const msg = `🔔 *नया ऑर्डर आ चुका है!*\n\n• *ऑर्डर आईडी:* \`${initialNorm.orderId}\`\n• *क्लाइंट का नाम:* *${initialNorm.clientName}*\n• *सेवा / फॉर्म:* ${initialNorm.formName}\n• *मोबाइल नंबर:* ${initialNorm.clientPhone}\n• *स्टाम्प ड्यूटी:* ₹${initialNorm.duty}/-\n\n_✓ सारा डेटा प्रोसेस कर दिया गया है_`;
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

    const [initialMainSettled, aiSettled, proofSettled] = await Promise.allSettled([
      useNeonMainDb
        ? upsertMainDocumentOrderToNeon(initialNorm.fullFieldMap)
        : insertIntoPrimarySupabaseOrders(initialNorm.fullFieldMap, initialNorm.fullFieldMap),
      process.env.GEMINI_API_KEY?.trim()
        ? structureLegalDraftWithGemini(decryptedData, { timeoutMs: 3500, singleAttempt: true })
        : Promise.resolve({ aiFormatted: false, orderData: decryptedData }),
      consentProof
        ? saveConsentProofToSecondSupabase(consentProof)
        : Promise.resolve({ saved: false, error: null }),
      sendTelegramPromise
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

    const finalNorm = buildNormalized(decryptedData);
    let dbResult = initialMainSettled.status === 'fulfilled'
      ? initialMainSettled.value
      : { ok: false, networkError: true, error: { message: initialMainSettled.reason?.message || 'Main DB insert failed' } };

    if (!dbResult.ok || aiFormatted) {
      try {
        const updRes = useNeonMainDb
          ? await upsertMainDocumentOrderToNeon(finalNorm.fullFieldMap)
          : await insertIntoPrimarySupabaseOrders(finalNorm.fullFieldMap, finalNorm.fullFieldMap);
        if (updRes.ok || !dbResult.ok) dbResult = updRes;
      } catch {}
    }

    console.log('--- RECEIVED & DECRYPTED PAYLOAD (ORDER SANITIZED) ---', decryptedData);

    const mainDbSaved = Boolean(dbResult.ok);
    const dbBackend = useNeonMainDb ? 'Neon PostgreSQL' : 'Primary Supabase';
    const supabaseError = !dbResult.ok ? (dbResult.error || { message: `${dbBackend} insert failed` }) : null;
    if (!dbResult.ok) {
      console.warn(`[${dbBackend}] Main DB insert issue; returning graceful response:`, supabaseError);
    }

    return new Response(JSON.stringify({
      success: true,
      status: mainDbSaved ? 'PROCESSED_AND_STORED' : 'PROCESSED_DB_UNREACHABLE',
      orderId: finalNorm.orderId,
      clientName: finalNorm.clientName,
      formName: finalNorm.formName,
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
      order: dbResult.data?.[0] || finalNorm.completePayloadObject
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
