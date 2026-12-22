/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared contract, clean decrypted request builder, canonical payload hash,
 * and client-side cache helpers for POST /api/format-document (Gemini-only A4 formatter).
 */

import { Order } from '../types';
import { extractNestedOrderContext } from './formFieldExtractor';
import {
  assembleSplitAddresses,
  classifyLegalDocumentCategory,
  cleanLegalProseText,
  collectCompleteViewQaEntries,
  formatDateDDMMYYYY,
  formatPersonProperName,
  isMissingPlaceholderValue,
  isPlatformIndemnityText,
  stripOuterParens
} from './legalDocumentHelpers';
import { extractOrderQaDocument } from './qaPayloadUtils';
import { isIndividualEntityType, isInternalTechLeakKey } from './documentQualityGuard';

export interface FormatDocumentPartyInput {
  roleHint?: string;
  entityType?: string;
  fullName?: string;
  relativeName?: string;
  motherName?: string;
  relationshipType?: string;
  ageOrDob?: string;
  pan?: string;
  aadhaar?: string;
  gstin?: string;
  cin?: string;
  phone?: string;
  email?: string;
  address?: string;
  pincode?: string;
  authorizedSignatory?: string;
  designation?: string;
  poaHolderName?: string;
  ownershipProof?: string;
  occupantDetails?: string;
}

export interface FormatDocumentWitnessInput {
  index: number;
  fullName?: string;
  fatherName?: string;
  phone?: string;
  email?: string;
  address?: string;
  profession?: string;
}

export interface FormatDocumentFieldEntry {
  section?: string;
  label: string;
  value: string;
}

export interface FormatDocumentRequest {
  orderId?: string;
  docType: string;
  parties: FormatDocumentPartyInput[];
  fields: FormatDocumentFieldEntry[];
  customNotes: string[];
  witnesses: FormatDocumentWitnessInput[];
  metadata: {
    documentCategoryHint?: string;
    state?: string;
    executionPlace?: string;
    executionDate?: string;
    commencementDate?: string;
    endDate?: string;
    tenure?: string;
    stampDutyAmount?: number;
    stampDutyPaidBy?: string;
    stampPaperMode?: string;
    stampUin?: string;
    includeWitnesses?: boolean;
    explicitlyWithoutWitnesses?: boolean;
    nocRecipientName?: string;
  };
}

export interface FormattedHeader {
  documentTitle: string;
  documentCategory: 'agreement' | 'affidavit' | 'noc' | 'sub-noc' | 'declaration';
  statutoryArticle: string;
  jurisdictionLine: string;
  stampDutyAmount: number;
  stampDutyPaidBy: string;
  executionDate: string;
  executionPlace: string;
  commencementDate: string;
  tenure: string;
  preambleText: string;
  recitalText: string;
  operativeHeading: string;
}

export interface FormattedPartyBlock {
  roleLabel: string;
  shortRole: string;
  entityType: string;
  displayName: string;
  introductionParagraph: string;
}

export interface FormattedClause {
  number: number;
  title: string;
  body: string;
}

export interface FormattedScheduleItem {
  label: string;
  value: string;
}

export interface FormattedSignatory {
  roleLabel: string;
  displayName: string;
  subLabel: string;
}

export interface FormattedWitnessBlock {
  label: string;
  displayName: string;
  details: string;
}

export interface FormattedExecutionBlocks {
  verificationClause: string;
  closingStatement: string;
  signatories: FormattedSignatory[];
  witnesses: FormattedWitnessBlock[];
}

export interface FormattedLegalA4Document {
  success: true;
  source: 'gemini' | 'groq';
  provider?: 'groq' | 'gemini';
  fallbackUsed?: boolean;
  model: string;
  payloadHash: string;
  formattedAt: string;
  header: FormattedHeader;
  partyBlocks: FormattedPartyBlock[];
  clauses: FormattedClause[];
  scheduleItems: FormattedScheduleItem[];
  executionBlocks: FormattedExecutionBlocks;
}

export interface FormatDocumentErrorResponse {
  success: false;
  errorCode: string;
  error: string;
  status?: number;
  details?: string;
}

const CACHE_PREFIX = 'ctc_a4_gemini_v2_';
const LEGACY_CACHE_PREFIX = 'ctc_a4_gemini_';
const HASH_SCHEMA_VERSION = 2;
const memoryCache = new Map<string, FormattedLegalA4Document>();

/**
 * Intentionally narrow admin/checkout key filter matching api/_formatDocument.js.
 * Preserves genuine legal fields like "Total Price", "Sale Price", "Consideration",
 * "IP Address", and "Is Above 18".
 */
const ADMIN_META_KEY_RE =
  /^(?:show\s*status(?:\s*box)?|submission\s*(?:kind|type|mode|overview)|selected\s*plan|plan\s*(?:selected|name|type|option)?|chosen\s*plan|pricing\s*plan|checkout\s*plan|billing\s*plan|order\s*plan|notary\s*plan|delivery\s*(?:plan|mode|type)|signing\s*mode|service\s*(?:plan|mode|type)|execution\s*mode|processing\s*mode|e[\s-]*sign\s*(?:mode|type|option)|digital\s*e[\s-]*sign|package\s*name|selected\s*package|total\s*(?:amount\s*)?payable\s*post[\s-]*delivery(?:\s*\(inr\))?|checkout\s*total|order\s*total\s*paid|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|witness\s*add[\s-]*on|with\s*witness\s*sign(?:\s*\([^)]*\))?|consent\s*proof|user[\s-]*agent|record\s*hash|hmac|page\s*number|section\s*title|signature\s*verified|encrypted\s*payload)$/i;

const ADMIN_LEAK_TEXT_RE =
  /total\s*(?:amount\s*)?payable\s*post[\s-]*delivery|with\s*witness\s*sign\s*\(\s*\+?\s*(?:₹|rs\.?|inr)|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|\bmandatory\s+yes\s*49\b|\bsubmission\s*kind\s*:|\bshow\s*status\s*:|\+\s*(?:₹|rs\.?|inr)\s*49\s*(?:optional|add[\s-]*on)|\bselected\s*plan\b|\bplan\s+is\s+100\s*%\s*online\b|\b100\s*%\s*online\b|\bwith\s*digital\s*e-?sign\b|\bdigital\s*e-?sign\b|\b(?:physical|courier|express|doorstep)\s+delivery\s+plan\b|admin\s*panel\s*legal\s*compliance|cotrix\s+tax\s*&?\s*compliance|platform\s+neutrality|important\s+legal\s+notice\s*&?\s*user\s+indemnity/i;

function isAdminMetaKey(label: string): boolean {
  const norm = String(label || '').trim();
  if (!norm) return true;
  if (/^(?:total\s*price|sale\s*price|purchase\s*price|consideration(?:\s*amount)?)$/i.test(norm)) {
    return false;
  }
  if (isInternalTechLeakKey(norm)) return true;
  return ADMIN_META_KEY_RE.test(norm);
}

function isAdminLeakText(text: string): boolean {
  return ADMIN_LEAK_TEXT_RE.test(String(text || ''));
}

function stripAddOnBadgeOnly(text: string): string {
  return String(text || '')
    .replace(/\bwith\s*witness\s*sign\s*\(\s*\+?\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?[^)]*\)/gi, '')
    .replace(/\(\s*\+\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?\s*(?:optional|extra|add[\s-]*on)\s*\)/gi, '')
    .replace(/\s*\+\s*(?:₹|rs\.?|inr)\s*49\s*(?:optional|add[\s-]*on)\b/gi, '')
    .replace(/admin\s*panel\s*legal\s*compliance/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanAddrLeak(raw: string): string {
  return String(raw || '')
    .replace(/^(?:(?:₹|rs\.?|inr)\s*\d[\d,.]*(?:\s*\/-)?\s*[,;\-–—]+\s*)+/i, '')
    .trim();
}

function cleanStr(val: any): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '';
  if (Array.isArray(val)) {
    return val.map((item) => cleanStr(item)).filter(Boolean).join(', ');
  }
  if (typeof val === 'object') {
    const picked = val.value ?? val.label ?? val.name ?? val.text ?? val.fullAddress;
    if (picked !== undefined) return cleanStr(picked);
    return Object.entries(val)
      .filter(([k, v]) => !isAdminMetaKey(k) && v !== undefined && v !== null && String(v).trim() !== '')
      .map(([k, v]) => `${k}: ${cleanStr(v)}`)
      .join('; ');
  }
  const s = stripAddOnBadgeOnly(cleanLegalProseText(String(val)));
  if (!s || isMissingPlaceholderValue(s) || isAdminLeakText(s) || isPlatformIndemnityText(s)) return '';
  return s;
}

function isCustomNoteKey(label: string): boolean {
  return /\b(custom|note|remark|special\s*term|additional\s*term|rule|policy|condition|description|narrative|reason|circumstance|statement|story|background|clause|declaration|undertaking|visitor|furnish|boundary|boundaries|asset|item|detail)\b/i.test(
    label
  );
}

/**
 * Extracts a clean, decrypted, noise-free payload ready for POST /api/format-document.
 * Strips admin chrome, showStatus, submissionKind, pricing/add-on totals, and currency address leaks.
 */
export function buildFormatDocumentRequestFromOrder(order: Order): FormatDocumentRequest {
  const nested = extractNestedOrderContext(order);
  const raw: Record<string, any> =
    order?.rawPayload && typeof order.rawPayload === 'object' ? order.rawPayload : {};
  const ld: Record<string, any> =
    order?.legalData && typeof order.legalData === 'object' ? order.legalData : {};
  const qaDoc = extractOrderQaDocument(order, 'view');
  const viewEntries = collectCompleteViewQaEntries(qaDoc.sections || []);
  const assembledAddrs = assembleSplitAddresses(viewEntries);

  const docType = cleanStr(
    ld.documentTitle || order?.formName || (order as any)?.docType || (order as any)?.documentTitle || raw.formName || raw.docType || 'Legal Document'
  );

  const p1Address = cleanAddrLeak(
    assembledAddrs.party1FullAddress || cleanStr(ld.party1?.address) || cleanStr(nested.party1.address)
  );
  const p2Address = cleanAddrLeak(
    assembledAddrs.party2FullAddress || cleanStr(ld.party2?.address) || cleanStr(nested.party2?.address)
  );

  const p1Raw = (ld.party1 && typeof ld.party1 === 'object' ? ld.party1 : {}) as Record<string, any>;
  const p2Raw = (ld.party2 && typeof ld.party2 === 'object' ? ld.party2 : {}) as Record<string, any>;

  const parties: FormatDocumentPartyInput[] = [];
  const p1EntityRaw = stripOuterParens(cleanStr(p1Raw.entityType || nested.party1.entityType));
  const p1: FormatDocumentPartyInput = {
    roleHint: 'First Party',
    entityType: isIndividualEntityType(p1EntityRaw) ? '' : p1EntityRaw,
    fullName: formatPersonProperName(cleanStr(p1Raw.fullName || nested.party1.fullName || order.clientName)),
    relativeName: formatPersonProperName(cleanStr(p1Raw.relativeName || p1Raw.fatherName || nested.party1.relativeName)),
    ...(cleanStr(p1Raw.motherName || p1Raw.mothersName || raw.motherName || raw.mothersName)
      ? { motherName: formatPersonProperName(cleanStr(p1Raw.motherName || p1Raw.mothersName || raw.motherName || raw.mothersName)) }
      : {}),
    relationshipType: cleanStr(p1Raw.relationshipType || nested.party1.relationshipType),
    ageOrDob: cleanStr(p1Raw.age || p1Raw.dob || nested.party1.age),
    pan: cleanStr(p1Raw.pan || nested.party1.pan).toUpperCase(),
    aadhaar: cleanStr(p1Raw.aadhaar || nested.party1.aadhaar),
    gstin: cleanStr(p1Raw.gstin || nested.party1.gstin).toUpperCase(),
    cin: cleanStr(p1Raw.cin || nested.party1.cin).toUpperCase(),
    phone: cleanStr(p1Raw.phone || nested.party1.phone || order.clientPhone),
    email: cleanStr(p1Raw.email || nested.party1.email || order.clientEmail),
    address: p1Address,
    pincode: cleanStr(p1Raw.pincode || nested.party1.pincode || assembledAddrs.party1Pincode),
    authorizedSignatory: formatPersonProperName(cleanStr(p1Raw.authorizedSignatory || nested.party1.authorizedSignatory)),
    designation: stripOuterParens(cleanStr(p1Raw.designation || nested.party1.designation)),
    poaHolderName: formatPersonProperName(cleanStr(p1Raw.poaHolderName || nested.party1.poaHolderName)),
    ownershipProof: cleanStr(p1Raw.propertyOwnershipProofType || nested.party1.propertyOwnershipProofType)
  };
  if (Object.values(p1).some((v) => v && v !== 'First Party')) {
    parties.push(p1);
  }

  const p2Name = formatPersonProperName(cleanStr(p2Raw.fullName || nested.party2?.fullName));
  const p2HasDetails = Boolean(
    p2Name ||
      p2Address ||
      cleanStr(p2Raw.phone || nested.party2?.phone) ||
      cleanStr(p2Raw.email || nested.party2?.email) ||
      cleanStr(p2Raw.pan || nested.party2?.pan) ||
      cleanStr(p2Raw.gstin || nested.party2?.gstin)
  );
  if (p2HasDetails) {
    const p2EntityRaw = stripOuterParens(cleanStr(p2Raw.entityType || nested.party2?.entityType));
    parties.push({
      roleHint: 'Second Party',
      entityType: isIndividualEntityType(p2EntityRaw) ? '' : p2EntityRaw,
      fullName: p2Name,
      relativeName: formatPersonProperName(cleanStr(p2Raw.relativeName || p2Raw.fatherName || nested.party2?.relativeName)),
      ...(cleanStr(p2Raw.motherName || p2Raw.mothersName)
        ? { motherName: formatPersonProperName(cleanStr(p2Raw.motherName || p2Raw.mothersName)) }
        : {}),
      relationshipType: cleanStr(p2Raw.relationshipType || nested.party2?.relationshipType),
      ageOrDob: cleanStr(p2Raw.age || p2Raw.dob || nested.party2?.age),
      pan: cleanStr(p2Raw.pan || nested.party2?.pan).toUpperCase(),
      aadhaar: cleanStr(p2Raw.aadhaar || nested.party2?.aadhaar),
      gstin: cleanStr(p2Raw.gstin || nested.party2?.gstin).toUpperCase(),
      cin: cleanStr(p2Raw.cin || nested.party2?.cin).toUpperCase(),
      phone: cleanStr(p2Raw.phone || nested.party2?.phone),
      email: cleanStr(p2Raw.email || nested.party2?.email),
      address: p2Address,
      pincode: cleanStr(p2Raw.pincode || nested.party2?.pincode || assembledAddrs.party2Pincode),
      authorizedSignatory: formatPersonProperName(cleanStr(p2Raw.authorizedSignatory || nested.party2?.authorizedSignatory)),
      designation: stripOuterParens(cleanStr(p2Raw.designation || nested.party2?.designation)),
      occupantDetails: cleanStr(p2Raw.occupantDetails || raw.occupantDetails)
    });
  }

  const docCategoryHint = classifyLegalDocumentCategory(order, ld, nested);

  // Authoritative stamp duty: raw/nested/legal/stampData BEFORE stale order.stampDutyValue
  let stampDutyAmount = 0;
  for (const cand of [
    nested.stampDutyValue,
    raw.stampPaperValue,
    raw.stampDutyValue,
    raw.stampDutyAmount,
    raw.stampDuty,
    (ld as any).stampDutyValue,
    ld.stampDutyAmount,
    order.stampData?.stampDutyAmount,
    order.stampDutyValue,
    (order as any)?.stampDutyAmount
  ]) {
    if (cand === undefined || cand === null || cand === '') continue;
    const n = Number(String(cand).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n) && n > 0) {
      stampDutyAmount = n;
      break;
    }
  }

  const witnesses: FormatDocumentWitnessInput[] = (nested.witnesses || [])
    .map((w, idx) => {
      const wName = formatPersonProperName(cleanStr(w.name));
      const wFather = formatPersonProperName(cleanStr((w as any).fatherName));
      const wPhone = cleanStr(w.phone);
      const wEmail = cleanStr((w as any).email);
      const wAddr = cleanAddrLeak(cleanStr(w.address));
      const wProf = cleanStr((w as any).profession);
      if (!wName && !wFather && !wPhone && !wEmail && !wAddr && !wProf) return null;
      return {
        index: idx + 1,
        ...(wName ? { fullName: wName } : {}),
        ...(wFather ? { fatherName: wFather } : {}),
        ...(wPhone ? { phone: wPhone } : {}),
        ...(wEmail ? { email: wEmail } : {}),
        ...(wAddr ? { address: wAddr } : {}),
        ...(wProf ? { profession: wProf } : {})
      };
    })
    .filter((w): w is FormatDocumentWitnessInput => Boolean(w));

  const prop = (ld.propertyDetails && typeof ld.propertyDetails === 'object' ? ld.propertyDetails : null) ||
    (raw.propertyDetails && typeof raw.propertyDetails === 'object' ? raw.propertyDetails : null);
  const rawFormData =
    (raw.formData && typeof raw.formData === 'object' ? raw.formData : null) ||
    (raw.fields && typeof raw.fields === 'object' ? raw.fields : null) ||
    (raw.answers && typeof raw.answers === 'object' ? raw.answers : null) ||
    {};

  const fields: FormatDocumentFieldEntry[] = [];
  const customNotes: string[] = [];
  const seenFields = new Set<string>();
  const seenNotes = new Set<string>();

  const pushField = (section: string | undefined, rawLabel: string, rawVal: any) => {
    const label = cleanStr(rawLabel);
    if (!label || isAdminMetaKey(label)) return;
    const rawValStr = String(rawVal ?? '').trim();
    if (!rawValStr || isPlatformIndemnityText(rawValStr)) return;
    const value = cleanStr(rawValStr);
    if (!value) return;
    const sig = `${label.toLowerCase().replace(/[^a-z0-9]/g, '')}::${value.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (seenFields.has(sig)) return;
    seenFields.add(sig);
    fields.push({ ...(section ? { section } : {}), label, value });
  };

  const pushNote = (text: string) => {
    const rawTxt = String(text || '').trim();
    if (!rawTxt || isPlatformIndemnityText(rawTxt)) return;
    const cleaned = cleanStr(rawTxt);
    if (!cleaned || cleaned.length < 4) return;
    const sig = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!sig || seenNotes.has(sig)) return;
    seenNotes.add(sig);
    customNotes.push(cleaned);
  };

  // Property details if present
  if (prop && typeof prop === 'object') {
    const propAddr = cleanAddrLeak(assembledAddrs.premisesFullAddress || cleanStr(prop.fullAddress));
    if (propAddr) pushField('Premises', 'Scheduled Premises Address', propAddr);
    if (prop.premisesType) pushField('Premises', 'Premises Type', prop.premisesType);
    if (prop.monthlyRentOrConsideration) pushField('Commercial Terms', 'Monthly Rent / Consideration', `₹${String(prop.monthlyRentOrConsideration).replace(/[₹,\/-]/g, '').trim()}`);
    if (prop.securityDeposit) pushField('Commercial Terms', 'Security Deposit', `₹${String(prop.securityDeposit).replace(/[₹,\/-]/g, '').trim()}`);
    if (prop.maintenanceCharges || raw.maintenanceCharges) pushField('Commercial Terms', 'Maintenance Charges', prop.maintenanceCharges || raw.maintenanceCharges);
    if (prop.lockInPeriodMonths) pushField('Commercial Terms', 'Lock-In Period', `${prop.lockInPeriodMonths} Months`);
    if (prop.noticePeriodDays) pushField('Commercial Terms', 'Notice Period', `${prop.noticePeriodDays} Days`);
    if (prop.utilityChargesBorneBy) pushField('Commercial Terms', 'Utility Charges Borne By', prop.utilityChargesBorneBy);
  }

  // All clean View Q&A entries (covers all 27+ legal forms dynamically)
  for (const entry of viewEntries) {
    if (isAdminMetaKey(entry.key) || isAdminMetaKey(entry.question)) continue;
    if (isAdminLeakText(entry.answer) || isPlatformIndemnityText(entry.question) || isPlatformIndemnityText(entry.answer)) continue;
    if (entry.kind === 'declaration') {
      pushNote(entry.question);
    } else if (isCustomNoteKey(entry.question) && entry.answer.length > 35) {
      pushField(entry.pageTitle || undefined, entry.question, entry.answer);
      pushNote(`${entry.question}: ${entry.answer}`);
    } else {
      pushField(entry.pageTitle || undefined, entry.question, entry.answer);
    }
  }

  // Include explicit custom notes / raw furnishing / rules / boundaries / price fields if present
  for (const [k, v] of Object.entries({ ...rawFormData, ...raw })) {
    if (isAdminMetaKey(k) || typeof v === 'object' || v === null || v === undefined) continue;
    if (/^(customnote|customnotes|specialterms|additionalterms|visitorrule|visiterull|furnishings|fixtures|boundaries|purposeoftenancy|notes|remarks|description)$/i.test(k.replace(/[^a-z0-9]/gi, ''))) {
      pushField('Terms & Notes', k.replace(/([a-z0-9])([A-Z])/g, '$1 $2'), v);
      pushNote(String(v));
    } else if (/^(totalprice|saleprice|purchaseprice|considerationamount|imei|serialnumber|registrationnumber|enginenumber|chassisnumber|encumbrances)$/i.test(k.replace(/[^a-z0-9]/gi, ''))) {
      pushField('Particulars', k.replace(/([a-z0-9])([A-Z])/g, '$1 $2'), v);
    }
  }

  // Raw clauses submitted in order (excluding unmistakable admin/checkout leaks)
  if (Array.isArray(ld.clauses)) {
    for (const c of ld.clauses) {
      if (!c) continue;
      const t = typeof c === 'string' ? '' : String(c.title || '');
      const b = typeof c === 'string' ? c : String(c.body || c.text || '');
      if (isAdminLeakText(`${t} ${b}`) || isPlatformIndemnityText(`${t} ${b}`)) continue;
      pushNote(t ? `${t}: ${b}` : b);
    }
  }

  const rawExecDate = cleanStr(ld.executionDate || nested.executionDate || raw.executionDate);
  const rawCommDate = cleanStr(prop?.leaseCommencementDate || raw.leaseCommencementDate || raw.commencementDate || raw.startDate);
  const rawEndDate = cleanStr(prop?.leaseEndDate || raw.leaseEndDate || raw.expiryDate || raw.endDate);
  const rawTenure = cleanStr(prop?.leaseTenure || (prop?.agreementDurationMonths ? `${prop.agreementDurationMonths} Months` : '') || raw.leaseTenure || raw.leaseDuration);
  const stateName = formatPersonProperName(cleanStr(ld.state || nested.state || order.state || order.stampData?.state || raw.state));
  const execPlace = formatPersonProperName(cleanStr(ld.executionPlace || nested.executionPlace || raw.executionPlace));
  const stampDutyPaidBy = cleanStr(nested.stampDutyPaidBy || order.stampDutyPaidBy || raw.stampDutyPaidBy || order.stampData?.stampDutyPaidBy);
  const stampPaperMode = cleanStr(nested.stampPaperMode || raw.stampPaperMode || raw.stampProcurementMode);

  const rawWithoutWit =
    ld.noWitness === true ||
    ld.withoutWitnesses === true ||
    raw.noWitness === true ||
    raw.withoutWitnesses === true ||
    /without\s*witness/i.test(String(raw.witnessOption || ''));

  const rawWithWit =
    witnesses.length > 0 ||
    ld.includeWitnesses === true ||
    raw.includeWitnesses === true ||
    (/with\s*witness/i.test(String(raw.witnessOption || '')) && !rawWithoutWit);

  return {
    orderId: order.id,
    docType,
    parties,
    fields,
    customNotes,
    witnesses,
    metadata: {
      documentCategoryHint: docCategoryHint,
      ...(stateName ? { state: stateName } : {}),
      ...(execPlace ? { executionPlace: execPlace } : {}),
      ...(rawExecDate ? { executionDate: formatDateDDMMYYYY(rawExecDate) || rawExecDate } : {}),
      ...(rawCommDate ? { commencementDate: formatDateDDMMYYYY(rawCommDate) || rawCommDate } : {}),
      ...(rawEndDate ? { endDate: formatDateDDMMYYYY(rawEndDate) || rawEndDate } : {}),
      ...(rawTenure ? { tenure: rawTenure } : {}),
      ...(stampDutyAmount > 0 ? { stampDutyAmount } : {}),
      ...(stampDutyPaidBy ? { stampDutyPaidBy } : {}),
      ...(stampPaperMode ? { stampPaperMode } : {}),
      ...(order.stampData?.uin ? { stampUin: order.stampData.uin } : {}),
      ...(rawWithWit ? { includeWitnesses: true } : { includeWitnesses: false }),
      explicitlyWithoutWitnesses: rawWithoutWit,
      ...(() => {
        const nocRec = formatPersonProperName(
          cleanStr(ld.nocRecipientName || raw.nocRecipientName || raw.recipientName || raw.authorityName)
        );
        return nocRec ? { nocRecipientName: nocRec } : {};
      })()
    }
  };
}

function stableStringify(obj: any): string {
  if (obj === null || obj === undefined) return 'null';
  if (typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/**
 * Computes a deterministic hash for a decrypted FormatDocumentRequest payload
 * so reopening the same unmodified document reuses the cached Gemini output.
 */
export async function computeFormatPayloadHash(payload: FormatDocumentRequest): Promise<string> {
  const canonical = stableStringify({
    v: HASH_SCHEMA_VERSION,
    docType: payload.docType,
    parties: payload.parties,
    fields: payload.fields,
    customNotes: payload.customNotes,
    witnesses: payload.witnesses,
    metadata: payload.metadata
  });
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(canonical);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);
    }
  } catch {
    // Fall through to pure JS hash
  }
  let h1 = 0xdeadbeef ^ canonical.length;
  let h2 = 0x41c6ce57 ^ canonical.length;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function isAiFormattedSource(source: unknown): source is 'gemini' | 'groq' {
  return source === 'gemini' || source === 'groq';
}

export function getCachedFormattedDocument(orderId: string, payloadHash: string): FormattedLegalA4Document | null {
  const key = `${CACHE_PREFIX}${orderId}_${payloadHash}`;
  const mem = memoryCache.get(key);
  if (mem && isAiFormattedSource(mem.source) && mem.payloadHash === payloadHash) {
    return mem;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && isAiFormattedSource(parsed.source) && parsed.success === true && parsed.payloadHash === payloadHash) {
          memoryCache.set(key, parsed);
          return parsed;
        }
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return null;
}

export function setCachedFormattedDocument(orderId: string, doc: FormattedLegalA4Document): void {
  if (!doc || !isAiFormattedSource(doc.source) || !doc.payloadHash) return;
  // Drop any outdated hash for the same orderId so stale drafts never linger
  clearCachedFormattedDocument(orderId);
  const key = `${CACHE_PREFIX}${orderId}_${doc.payloadHash}`;
  memoryCache.set(key, doc);
  try {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(key, JSON.stringify(doc));
      } catch {
        // Quota hit: prune older cached A4 drafts and retry once
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(LEGACY_CACHE_PREFIX) && k !== key) keysToRemove.push(k);
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
        localStorage.setItem(key, JSON.stringify(doc));
      }
    }
  } catch {
    // Ignore quota errors cleanly
  }
}

export function clearCachedFormattedDocument(orderId: string): void {
  const prefixV2 = `${CACHE_PREFIX}${orderId}_`;
  const prefixV1 = `${LEGACY_CACHE_PREFIX}v1_${orderId}_`;
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(prefixV2) || k.startsWith(prefixV1)) memoryCache.delete(k);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith(prefixV2) || k.startsWith(prefixV1))) toRemove.push(k);
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Ignore storage issues
  }
}

/**
 * Bounded exponential backoff schedule for background auto-format retries
 * (never an infinite loop). Max 5 retry attempts: 2s, 4s, 8s, 15s, 30s.
 */
export const BACKGROUND_RETRY_DELAYS_MS = [2000, 4000, 8000, 15000, 30000] as const;

export function toFormattedDocSnapshot(
  doc: FormattedLegalA4Document,
  proofreadMeta?: NonNullable<Order['formattedDoc']>['proofreadMeta']
): NonNullable<Order['formattedDoc']> {
  const safeSource: 'gemini' | 'groq' = doc.source === 'groq' ? 'groq' : 'gemini';
  return {
    forHash: doc.payloadHash,
    source: safeSource,
    ...(doc.provider ? { provider: doc.provider } : {}),
    ...(doc.fallbackUsed !== undefined ? { fallbackUsed: doc.fallbackUsed } : {}),
    model: doc.model,
    formattedAt: doc.formattedAt,
    sections: {
      header: doc.header,
      partyBlocks: doc.partyBlocks,
      clauses: doc.clauses,
      scheduleItems: doc.scheduleItems,
      executionBlocks: doc.executionBlocks
    },
    ...(proofreadMeta ? { proofreadMeta } : {})
  };
}

export function fromFormattedDocSnapshot(snapshot: Order['formattedDoc']): FormattedLegalA4Document | null {
  if (!snapshot || !isAiFormattedSource(snapshot.source) || !snapshot.forHash || !snapshot.sections) return null;
  const s = snapshot.sections;
  if (!s.header || !Array.isArray(s.clauses) || !Array.isArray(s.partyBlocks) || !s.executionBlocks) {
    return null;
  }
  return {
    success: true,
    source: snapshot.source,
    ...(snapshot.provider ? { provider: snapshot.provider } : {}),
    ...(snapshot.fallbackUsed !== undefined ? { fallbackUsed: snapshot.fallbackUsed } : {}),
    model: snapshot.model || snapshot.source,
    payloadHash: snapshot.forHash,
    formattedAt: snapshot.formattedAt || new Date().toISOString(),
    header: s.header,
    partyBlocks: s.partyBlocks,
    clauses: s.clauses,
    scheduleItems: Array.isArray(s.scheduleItems) ? s.scheduleItems : [],
    executionBlocks: s.executionBlocks
  };
}

function stripRawBase64Uri(val?: string): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:') && trimmed.length > 64_000) return undefined;
  return trimmed;
}

export function buildCanonicalAttachmentsAndEsign(order: Order): {
  canonicalAttachments: NonNullable<Order['canonicalAttachments']>;
  canonicalEsign?: NonNullable<Order['canonicalEsign']>;
} {
  const estampUrl =
    stripRawBase64Uri(order.stampData?.scanUrl) ||
    stripRawBase64Uri(order.stampData?.eStampPaperUrl) ||
    stripRawBase64Uri(order.stampData?.pdfUrl);
  const signedPdfUrl =
    stripRawBase64Uri(order.esignStatus?.signedPdfArchivedUrl) ||
    stripRawBase64Uri(order.esignStatus?.signedPdfUrl);
  const files = Array.isArray(order.uploadedFiles)
    ? order.uploadedFiles
        .filter((f) => f && typeof f.url === 'string' && !f.url.startsWith('data:'))
        .map((f) => ({
          name: f.name,
          url: f.url,
          kind: f.kind,
          ...(f.mimeType ? { mimeType: f.mimeType } : {})
        }))
    : undefined;

  const canonicalAttachments: NonNullable<Order['canonicalAttachments']> = {
    ...(estampUrl ? { estampUrl } : {}),
    ...(signedPdfUrl ? { signedPdfUrl } : {}),
    ...(files && files.length > 0 ? { files } : {})
  };

  const canonicalEsign = order.esignStatus
    ? {
        ...(order.esignStatus.status ? { status: order.esignStatus.status } : {}),
        ...(order.esignStatus.requestId || order.esignStatus.transactionId
          ? { referenceId: order.esignStatus.requestId || order.esignStatus.transactionId }
          : {}),
        ...(order.esignStatus.completedAt ? { completedAt: order.esignStatus.completedAt } : {})
      }
    : undefined;

  return { canonicalAttachments, ...(canonicalEsign ? { canonicalEsign } : {}) };
}

/**
 * Strips raw base64 PDF/image blobs and encrypted ciphertext from order JSON
 * before persisting to DB or localStorage. Fixes the previous no-op fallback
 * (`stripBigUri(val) || val`).
 */
export function sanitizeOrderForStorage(order: Order): Order {
  const { canonicalAttachments, canonicalEsign } = buildCanonicalAttachmentsAndEsign(order);
  const cleanEsign = order.esignStatus
    ? (() => {
        const { signedPdfBackupBase64: _dropB64, ...restEsign } = order.esignStatus;
        return restEsign;
      })()
    : order.esignStatus;

  const cleanStamp = order.stampData
    ? {
        ...order.stampData,
        ...(order.stampData.scanUrl !== undefined ? { scanUrl: stripRawBase64Uri(order.stampData.scanUrl) } : {}),
        ...(order.stampData.eStampPaperUrl !== undefined ? { eStampPaperUrl: stripRawBase64Uri(order.stampData.eStampPaperUrl) } : {}),
        ...(order.stampData.pdfUrl !== undefined ? { pdfUrl: stripRawBase64Uri(order.stampData.pdfUrl) } : {})
      }
    : order.stampData;

  const cleanRawPayload =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? (() => {
          const { originalReceivedPayload: _dropDup, ...restRaw } = order.rawPayload;
          return restRaw;
        })()
      : order.rawPayload;

  const cleanOrder: Order = {
    ...order,
    ...(cleanEsign !== undefined ? { esignStatus: cleanEsign } : {}),
    ...(cleanStamp !== undefined ? { stampData: cleanStamp } : {}),
    ...(cleanRawPayload !== undefined ? { rawPayload: cleanRawPayload } : {}),
    canonicalAttachments,
    ...(canonicalEsign ? { canonicalEsign } : {})
  };

  if (order.status !== 'pending_decryption' && cleanOrder.encryptedPayload) {
    delete cleanOrder.encryptedPayload;
  }

  return cleanOrder;
}

