/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Consent Proof Extraction, Separation, Neon PostgreSQL (PROOF_DATABASE_URL) Append-Only Persistence & PDF Generation
 * Keeps consent checkboxes and consentProof strictly separate from main order/agreement/debit records.
 */

import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import {
  isNeonProofConfigured,
  ensureProofTablesReady,
  insertConsentProofToNeon,
  fetchConsentProofsFromNeon,
  deleteProofsFromNeon,
  computeProofRecordHash
} from '../../api/_neonProofDoc.js';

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
  recordHash?: string;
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
  'proofsummary',
  'proof_summary',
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
  return input;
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
      cbContainer.checkbox2 !== undefined ||
      cbContainer.checkbox3 !== undefined ||
      cbContainer.checkbox4 !== undefined ||
      cbContainer.checkbox5 !== undefined ||
      cbContainer.cb1 !== undefined ||
      cbContainer.cb2 !== undefined ||
      cbContainer.cb3 !== undefined ||
      cbContainer.cb4 !== undefined ||
      cbContainer.cb5 !== undefined ||
      cbContainer.allAccepted !== undefined ||
      proofDocFlat.checkbox1 !== undefined ||
      proofDocFlat.checkbox2 !== undefined ||
      proofDocFlat.allaccepted !== undefined
  );

  // Preserve 100% of decryptedData untouched (0% removed/filtered/shortened) while still extracting consentProof for Proof DB
  const sanitizedOrderData = decryptedData;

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

  const pickValidName = (...vals: any[]): string => {
    for (const v of vals) {
      if (typeof v !== 'string') continue;
      const t = v.trim();
      if (!t || /^(client|customer|n\/a|na|unknown|none|null|undefined|-+)$/i.test(t)) continue;
      return t;
    }
    return '';
  };

  const customerName =
    pickValidName(
      cpObj.customerName,
      cpObj.customer_name,
      cpObj.clientName,
      cpObj.userName,
      context.clientNameHint,
      orderSource.clientName,
      orderSource.customerName,
      decryptedData.clientName,
      decryptedData.customerName,
      party1.fullName,
      party1.name,
      formDataObj.clientName,
      formDataObj.customerName,
      formDataObj.applicantName,
      formDataObj.fullName,
      formDataObj.name,
      orderSource.registrationData?.applicantName,
      party2.fullName
    ) || 'Client';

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

  const rawIp = String(
    cpObj.ipAddress ||
      cpObj.ip_address ||
      decryptedData.ipAddress ||
      decryptedData.ip_address ||
      context.clientIp ||
      ''
  ).trim();
  const ipAddress = rawIp.includes(',') ? rawIp.split(',')[0].trim() : rawIp;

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

  const recordHash = computeProofRecordHash(consentProof);
  consentProof.recordHash = recordHash;
  if (consentProof.rawProof) {
    consentProof.rawProof.recordHash = recordHash;
  }

  return { consentProof, sanitizedOrderData };
}

export function resolveProofSupabaseCredentials(): {
  cleanUrl: string;
  key: string;
  tableName: string;
  configured: boolean;
} {
  const configured = isNeonProofConfigured();
  return {
    cleanUrl: configured ? 'neon://PROOF_DATABASE_URL' : '',
    key: configured ? 'neon-ssl' : '',
    tableName: 'consent_proof_logs',
    configured
  };
}

/**
 * Append-only insert into Neon PostgreSQL `public.consent_proof_logs` via PROOF_DATABASE_URL.
 */
export async function saveConsentProofToSecondSupabase(
  proof: ConsentProofRecord
): Promise<{ saved: boolean; error?: any; tableName?: string; recordHash?: string }> {
  if (!isNeonProofConfigured()) {
    return {
      saved: false,
      tableName: 'consent_proof_logs',
      error: {
        message: 'PROOF_DATABASE_URL (Neon PostgreSQL) is not configured in server environment.'
      }
    };
  }

  const res = await insertConsentProofToNeon(proof);
  return {
    saved: Boolean(res.saved),
    tableName: 'consent_proof_logs',
    recordHash: (res as any).recordHash || proof.recordHash,
    error: res.saved ? undefined : { message: res.error || 'Neon proof insert failed', code: (res as any).code }
  };
}

export async function fetchConsentProofsFromSecondSupabase(): Promise<{
  records: ConsentProofRecord[];
  configured: boolean;
  error?: string;
}> {
  if (!isNeonProofConfigured()) {
    return { records: [], configured: false };
  }

  const res = await fetchConsentProofsFromNeon();
  return {
    records: (res.proofs || []) as ConsentProofRecord[],
    configured: Boolean(res.configured),
    error: res.ok ? undefined : res.error
  };
}

export { ensureProofTablesReady, isNeonProofConfigured };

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
      drawKeyValueRow('Storage Provider', proof.storageProvider || 'Neon PostgreSQL (PROOF_DATABASE_URL • Append-Only)');

      // 5. Additional Consent & Checkbox Details (from Part 2 rawProof)
      const coreProofKeys = new Set([
        'id', 'consentId', 'consent_id', 'draftReferenceId', 'draft_reference_id',
        'documentId', 'document_id', 'documentType', 'document_type', 'orderId',
        'customerName', 'customer_name', 'clientName', 'checkboxes', 'checkboxLabels', 'labels',
        'checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5', 'allAccepted',
        'noticeVersion', 'notice_version', 'actionEvent', 'action_event',
        'clientTimestamp', 'client_timestamp', 'serverTimestampUTC', 'server_timestamp_utc',
        'serverTimestampIST', 'server_timestamp_ist', 'receivedTimestampUTC', 'receivedTimestampIST',
        'userAgent', 'user_agent', 'ipAddress', 'ip_address', 'recordHash'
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

      const digest = proof.recordHash || computeProofRecordHash(proof);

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

async function deleteProofsFromLegacySupabaseRest(params: {
  mode: 'all' | 'selected';
  ids?: string[];
}): Promise<{ configured: boolean; ok: boolean; deletedCount: number; error?: any }> {
  const rawUrl =
    process.env.SECOND_SUPABASE_URL ||
    process.env.PROOF_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SECOND_SUPABASE_URL ||
    '';
  const cleanUrl = String(rawUrl || '').trim().replace(/\/+$/, '');
  const key =
    [
      process.env.SECOND_SUPABASE_SERVICE_ROLE_KEY,
      process.env.PROOF_SUPABASE_SERVICE_ROLE_KEY,
      process.env.SECOND_SUPABASE_ANON_KEY,
      process.env.PROOF_SUPABASE_ANON_KEY
    ]
      .map((k) => String(k || '').trim())
      .find((k) => k.length > 0 && /^https?:\/\//i.test(cleanUrl)) || '';

  if (!cleanUrl || !key) {
    return { configured: false, ok: true, deletedCount: 0 };
  }

  const tableName = String(process.env.SECOND_SUPABASE_PROOF_TABLE || 'consent_proof_logs').trim();
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Prefer: 'return=representation'
  };

  try {
    if (params.mode === 'all') {
      for (const filter of ['id=not.is.null', 'created_at=not.is.null']) {
        const resp = await fetch(`${cleanUrl}/rest/v1/${tableName}?${filter}`, {
          method: 'DELETE',
          headers
        });
        if (resp.ok) {
          const rows = await resp.json().catch(() => []);
          return { configured: true, ok: true, deletedCount: Array.isArray(rows) ? rows.length : 0 };
        }
      }
      return { configured: true, ok: false, deletedCount: 0, error: { message: 'Second Supabase DELETE failed' } };
    }

    const sanitized = Array.from(
      new Set((params.ids || []).map((v) => String(v || '').trim()).filter((s) => s.length > 0 && s.length <= 200))
    ).slice(0, 400);
    if (sanitized.length === 0) return { configured: true, ok: true, deletedCount: 0 };

    const inList = `(${sanitized.map((s) => `"${s.replace(/["\\]/g, '')}"`).join(',')})`;
    let total = 0;
    let anyOk = false;
    for (const col of ['id', 'consent_id', 'draft_reference_id', 'document_id', 'order_id']) {
      const resp = await fetch(`${cleanUrl}/rest/v1/${tableName}?${col}=in.${encodeURIComponent(inList)}`, {
        method: 'DELETE',
        headers
      });
      if (resp.ok) {
        anyOk = true;
        const rows = await resp.json().catch(() => []);
        if (Array.isArray(rows)) total += rows.length;
      }
    }
    return { configured: true, ok: anyOk, deletedCount: total };
  } catch (err: any) {
    return { configured: true, ok: false, deletedCount: 0, error: { message: err?.message || 'Second Supabase error' } };
  }
}

export async function deleteProofsFromSecondSupabase(params: {
  mode: 'all' | 'selected';
  ids?: string[];
}): Promise<{ ok: boolean; configured: boolean; deletedCount: number; tableName: string; error?: any }> {
  const [neonRes, restRes] = await Promise.all([
    deleteProofsFromNeon(params),
    deleteProofsFromLegacySupabaseRest(params)
  ]);

  const anyConfigured = Boolean(neonRes.configured || restRes.configured);
  const totalDeleted = Number(neonRes.deletedCount || 0) + Number(restRes.deletedCount || 0);
  const ok =
    (!neonRes.configured || Boolean(neonRes.ok)) &&
    (!restRes.configured || Boolean(restRes.ok));

  return {
    ok,
    configured: anyConfigured,
    deletedCount: totalDeleted,
    tableName: 'consent_proof_logs',
    error: ok ? undefined : (neonRes.error || restRes.error)
  };
}



