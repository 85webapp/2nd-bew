/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Consent Proof Extraction, Separation, Second-Supabase Append-Only Persistence & PDF Generation
 * Keeps consent checkboxes and consentProof strictly separate from main order/agreement/debit records.
 */

import crypto from 'crypto';
import PDFDocument from 'pdfkit';

export interface ConsentCheckboxes {
  checkbox1: boolean;
  checkbox2: boolean;
  checkbox3: boolean;
  checkbox4: boolean;
  checkbox5: boolean;
  allAccepted: boolean;
  labels?: Record<string, string>;
}

export interface ConsentProofRecord {
  id: string;
  consentId: string;
  draftReferenceId: string;
  documentId: string;
  documentType: string;
  orderId?: string;
  customerName: string;
  checkboxes: ConsentCheckboxes;
  noticeVersion: string;
  actionEvent: string;
  clientTimestamp: string;
  serverTimestampUTC: string;
  serverTimestampIST: string;
  receivedTimestampUTC: string;
  receivedTimestampIST: string;
  userAgent: string;
  ipAddress: string;
  rawProof?: Record<string, any>;
  createdAt: string;
  storageProvider?: string;
}

const CONSENT_STRIP_KEYS = new Set([
  'consentproof',
  'consent_proof',
  'proof',
  'proofdata',
  'proof_data',
  'consentdata',
  'consent_data',
  'consentlog',
  'consent_log',
  'consentmetadata',
  'consent_metadata',
  'consentcheckboxes',
  'consent_checkboxes',
  'consentid',
  'consent_id',
  'noticeversion',
  'notice_version',
  'actionevent',
  'action_event',
  'clienttimestamp',
  'client_timestamp',
  'servertimestamputc',
  'server_timestamp_utc',
  'servertimestampist',
  'server_timestamp_ist',
  'draftreferenceid',
  'draft_reference_id',
  'proofofdocument',
  'proof_of_document',
  'proofdocument',
  'checkbox1',
  'checkbox2',
  'checkbox3',
  'checkbox4',
  'checkbox5',
  'allaccepted',
  'all_accepted'
]);

const CHECKBOX_SUB_KEYS = new Set([
  'checkbox1',
  'checkbox2',
  'checkbox3',
  'checkbox4',
  'checkbox5',
  'cb1',
  'cb2',
  'cb3',
  'cb4',
  'cb5',
  'allaccepted',
  'all_accepted'
]);

function normKey(k: string): string {
  return String(k || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function formatTimestampIST(isoOrDate?: string | Date): string {
  try {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }) + ' IST';
  } catch {
    return '';
  }
}

function toBool(val: any): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return s === 'true' || s === '1' || s === 'yes' || s === 'checked' || s === 'accepted' || s === 'on';
  }
  if (val && typeof val === 'object') {
    return toBool(val.checked ?? val.accepted ?? val.value ?? val.selected ?? val.ticked);
  }
  return false;
}

function extractLabel(val: any): string | undefined {
  if (val && typeof val === 'object') {
    const lbl = val.label || val.title || val.text || val.description;
    if (typeof lbl === 'string' && lbl.trim()) return lbl.trim();
  }
  return undefined;
}

/**
 * Deeply clones an order payload while removing all consent proof & consent checkbox keys
 * so they are never persisted in the main orders / legal_data / raw_payload records.
 */
export function stripConsentFromOrderPayload<T>(input: T): T {
  if (!input || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripConsentFromOrderPayload(item)) as unknown as T;
  }

  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(input as Record<string, any>)) {
    const nk = normKey(k);
    if (CONSENT_STRIP_KEYS.has(nk)) {
      continue;
    }

    if (nk === 'checkboxes' && v && typeof v === 'object' && !Array.isArray(v)) {
      const cleanedBoxes: Record<string, any> = {};
      for (const [bk, bv] of Object.entries(v)) {
        if (!CHECKBOX_SUB_KEYS.has(normKey(bk))) {
          cleanedBoxes[bk] = bv;
        }
      }
      if (Object.keys(cleanedBoxes).length > 0) {
        out[k] = cleanedBoxes;
      }
      continue;
    }

    if (nk === 'documentsections' && Array.isArray(v)) {
      const keptSections = v
        .filter((sec) => {
          if (!sec || typeof sec !== 'object') return true;
          const secLabel = normKey(sec.title || sec.name || sec.section || sec.type || sec.id || '');
          return !secLabel.includes('proofofdocument') && secLabel !== 'proofdocument' && !secLabel.includes('consentproof');
        })
        .map((sec) => stripConsentFromOrderPayload(sec));
      if (keptSections.length > 0) {
        out[k] = keptSections;
      }
      continue;
    }

    if (v && typeof v === 'object') {
      out[k] = stripConsentFromOrderPayload(v);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function findDocumentSection(sections: any, targets: string[]): Record<string, any> | null {
  if (!sections || typeof sections !== 'object') return null;
  if (Array.isArray(sections)) {
    for (const item of sections) {
      if (!item || typeof item !== 'object') continue;
      const label = normKey(item.title || item.name || item.section || item.type || item.id || '');
      if (targets.some((t) => label === t || label.includes(t))) {
        return item;
      }
    }
    return null;
  }
  for (const [k, v] of Object.entries(sections)) {
    const nk = normKey(k);
    if (targets.some((t) => nk === t || nk.includes(t)) && v && typeof v === 'object') {
      return v as Record<string, any>;
    }
  }
  return null;
}

function flattenBlockFields(sectionOrBlocks: any): Record<string, any> {
  const flat: Record<string, any> = {};
  const blocks = Array.isArray(sectionOrBlocks)
    ? sectionOrBlocks
    : Array.isArray(sectionOrBlocks?.structuredBlocks)
      ? sectionOrBlocks.structuredBlocks
      : Array.isArray(sectionOrBlocks?.blocks)
        ? sectionOrBlocks.blocks
        : [];
  for (const blk of blocks) {
    if (!blk || typeof blk !== 'object') continue;
    const sources = [blk.fields, blk.data, blk.values, blk.items, blk.rows];
    for (const src of sources) {
      if (!src) continue;
      if (Array.isArray(src)) {
        for (const entry of src) {
          if (entry && typeof entry === 'object') {
            const k = entry.key || entry.name || entry.field || entry.label || entry.title;
            const v = entry.value ?? entry.checked ?? entry.accepted ?? entry.text ?? entry.content;
            if (k && v !== undefined) {
              flat[normKey(k)] = v;
              flat[String(k)] = v;
            }
          }
        }
      } else if (typeof src === 'object') {
        for (const [k, v] of Object.entries(src)) {
          if (v !== undefined) {
            flat[normKey(k)] = v;
            flat[k] = v;
          }
        }
      }
    }
  }
  return flat;
}

/**
 * Extracts consentProof + checkboxes from the decrypted Website A combined payload
 * and returns both the normalized ConsentProofRecord and a sanitized order payload.
 */
export function extractAndSeparateConsentProof(
  decryptedData: Record<string, any>,
  context: {
    clientIp?: string;
    userAgent?: string;
    orderIdHint?: string;
    clientNameHint?: string;
    formNameHint?: string;
  } = {}
): { consentProof: ConsentProofRecord | null; sanitizedOrderData: Record<string, any> } {
  if (!decryptedData || typeof decryptedData !== 'object') {
    return { consentProof: null, sanitizedOrderData: decryptedData };
  }

  const rawSections =
    decryptedData.documentSections ||
    decryptedData.document_sections ||
    decryptedData.sections ||
    null;

  const mainDocSection = findDocumentSection(rawSections, ['maindocument', 'maindoc', 'document']);
  const proofDocSection = findDocumentSection(rawSections, ['proofofdocument', 'proofdocument', 'consentproof', 'proof']);

  // Support explicit two-part envelopes such as:
  // { documentData: {...}, consentProof: {...} } or { documentSections: { "Main Document": ..., "Proof of Document": ... } }
  const part1Wrapper =
    (decryptedData.documentData && typeof decryptedData.documentData === 'object' ? decryptedData.documentData : null) ||
    (decryptedData.document_data && typeof decryptedData.document_data === 'object' ? decryptedData.document_data : null) ||
    (decryptedData.orderData && typeof decryptedData.orderData === 'object' ? decryptedData.orderData : null) ||
    (decryptedData.order_data && typeof decryptedData.order_data === 'object' ? decryptedData.order_data : null) ||
    (decryptedData.order && typeof decryptedData.order === 'object' ? decryptedData.order : null) ||
    (decryptedData.part1 && typeof decryptedData.part1 === 'object' && (decryptedData.part2 || decryptedData.consentProof || decryptedData.proof || proofDocSection)
      ? decryptedData.part1
      : null);

  const mainDocBlocks =
    mainDocSection?.structuredBlocks ||
    mainDocSection?.blocks ||
    decryptedData.structuredBlocks ||
    decryptedData.legalData?.structuredBlocks ||
    part1Wrapper?.structuredBlocks ||
    null;

  const orderSourceBase: Record<string, any> = part1Wrapper
    ? {
        ...part1Wrapper,
        ...(decryptedData.id && !part1Wrapper.id ? { id: decryptedData.id } : {}),
        ...(decryptedData.orderId && !part1Wrapper.orderId ? { orderId: decryptedData.orderId } : {}),
        ...(decryptedData.source && !part1Wrapper.source ? { source: decryptedData.source } : {}),
        ...(rawSections && !part1Wrapper.documentSections ? { documentSections: rawSections } : {})
      }
    : decryptedData;

  const orderSource: Record<string, any> = mainDocSection && typeof mainDocSection === 'object' && !Array.isArray(mainDocSection)
    ? {
        ...mainDocSection,
        ...orderSourceBase,
        ...(Array.isArray(mainDocBlocks) ? { structuredBlocks: mainDocBlocks } : {})
      }
    : {
        ...orderSourceBase,
        ...(Array.isArray(mainDocBlocks) ? { structuredBlocks: mainDocBlocks } : {})
      };

  const formDataObj =
    (orderSource.formData && typeof orderSource.formData === 'object' ? orderSource.formData : null) ||
    (orderSource.fields && typeof orderSource.fields === 'object' ? orderSource.fields : null) ||
    (orderSource.answers && typeof orderSource.answers === 'object' ? orderSource.answers : null) ||
    {};

  const proofDocFlat = proofDocSection ? flattenBlockFields(proofDocSection) : {};

  const rawCp =
    decryptedData.consentProof ||
    decryptedData.consent_proof ||
    decryptedData.proofData ||
    decryptedData.proof_data ||
    decryptedData.proof ||
    proofDocSection?.consentProof ||
    proofDocSection?.consent_proof ||
    proofDocSection ||
    decryptedData.consentData ||
    decryptedData.consent_data ||
    decryptedData.consentLog ||
    decryptedData.consent_log ||
    decryptedData.consentMetadata ||
    (decryptedData.part2 && typeof decryptedData.part2 === 'object' && !decryptedData.part2.fullName && (decryptedData.part2.checkboxes || decryptedData.part2.checkbox1 !== undefined || decryptedData.part2.consentId || decryptedData.part2.draftReferenceId)
      ? decryptedData.part2
      : null) ||
    formDataObj.consentProof ||
    formDataObj.consent_proof ||
    null;

  const cpObj: Record<string, any> = rawCp && typeof rawCp === 'object' && !Array.isArray(rawCp) ? rawCp : {};

  const cbContainer =
    cpObj.checkboxes ||
    cpObj.consentCheckboxes ||
    proofDocSection?.checkboxes ||
    proofDocSection?.consentCheckboxes ||
    decryptedData.consentCheckboxes ||
    decryptedData.consent_checkboxes ||
    formDataObj.consentCheckboxes ||
    (decryptedData.checkboxes && typeof decryptedData.checkboxes === 'object' ? decryptedData.checkboxes : null) ||
    {};

  const hasConsentSignals = Boolean(
    rawCp ||
      proofDocSection ||
      decryptedData.consentCheckboxes ||
      decryptedData.consent_checkboxes ||
      decryptedData.consentId ||
      decryptedData.consent_id ||
      decryptedData.draftReferenceId ||
      decryptedData.draft_reference_id ||
      decryptedData.noticeVersion ||
      decryptedData.notice_version ||
      decryptedData.actionEvent ||
      decryptedData.action_event ||
      decryptedData.checkbox1 !== undefined ||
      decryptedData.checkbox2 !== undefined ||
      decryptedData.checkbox3 !== undefined ||
      decryptedData.checkbox4 !== undefined ||
      decryptedData.checkbox5 !== undefined ||
      decryptedData.allAccepted !== undefined ||
      cbContainer.checkbox1 !== undefined ||
      cbContainer.allAccepted !== undefined ||
      proofDocFlat.checkbox1 !== undefined ||
      proofDocFlat.allaccepted !== undefined
  );

  const sanitizedOrderData = stripConsentFromOrderPayload(orderSource);
  if (sanitizedOrderData && typeof sanitizedOrderData === 'object') {
    delete sanitizedOrderData.part2;
    delete sanitizedOrderData.proofOfDocument;
    delete sanitizedOrderData.proof_of_document;
    delete sanitizedOrderData['Proof of Document'];
    if (Array.isArray(mainDocBlocks) && mainDocBlocks.length > 0) {
      sanitizedOrderData.structuredBlocks = stripConsentFromOrderPayload(mainDocBlocks);
    }
  }

  if (!hasConsentSignals) {
    return { consentProof: null, sanitizedOrderData };
  }

  const rawCb1 = cbContainer.checkbox1 ?? cbContainer.cb1 ?? cpObj.checkbox1 ?? proofDocFlat.checkbox1 ?? decryptedData.checkbox1 ?? formDataObj.checkbox1;
  const rawCb2 = cbContainer.checkbox2 ?? cbContainer.cb2 ?? cpObj.checkbox2 ?? proofDocFlat.checkbox2 ?? decryptedData.checkbox2 ?? formDataObj.checkbox2;
  const rawCb3 = cbContainer.checkbox3 ?? cbContainer.cb3 ?? cpObj.checkbox3 ?? proofDocFlat.checkbox3 ?? decryptedData.checkbox3 ?? formDataObj.checkbox3;
  const rawCb4 = cbContainer.checkbox4 ?? cbContainer.cb4 ?? cpObj.checkbox4 ?? proofDocFlat.checkbox4 ?? decryptedData.checkbox4 ?? formDataObj.checkbox4;
  const rawCb5 = cbContainer.checkbox5 ?? cbContainer.cb5 ?? cpObj.checkbox5 ?? proofDocFlat.checkbox5 ?? decryptedData.checkbox5 ?? formDataObj.checkbox5;
  const rawAll =
    cbContainer.allAccepted ??
    cbContainer.all_accepted ??
    cpObj.allAccepted ??
    cpObj.all_accepted ??
    proofDocFlat.allaccepted ??
    decryptedData.allAccepted ??
    decryptedData.all_accepted ??
    formDataObj.allAccepted;

  const cb1 = toBool(rawCb1);
  const cb2 = toBool(rawCb2);
  const cb3 = toBool(rawCb3);
  const cb4 = toBool(rawCb4);
  const cb5 = toBool(rawCb5);
  const allAccepted = rawAll !== undefined ? toBool(rawAll) : cb1 && cb2 && cb3 && cb4 && cb5;

  const labels: Record<string, string> = {};
  const labelSources = [
    ['checkbox1', rawCb1],
    ['checkbox2', rawCb2],
    ['checkbox3', rawCb3],
    ['checkbox4', rawCb4],
    ['checkbox5', rawCb5]
  ] as const;
  for (const [key, src] of labelSources) {
    const lbl = extractLabel(src) || cpObj.checkboxLabels?.[key] || cpObj.labels?.[key];
    if (typeof lbl === 'string' && lbl.trim()) {
      labels[key] = lbl.trim();
    }
  }

  const nowUtc = new Date().toISOString();
  const nowIst = formatTimestampIST(nowUtc);

  const party1 = orderSource.legalData?.party1 || orderSource.party1 || decryptedData.legalData?.party1 || decryptedData.party1 || {};
  const party2 = orderSource.legalData?.party2 || orderSource.party2 || decryptedData.legalData?.party2 || decryptedData.party2 || {};

  const customerName = String(
    cpObj.customerName ||
      cpObj.customer_name ||
      cpObj.clientName ||
      cpObj.userName ||
      context.clientNameHint ||
      orderSource.clientName ||
      orderSource.customerName ||
      decryptedData.clientName ||
      decryptedData.customerName ||
      party1.fullName ||
      party1.name ||
      orderSource.registrationData?.applicantName ||
      party2.fullName ||
      'Client'
  ).trim();

  const draftReferenceId = String(
    cpObj.draftReferenceId ||
      cpObj.draft_reference_id ||
      proofDocFlat.draftreferenceid ||
      decryptedData.draftReferenceId ||
      decryptedData.draft_reference_id ||
      formDataObj.draftReferenceId ||
      (String(decryptedData.orderId || decryptedData.id || '').startsWith('cot_') ? (decryptedData.orderId || decryptedData.id) : '') ||
      ''
  ).trim();

  const documentId = String(
    cpObj.documentId ||
      cpObj.document_id ||
      proofDocFlat.documentid ||
      decryptedData.documentId ||
      decryptedData.document_id ||
      context.orderIdHint ||
      decryptedData.orderId ||
      decryptedData.id ||
      draftReferenceId ||
      ''
  ).trim();

  const documentType = String(
    cpObj.documentType ||
      cpObj.document_type ||
      decryptedData.documentType ||
      decryptedData.formType ||
      decryptedData.legalData?.documentType ||
      context.formNameHint ||
      decryptedData.formName ||
      'Legal Document'
  ).trim();

  const consentId = String(
    cpObj.consentId ||
      cpObj.consent_id ||
      cpObj.id ||
      decryptedData.consentId ||
      decryptedData.consent_id ||
      `CP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
  ).trim();

  const serverTimestampUTC = String(
    cpObj.serverTimestampUTC ||
      cpObj.server_timestamp_utc ||
      decryptedData.serverTimestampUTC ||
      decryptedData.server_timestamp_utc ||
      nowUtc
  ).trim();

  const serverTimestampIST = String(
    cpObj.serverTimestampIST ||
      cpObj.server_timestamp_ist ||
      decryptedData.serverTimestampIST ||
      decryptedData.server_timestamp_ist ||
      formatTimestampIST(serverTimestampUTC) ||
      nowIst
  ).trim();

  const clientTimestamp = String(
    cpObj.clientTimestamp ||
      cpObj.client_timestamp ||
      decryptedData.clientTimestamp ||
      decryptedData.client_timestamp ||
      ''
  ).trim();

  const noticeVersion = String(
    cpObj.noticeVersion ||
      cpObj.notice_version ||
      decryptedData.noticeVersion ||
      decryptedData.notice_version ||
      'v1.0'
  ).trim();

  const actionEvent = String(
    cpObj.actionEvent ||
      cpObj.action_event ||
      decryptedData.actionEvent ||
      decryptedData.action_event ||
      'I Agree & Submit'
  ).trim();

  const userAgent = String(
    cpObj.userAgent ||
      cpObj.user_agent ||
      decryptedData.userAgent ||
      decryptedData.user_agent ||
      context.userAgent ||
      ''
  ).trim();

  const ipAddress = String(
    cpObj.ipAddress ||
      cpObj.ip_address ||
      decryptedData.ipAddress ||
      decryptedData.ip_address ||
      context.clientIp ||
      ''
  ).trim();

  const recordId = `proof_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const consentProof: ConsentProofRecord = {
    id: recordId,
    consentId,
    draftReferenceId,
    documentId,
    documentType,
    orderId: context.orderIdHint || decryptedData.orderId || decryptedData.id || documentId || undefined,
    customerName,
    checkboxes: {
      checkbox1: cb1,
      checkbox2: cb2,
      checkbox3: cb3,
      checkbox4: cb4,
      checkbox5: cb5,
      allAccepted,
      ...(Object.keys(labels).length > 0 ? { labels } : {})
    },
    noticeVersion,
    actionEvent,
    clientTimestamp,
    serverTimestampUTC,
    serverTimestampIST,
    receivedTimestampUTC: nowUtc,
    receivedTimestampIST: nowIst,
    userAgent,
    ipAddress,
    rawProof: {
      ...cpObj,
      consentId,
      draftReferenceId,
      documentId,
      documentType,
      customerName,
      checkboxes: {
        checkbox1: cb1,
        checkbox2: cb2,
        checkbox3: cb3,
        checkbox4: cb4,
        checkbox5: cb5,
        allAccepted,
        ...(Object.keys(labels).length > 0 ? { labels } : {})
      },
      noticeVersion,
      actionEvent,
      clientTimestamp,
      serverTimestampUTC,
      serverTimestampIST,
      receivedTimestampUTC: nowUtc,
      receivedTimestampIST: nowIst,
      userAgent,
      ipAddress
    },
    createdAt: serverTimestampUTC || nowUtc
  };

  return { consentProof, sanitizedOrderData };
}

function extractProofSupabaseUrl(raw: string | undefined): string {
  let cleanUrl = String(raw || '').trim();
  if (!cleanUrl) return '';
  if ((cleanUrl.startsWith('"') && cleanUrl.endsWith('"')) || (cleanUrl.startsWith("'") && cleanUrl.endsWith("'"))) {
    cleanUrl = cleanUrl.slice(1, -1).trim();
  }
  if (/^postgres(ql)?:\/\//i.test(cleanUrl) || !cleanUrl.startsWith('http')) {
    const dbMatch = cleanUrl.match(/db\.([a-z0-9-]+)\.supabase\.co/i);
    if (dbMatch && dbMatch[1]) return `https://${dbMatch[1]}.supabase.co`;
    const poolerMatch = cleanUrl.match(/postgres\.([a-z0-9]{12,32})[:@]/i);
    if (poolerMatch && poolerMatch[1]) return `https://${poolerMatch[1]}.supabase.co`;
    if (/^[a-z0-9-]+\.supabase\.co/i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;
  }
  return cleanUrl.replace(/\/+$/, '');
}

const DEAD_PROOF_HOST_CACHE = new Map<string, { until: number; code: string; message: string }>();
const DEAD_PROOF_HOST_TTL_MS = 60_000;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 3200): Promise<Response> {
  let origin = '';
  try {
    origin = new URL(url).origin;
    const cached = DEAD_PROOF_HOST_CACHE.get(origin);
    if (cached && Date.now() <= cached.until) {
      const err: any = new Error(cached.message);
      err.code = cached.code;
      throw err;
    }
  } catch (e: any) {
    if (e?.code) throw e;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err: any) {
    const code = err?.cause?.code || err?.code || '';
    if (origin && /ENOTFOUND|EAI_AGAIN|ECONNREFUSED/i.test(`${code} ${err?.message || ''}`)) {
      DEAD_PROOF_HOST_CACHE.set(origin, {
        until: Date.now() + DEAD_PROOF_HOST_TTL_MS,
        code,
        message: err?.message || 'Second Supabase host unreachable'
      });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves credentials for the SECOND Supabase/Postgres instance dedicated strictly to consent proofs.
 * Never collides with primary SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY.
 */
export function resolveProofSupabaseCredentials(): {
  cleanUrl: string;
  key: string;
  tableName: string;
} {
  const rawUrl =
    process.env.SECOND_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SECOND_SUPABASE_URL ||
    process.env.VITE_SECOND_SUPABASE_URL ||
    process.env.SECOND_SUPABASE_REST_URL ||
    process.env.PROOF_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_PROOF_SUPABASE_URL ||
    process.env.CONSENT_SUPABASE_URL ||
    process.env.SUPABASE_PROOF_URL ||
    process.env.SECOND_SUPABASE_CONNECTION_STRING ||
    process.env.PROOF_SUPABASE_CONNECTION_STRING ||
    process.env.CONSENT_SUPABASE_CONNECTION_STRING ||
    process.env.SECOND_DATABASE_URL ||
    process.env.PROOF_DATABASE_URL ||
    '';

  const key =
    process.env.SECOND_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SECOND_SUPABASE_ANON_KEY ||
    process.env.SECOND_SUPABASE_KEY ||
    process.env.PROOF_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CONSENT_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.PROOF_SUPABASE_ANON_KEY ||
    process.env.CONSENT_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PROOF_ANON_KEY ||
    '';

  const tableName = (process.env.SECOND_SUPABASE_TABLE || process.env.PROOF_SUPABASE_TABLE || 'consent_proof_logs').trim();
  const cleanUrl = extractProofSupabaseUrl(rawUrl);

  return { cleanUrl, key: key.trim(), tableName };
}

async function getProofTableColumns(cleanUrl: string, key: string, tableName: string): Promise<Set<string> | null> {
  try {
    const res = await fetchWithTimeout(
      `${cleanUrl}/rest/v1/`,
      {
        method: 'GET',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: 'application/openapi+json'
        }
      },
      2000
    );
    if (!res.ok) return null;
    const spec = await res.json();
    const props =
      spec?.definitions?.[tableName]?.properties ||
      spec?.components?.schemas?.[tableName]?.properties;
    if (props && typeof props === 'object') {
      return new Set(Object.keys(props));
    }
  } catch {
    // ignore introspection error
  }
  return null;
}

/**
 * Append-only insert into the SECOND Supabase `consent_proof_logs` table.
 * Never uses upsert/on_conflict, never updates or deletes existing rows.
 */
export async function saveConsentProofToSecondSupabase(
  proof: ConsentProofRecord
): Promise<{ saved: boolean; error?: any; tableName?: string }> {
  const { cleanUrl, key, tableName } = resolveProofSupabaseCredentials();
  if (!cleanUrl || !key) {
    return {
      saved: false,
      tableName,
      error: {
        message: 'Second Supabase credentials (SECOND_SUPABASE_URL / SECOND_SUPABASE_SERVICE_ROLE_KEY or SECOND_SUPABASE_ANON_KEY) not configured.'
      }
    };
  }

  const fullFieldMap: Record<string, any> = {
    id: proof.id,
    consent_id: proof.consentId,
    draft_reference_id: proof.draftReferenceId,
    document_id: proof.documentId,
    document_type: proof.documentType,
    order_id: proof.orderId || proof.documentId || null,
    customer_name: proof.customerName,
    checkbox1: proof.checkboxes.checkbox1,
    checkbox2: proof.checkboxes.checkbox2,
    checkbox3: proof.checkboxes.checkbox3,
    checkbox4: proof.checkboxes.checkbox4,
    checkbox5: proof.checkboxes.checkbox5,
    all_accepted: proof.checkboxes.allAccepted,
    checkboxes: proof.checkboxes,
    notice_version: proof.noticeVersion,
    action_event: proof.actionEvent,
    client_timestamp: proof.clientTimestamp || null,
    server_timestamp_utc: proof.serverTimestampUTC,
    server_timestamp_ist: proof.serverTimestampIST,
    received_timestamp_utc: proof.receivedTimestampUTC,
    received_timestamp_ist: proof.receivedTimestampIST,
    user_agent: proof.userAgent || null,
    ip_address: proof.ipAddress || null,
    proof_data: proof.rawProof || proof,
    payload: proof.rawProof || proof,
    data: proof.rawProof || proof,
    created_at: proof.createdAt || proof.receivedTimestampUTC
  };

  const existingCols = await getProofTableColumns(cleanUrl, key, tableName);
  let rowPayload: Record<string, any>;

  if (existingCols && existingCols.size > 0) {
    rowPayload = {};
    for (const [col, val] of Object.entries(fullFieldMap)) {
      if (existingCols.has(col) && val !== undefined) {
        rowPayload[col] = val;
      }
    }
    for (const jsonCol of ['proof_data', 'payload', 'data']) {
      if (existingCols.has(jsonCol) && !rowPayload[jsonCol]) {
        rowPayload[jsonCol] = proof.rawProof || proof;
      }
    }
  } else {
    rowPayload = { ...fullFieldMap };
  }

  const loopDeadline = Date.now() + 4000;
  for (let attempt = 0; attempt < 15; attempt++) {
    if (Date.now() > loopDeadline) {
      return { saved: false, tableName, error: { message: 'Second Supabase insert deadline exceeded (4s)' } };
    }
    try {
      // Strictly POST append-only (NO on_conflict, NO merge-duplicates)
      const supaRes = await fetchWithTimeout(
        `${cleanUrl}/rest/v1/${encodeURIComponent(tableName)}`,
        {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation'
          },
          body: JSON.stringify(rowPayload)
        },
        3000
      );

      if (supaRes.ok) {
        return { saved: true, tableName };
      }

      const errText = await supaRes.text();
      let parsedErr: any;
      try {
        parsedErr = JSON.parse(errText);
      } catch {
        parsedErr = { message: errText, status: supaRes.status };
      }
      const msg = parsedErr?.message || errText;

      if (parsedErr?.code === '42501' || supaRes.status === 401 || supaRes.status === 403) {
        parsedErr.hint =
          parsedErr.hint ||
          `Run in Second Supabase SQL Editor: GRANT USAGE ON SCHEMA public TO service_role, anon; GRANT SELECT, INSERT, DELETE ON public.${tableName} TO service_role;`;
        return { saved: false, tableName, error: parsedErr };
      }

      const colMatch =
        msg.match(/Could not find the '([^']+)' column/i) ||
        msg.match(/column "([^"]+)" of relation "[^"]+" does not exist/i);
      if (colMatch && colMatch[1] && colMatch[1] in rowPayload) {
        const nextPayload = { ...rowPayload };
        delete nextPayload[colMatch[1]];
        rowPayload = nextPayload;
        if (Object.keys(rowPayload).length === 0) {
          return { saved: false, tableName, error: parsedErr };
        }
        continue;
      }

      if ((parsedErr?.code === '22P02' || /invalid input syntax/i.test(msg)) && 'id' in rowPayload) {
        const nextPayload = { ...rowPayload };
        delete nextPayload.id;
        rowPayload = nextPayload;
        continue;
      }

      return { saved: false, tableName, error: parsedErr };
    } catch (err: any) {
      const code = err?.cause?.code || err?.code || '';
      const host = err?.cause?.hostname || err?.hostname || '';
      const msg = [err?.message || 'Second Supabase network error', code ? `code=${code}` : '', host ? `host=${host}` : '']
        .filter(Boolean)
        .join(' ');
      return { saved: false, tableName, error: { message: msg, code: code || undefined } };
    }
  }

  return { saved: false, tableName, error: { message: 'Second Supabase insert failed after column retries' } };
}

function mapSupabaseProofRow(r: any): ConsentProofRecord {
  const safeJson = (v: any) => {
    if (!v) return null;
    if (typeof v === 'object') return v;
    if (typeof v === 'string' && (v.trim().startsWith('{') || v.trim().startsWith('['))) {
      try {
        return JSON.parse(v);
      } catch {}
    }
    return null;
  };

  const p = safeJson(r.proof_data) || safeJson(r.payload) || safeJson(r.data) || {};
  const cb = safeJson(r.checkboxes) || safeJson(p.checkboxes) || {};

  const cb1 = Boolean(r.checkbox1 ?? cb.checkbox1 ?? p.checkbox1);
  const cb2 = Boolean(r.checkbox2 ?? cb.checkbox2 ?? p.checkbox2);
  const cb3 = Boolean(r.checkbox3 ?? cb.checkbox3 ?? p.checkbox3);
  const cb4 = Boolean(r.checkbox4 ?? cb.checkbox4 ?? p.checkbox4);
  const cb5 = Boolean(r.checkbox5 ?? cb.checkbox5 ?? p.checkbox5);
  const allAccepted = Boolean(r.all_accepted ?? cb.allAccepted ?? p.allAccepted ?? (cb1 && cb2 && cb3 && cb4 && cb5));

  const serverUtc = String(r.server_timestamp_utc || p.serverTimestampUTC || r.created_at || '');
  const serverIst = String(r.server_timestamp_ist || p.serverTimestampIST || (serverUtc ? formatTimestampIST(serverUtc) : ''));
  const recvUtc = String(r.received_timestamp_utc || p.receivedTimestampUTC || r.created_at || serverUtc || '');
  const recvIst = String(r.received_timestamp_ist || p.receivedTimestampIST || (recvUtc ? formatTimestampIST(recvUtc) : ''));

  return {
    id: String(r.id || p.id || r.consent_id || `proof_${Date.now()}`),
    consentId: String(r.consent_id || p.consentId || r.id || ''),
    draftReferenceId: String(r.draft_reference_id || p.draftReferenceId || ''),
    documentId: String(r.document_id || p.documentId || r.order_id || ''),
    documentType: String(r.document_type || p.documentType || 'Legal Document'),
    orderId: r.order_id || p.orderId || r.document_id || undefined,
    customerName: String(r.customer_name || p.customerName || 'Client'),
    checkboxes: {
      checkbox1: cb1,
      checkbox2: cb2,
      checkbox3: cb3,
      checkbox4: cb4,
      checkbox5: cb5,
      allAccepted,
      ...(cb.labels ? { labels: cb.labels } : {})
    },
    noticeVersion: String(r.notice_version || p.noticeVersion || 'v1.0'),
    actionEvent: String(r.action_event || p.actionEvent || 'I Agree & Submit'),
    clientTimestamp: String(r.client_timestamp || p.clientTimestamp || ''),
    serverTimestampUTC: serverUtc,
    serverTimestampIST: serverIst,
    receivedTimestampUTC: recvUtc,
    receivedTimestampIST: recvIst,
    userAgent: String(r.user_agent || p.userAgent || ''),
    ipAddress: String(r.ip_address || p.ipAddress || ''),
    rawProof: Object.keys(p).length > 0 ? p : r,
    createdAt: String(r.created_at || serverUtc || recvUtc || new Date().toISOString()),
    storageProvider: 'Second Supabase DB'
  };
}

export async function fetchConsentProofsFromSecondSupabase(): Promise<{
  records: ConsentProofRecord[];
  configured: boolean;
  error?: string;
}> {
  const { cleanUrl, key, tableName } = resolveProofSupabaseCredentials();
  if (!cleanUrl || !key) {
    return { records: [], configured: false };
  }

  try {
    const res = await fetchWithTimeout(
      `${cleanUrl}/rest/v1/${encodeURIComponent(tableName)}?select=*&order=created_at.desc&limit=500`,
      {
        method: 'GET',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return { records: [], configured: true, error: errText };
    }

    const rows = await res.json();
    const mapped = (Array.isArray(rows) ? rows : []).map(mapSupabaseProofRow);
    return { records: mapped, configured: true };
  } catch (err: any) {
    const code = err?.cause?.code || err?.code || '';
    const host = err?.cause?.hostname || err?.hostname || '';
    const msg = [err?.message || 'Failed to fetch from second Supabase', code ? `code=${code}` : '', host ? `host=${host}` : '']
      .filter(Boolean)
      .join(' ');
    return { records: [], configured: true, error: msg };
  }
}

export function filterConsentProofs(records: ConsentProofRecord[], searchQuery?: string): ConsentProofRecord[] {
  const q = String(searchQuery || '').trim().toLowerCase();
  if (!q) return records;
  return records.filter((r) => {
    return (
      r.consentId.toLowerCase().includes(q) ||
      r.draftReferenceId.toLowerCase().includes(q) ||
      r.documentId.toLowerCase().includes(q) ||
      (r.orderId || '').toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      r.documentType.toLowerCase().includes(q)
    );
  });
}

/**
 * Generates a clean, formal PDF containing full stored consent proof details for a record.
 */
export async function generateConsentProofPdf(proof: ConsentProofRecord): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 45, bottom: 45, left: 48, right: 48 },
        autoFirstPage: true,
        bufferPages: true
      });

      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const pageW = 595.28 - 96; // 499.28 pt

      // Top Header Banner
      doc.rect(48, 42, pageW, 56).fill('#0f172a');
      doc.font('Helvetica-Bold').fontSize(14).fillColor('#ffffff').text(
        'DIGITAL CONSENT & AUDIT PROOF CERTIFICATE',
        62,
        54,
        { width: pageW - 28 }
      );
      doc.font('Helvetica').fontSize(8.5).fillColor('#cbd5e1').text(
        `Append-Only Legal Compliance Verification Log  •  Notice ${proof.noticeVersion || 'v1.0'}  •  Event: ${proof.actionEvent || 'I Agree & Submit'}`,
        62,
        74,
        { width: pageW - 28 }
      );

      doc.y = 116;

      const drawSectionHeader = (title: string) => {
        if (doc.y > 720) doc.addPage();
        doc.moveDown(0.4);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#1e40af').text(title.toUpperCase(), 48, doc.y);
        doc.moveTo(48, doc.y + 3).lineTo(547, doc.y + 3).lineWidth(0.75).stroke('#cbd5e1');
        doc.y += 10;
      };

      const drawKeyValueRow = (label: string, value: string) => {
        if (doc.y > 745) doc.addPage();
        const startY = doc.y;
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569').text(label, 52, startY, { width: 155 });
        doc.font('Helvetica').fontSize(9).fillColor('#0f172a').text(value || '—', 212, startY, { width: 332 });
        doc.y = Math.max(doc.y, startY + 14) + 3;
      };

      // 1. Customer & Reference Identifiers
      drawSectionHeader('1. Customer & Reference Identifiers');
      drawKeyValueRow('Customer Name', proof.customerName || 'Client');
      drawKeyValueRow('Consent ID', proof.consentId || proof.id || '—');
      drawKeyValueRow('Draft Reference ID', proof.draftReferenceId || '—');
      drawKeyValueRow('Document ID', proof.documentId || '—');
      drawKeyValueRow('Document Type', proof.documentType || '—');
      drawKeyValueRow('Notice Version', proof.noticeVersion || 'v1.0');
      drawKeyValueRow('Action Event', proof.actionEvent || 'I Agree & Submit');

      // 2. Consent Checkboxes Verification
      drawSectionHeader('2. Recorded Consent Checkboxes');
      const cbRows: Array<[string, boolean, string | undefined]> = [
        ['Checkbox 1', proof.checkboxes?.checkbox1, proof.checkboxes?.labels?.checkbox1],
        ['Checkbox 2', proof.checkboxes?.checkbox2, proof.checkboxes?.labels?.checkbox2],
        ['Checkbox 3', proof.checkboxes?.checkbox3, proof.checkboxes?.labels?.checkbox3],
        ['Checkbox 4', proof.checkboxes?.checkbox4, proof.checkboxes?.labels?.checkbox4],
        ['Checkbox 5', proof.checkboxes?.checkbox5, proof.checkboxes?.labels?.checkbox5],
        ['All Accepted', proof.checkboxes?.allAccepted, 'Combined acceptance confirmation across all consent declarations']
      ];

      cbRows.forEach(([keyLabel, checked, desc]) => {
        if (doc.y > 740) doc.addPage();
        const rowY = doc.y;
        const badgeColor = checked ? '#059669' : '#dc2626';
        const badgeText = checked ? 'ACCEPTED' : 'NOT ACCEPTED';

        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a').text(keyLabel, 52, rowY, { width: 95 });
        doc.font('Helvetica-Bold').fontSize(8).fillColor(badgeColor).text(`[${badgeText}]`, 150, rowY, { width: 85 });
        doc.font('Helvetica').fontSize(8.3).fillColor('#334155').text(desc || 'Consent declaration recorded', 238, rowY, { width: 306 });
        doc.y = Math.max(doc.y, rowY + 14) + 3;
      });

      // 3. Timestamps & Audit Trail
      drawSectionHeader('3. Chronological Timestamps');
      drawKeyValueRow('Client Timestamp', proof.clientTimestamp || '—');
      drawKeyValueRow('Server Timestamp (UTC)', proof.serverTimestampUTC || '—');
      drawKeyValueRow('Server Timestamp (IST)', proof.serverTimestampIST || '—');
      drawKeyValueRow('Received Timestamp (UTC)', proof.receivedTimestampUTC || '—');
      drawKeyValueRow('Received Timestamp (IST)', proof.receivedTimestampIST || '—');

      // 4. Device & Network Origin
      drawSectionHeader('4. Client Environment & Network Metadata');
      drawKeyValueRow('IP Address', proof.ipAddress || '—');
      drawKeyValueRow('User Agent', proof.userAgent || '—');
      drawKeyValueRow('Storage Provider', proof.storageProvider || 'Second Supabase DB (Append-Only)');

      // 5. Additional Consent & Checkbox Details (from Part 2 rawProof)
      const coreProofKeys = new Set([
        'id', 'consentId', 'consent_id', 'draftReferenceId', 'draft_reference_id',
        'documentId', 'document_id', 'documentType', 'document_type', 'orderId',
        'customerName', 'customer_name', 'clientName', 'checkboxes', 'checkboxLabels', 'labels',
        'checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5', 'allAccepted',
        'noticeVersion', 'notice_version', 'actionEvent', 'action_event',
        'clientTimestamp', 'client_timestamp', 'serverTimestampUTC', 'server_timestamp_utc',
        'serverTimestampIST', 'server_timestamp_ist', 'receivedTimestampUTC', 'receivedTimestampIST',
        'userAgent', 'user_agent', 'ipAddress', 'ip_address'
      ]);
      const extraEntries = Object.entries(proof.rawProof || {}).filter(
        ([k, v]) => !coreProofKeys.has(k) && v !== undefined && v !== null && v !== ''
      );

      if (extraEntries.length > 0) {
        drawSectionHeader('5. Additional Consent & Checkbox Details');
        extraEntries.forEach(([k, v]) => {
          const valStr = typeof v === 'object' ? JSON.stringify(v) : String(v);
          drawKeyValueRow(k, valStr);
        });
      }

      // Cryptographic Integrity Checksum
      const canonicalJson = JSON.stringify({
        consentId: proof.consentId,
        draftReferenceId: proof.draftReferenceId,
        documentId: proof.documentId,
        customerName: proof.customerName,
        checkboxes: proof.checkboxes,
        noticeVersion: proof.noticeVersion,
        actionEvent: proof.actionEvent,
        clientTimestamp: proof.clientTimestamp,
        serverTimestampUTC: proof.serverTimestampUTC,
        ipAddress: proof.ipAddress
      });
      const digest = crypto.createHash('sha256').update(canonicalJson).digest('hex');

      drawSectionHeader(extraEntries.length > 0 ? '6. Verification Digest' : '5. Verification Digest');
      drawKeyValueRow('Record SHA-256 Digest', digest);

      // Page footers
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.moveTo(48, 795).lineTo(547, 795).lineWidth(0.5).stroke('#cbd5e1');
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(
          `Consent Proof Certificate • ID: ${proof.consentId} • Ref: ${proof.draftReferenceId || 'N/A'} • Page ${i + 1} of ${range.count}`,
          48,
          803,
          { align: 'center', width: pageW, lineBreak: false }
        );
        doc.page.margins.bottom = savedBottom;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

export async function deleteProofsFromSecondSupabase(params: {
  mode: 'all' | 'selected';
  ids?: string[];
}): Promise<{ ok: boolean; configured: boolean; deletedCount: number; tableName: string; error?: any }> {
  const { cleanUrl, key, tableName } = resolveProofSupabaseCredentials();
  if (!cleanUrl || !key) {
    return { ok: false, configured: false, deletedCount: 0, tableName };
  }

  try {
    if (params.mode === 'all') {
      for (const filter of ['id=not.is.null', 'created_at=not.is.null']) {
        const resp = await fetchWithTimeout(
          `${cleanUrl}/rest/v1/${encodeURIComponent(tableName)}?${filter}`,
          {
            method: 'DELETE',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              Prefer: 'return=representation'
            }
          },
          4500
        );
        if (resp.ok) {
          const rows = await resp.json().catch(() => []);
          return { ok: true, configured: true, tableName, deletedCount: Array.isArray(rows) ? rows.length : 0 };
        }
        const errText = await resp.text().catch(() => '');
        let parsed: any;
        try { parsed = JSON.parse(errText); } catch { parsed = { message: errText, status: resp.status }; }
        if (parsed?.code === '42501' || resp.status === 401 || resp.status === 403) {
          return { ok: false, configured: true, tableName, deletedCount: 0, error: parsed };
        }
      }
      return { ok: false, configured: true, tableName, deletedCount: 0, error: { message: `Unable to delete all rows from ${tableName}` } };
    }

    if (params.mode === 'selected') {
      const cleaned = Array.from(
        new Set(
          (params.ids || [])
            .map((v) => String(v || '').trim())
            .filter((s) => s.length > 0 && s.length <= 160)
            .map((s) => `"${s.replace(/["\\]/g, '')}"`)
        )
      ).slice(0, 200);
      if (cleaned.length === 0) {
        return { ok: true, configured: true, tableName, deletedCount: 0 };
      }
      const inList = `(${cleaned.join(',')})`;
      let totalDeleted = 0;
      let anyOk = false;
      for (const col of ['order_id', 'document_id', 'draft_reference_id', 'id']) {
        const resp = await fetchWithTimeout(
          `${cleanUrl}/rest/v1/${encodeURIComponent(tableName)}?${col}=in.${encodeURIComponent(inList)}`,
          {
            method: 'DELETE',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              Prefer: 'return=representation'
            }
          },
          4000
        );
        if (resp.ok) {
          anyOk = true;
          const rows = await resp.json().catch(() => []);
          if (Array.isArray(rows)) totalDeleted += rows.length;
        }
      }
      return { ok: anyOk, configured: true, tableName, deletedCount: totalDeleted };
    }
  } catch (err: any) {
    return {
      ok: false,
      configured: true,
      tableName,
      deletedCount: 0,
      error: { message: err?.message || 'Second Supabase delete failed' }
    };
  }

  return { ok: false, configured: true, tableName, deletedCount: 0 };
}

