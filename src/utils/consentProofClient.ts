/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-side Consent Proof Separation & API Helpers
 */

import { ConsentProofRecord } from '../types';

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

export function stripConsentKeysFromOrder<T>(input: T): T {
  return input;
}

function findDocumentSectionClient(sections: any, targets: string[]): Record<string, any> | null {
  if (!sections || typeof sections !== 'object') return null;
  if (Array.isArray(sections)) {
    for (const item of sections) {
      if (!item || typeof item !== 'object') continue;
      const label = normKey(item.title || item.name || item.section || item.type || item.id || '');
      if (targets.some((t) => label === t || label.includes(t))) return item;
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

export function separateConsentProofFromDecryptedPayload(rawData: any): {
  sanitizedData: any;
  extractedConsentPayload: Record<string, any> | null;
} {
  if (!rawData || typeof rawData !== 'object') {
    return { sanitizedData: rawData, extractedConsentPayload: null };
  }

  const rawSections = rawData.documentSections || rawData.document_sections || rawData.sections || null;
  const mainDocSection = findDocumentSectionClient(rawSections, ['maindocument', 'maindoc', 'document']);
  const proofDocSection = findDocumentSectionClient(rawSections, ['proofofdocument', 'proofdocument', 'consentproof', 'proof']);

  const part1Wrapper =
    (rawData.documentData && typeof rawData.documentData === 'object' ? rawData.documentData : null) ||
    (rawData.document_data && typeof rawData.document_data === 'object' ? rawData.document_data : null) ||
    (rawData.orderData && typeof rawData.orderData === 'object' ? rawData.orderData : null) ||
    (rawData.order_data && typeof rawData.order_data === 'object' ? rawData.order_data : null) ||
    (rawData.order && typeof rawData.order === 'object' ? rawData.order : null) ||
    (rawData.part1 && typeof rawData.part1 === 'object' && (rawData.part2 || rawData.consentProof || rawData.proof || proofDocSection)
      ? rawData.part1
      : null);

  const mainDocBlocks =
    mainDocSection?.structuredBlocks ||
    mainDocSection?.blocks ||
    rawData.structuredBlocks ||
    rawData.legalData?.structuredBlocks ||
    part1Wrapper?.structuredBlocks ||
    null;

  const orderSourceBase = part1Wrapper
    ? {
        ...part1Wrapper,
        ...(rawData.id && !part1Wrapper.id ? { id: rawData.id } : {}),
        ...(rawData.orderId && !part1Wrapper.orderId ? { orderId: rawData.orderId } : {}),
        ...(rawData.source && !part1Wrapper.source ? { source: rawData.source } : {}),
        ...(rawSections && !part1Wrapper.documentSections ? { documentSections: rawSections } : {})
      }
    : rawData;

  const orderSource = mainDocSection && typeof mainDocSection === 'object' && !Array.isArray(mainDocSection)
    ? {
        ...mainDocSection,
        ...orderSourceBase,
        ...(Array.isArray(mainDocBlocks) ? { structuredBlocks: mainDocBlocks } : {})
      }
    : {
        ...orderSourceBase,
        ...(Array.isArray(mainDocBlocks) ? { structuredBlocks: mainDocBlocks } : {})
      };

  const formData = (orderSource.formData && typeof orderSource.formData === 'object') ? orderSource.formData : {};
  const rawCp =
    rawData.consentProof ||
    rawData.consent_proof ||
    rawData.proofData ||
    rawData.proof_data ||
    rawData.proof ||
    proofDocSection?.consentProof ||
    proofDocSection?.consent_proof ||
    proofDocSection ||
    rawData.consentData ||
    rawData.consentLog ||
    (rawData.part2 && typeof rawData.part2 === 'object' && !rawData.part2.fullName && (rawData.part2.checkboxes || rawData.part2.checkbox1 !== undefined || rawData.part2.consentId || rawData.part2.draftReferenceId)
      ? rawData.part2
      : null) ||
    formData.consentProof ||
    null;

  const hasConsentSignals = Boolean(
    rawCp ||
      proofDocSection ||
      rawData.consentCheckboxes ||
      rawData.consent_checkboxes ||
      rawData.consentId ||
      rawData.draftReferenceId ||
      rawData.noticeVersion ||
      rawData.actionEvent ||
      rawData.checkbox1 !== undefined ||
      rawData.checkbox2 !== undefined ||
      rawData.checkbox3 !== undefined ||
      rawData.checkbox4 !== undefined ||
      rawData.checkbox5 !== undefined ||
      rawData.allAccepted !== undefined
  );

  // Preserve 100% of decrypted rawData as-is (0% removed/filtered/shortened)
  const sanitizedData = rawData;

  if (!hasConsentSignals) {
    return { sanitizedData, extractedConsentPayload: null };
  }

  const cpObj = rawCp && typeof rawCp === 'object' ? rawCp : {};
  const customerName =
    cpObj.customerName ||
    cpObj.clientName ||
    orderSource.clientName ||
    orderSource.customerName ||
    rawData.clientName ||
    rawData.customerName ||
    orderSource.legalData?.party1?.fullName ||
    orderSource.party1?.fullName ||
    orderSource.registrationData?.applicantName ||
    'Client';

  const fallbackIso =
    rawData.submittedTimestampIso ||
    rawData.submittedTimestampISO ||
    rawData.submissionOverview?.submittedTimestampIso ||
    rawData.submissionOverview?.submittedTimestampISO ||
    rawData.createdAt ||
    '';
  const resolvedUtc = cpObj.serverTimestampUTC || rawData.serverTimestampUTC || fallbackIso || '';

  const extractedConsentPayload: Record<string, any> = {
    ...cpObj,
    customerName,
    documentId: cpObj.documentId || rawData.documentId || rawData.orderId || rawData.id || '',
    documentType: cpObj.documentType || rawData.documentType || rawData.formType || rawData.formName || '',
    draftReferenceId: cpObj.draftReferenceId || rawData.draftReferenceId || '',
    consentId: cpObj.consentId || rawData.consentId || '',
    noticeVersion: cpObj.noticeVersion || rawData.noticeVersion || 'v1.0',
    actionEvent: cpObj.actionEvent || rawData.actionEvent || 'I Agree & Submit',
    clientTimestamp: cpObj.clientTimestamp || rawData.clientTimestamp || '',
    serverTimestampUTC: resolvedUtc,
    serverTimestampIST: cpObj.serverTimestampIST || rawData.serverTimestampIST || '',
    userAgent: cpObj.userAgent || rawData.userAgent || (typeof navigator !== 'undefined' ? navigator.userAgent : ''),
    ipAddress: cpObj.ipAddress || rawData.ipAddress || '',
    checkboxes: cpObj.checkboxes || rawData.consentCheckboxes || {
      checkbox1: rawData.checkbox1,
      checkbox2: rawData.checkbox2,
      checkbox3: rawData.checkbox3,
      checkbox4: rawData.checkbox4,
      checkbox5: rawData.checkbox5,
      allAccepted: rawData.allAccepted
    }
  };

  return { sanitizedData, extractedConsentPayload };
}

export async function postConsentProofToServer(consentPayload: Record<string, any>): Promise<boolean> {
  try {
    const res = await fetch('/api/proofs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentProof: consentPayload })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchConsentProofs(searchQuery = ''): Promise<{
  proofs: ConsentProofRecord[];
  configured: boolean;
  storage?: string;
  error?: string | null;
}> {
  const qs = searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : '';
  const res = await fetch(`/api/proofs${qs}`, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache' }
  });
  if (!res.ok) {
    throw new Error(`Failed to load consent proofs (HTTP ${res.status})`);
  }
  const data = await res.json();
  return {
    proofs: Array.isArray(data.proofs) ? data.proofs : [],
    configured: Boolean(data.configured),
    storage: typeof data.storage === 'string' ? data.storage : undefined,
    error: data.error || null
  };
}

export async function downloadConsentProofPdfFile(proof: ConsentProofRecord): Promise<void> {
  const res = await fetch('/api/proofs/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ proof })
  });
  if (!res.ok) {
    throw new Error(`PDF download failed (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const safeRef = String(proof.draftReferenceId || proof.consentId || proof.id || 'record')
    .replace(/[^a-zA-Z0-9_-]/g, '_');

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `Consent_Proof_${safeRef}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
