/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Deterministic Protected-Fact Scanner & Silent Auto-Healer (ZERO AI)
 * Compares authoritative Website 1 / Edit+Save order facts (including every
 * clean View-tab field and witness) against any AI-proofread legal document.
 *
 * Rules:
 * - Core protected fields (Name, Father's/Husband's Name, Mother's Name, DOB,
 *   Address, PIN Code, Mobile, Email, PAN, Aadhaar, GSTIN/CIN, Stamp Duty,
 *   Execution Date/Place) are ALWAYS auto-restored / auto-injected directly
 *   into the ready-to-use document if AI drops, blanks, or alters them.
 * - Core fields NEVER trigger yellow "AI missed this" warnings.
 * - Any other real View-tab field or witness dropped by AI is ALSO
 *   automatically restored into the Schedule / Witness block first so the
 *   returned document is immediately complete and ready to use.
 * - Zero UI/checkout/plan/e-sign/indemnity noise is ever injected.
 */

import { AiFactMismatch, Order } from '../types';
import { extractNestedOrderContext } from './formFieldExtractor';
import { buildFormatDocumentRequestFromOrder, type FormattedLegalA4Document } from './formatDocumentTypes';
import { polishFormattedLegalDocument, isIndividualEntityType, isInternalTechLeakKey } from './documentQualityGuard';
import {
  collapseDuplicateParens,
  formatDateDDMMYYYY,
  formatPersonProperName,
  isBannedNoiseKey,
  isBannedNoiseText,
  isMissingPlaceholderValue,
  isPlatformIndemnityText
} from './legalDocumentHelpers';

export interface ProtectedFact {
  fieldKey: string;
  label: string;
  scheduleLabel: string;
  value: string;
  kind: 'name' | 'id' | 'phone' | 'email' | 'date' | 'amount' | 'address' | 'text';
  strictDigits?: boolean;
  core: boolean;
  partyIndex?: number;
}

export interface FactScanResult {
  doc: FormattedLegalA4Document;
  status: 'ready_final' | 'approved_with_warnings';
  autoCorrectedCount: number;
  autoCorrectedItems: AiFactMismatch[];
  remainingMistakes: AiFactMismatch[];
}

const NOISE_FIELD_KEY_RE =
  /^(?:show\s*status(?:\s*box)?|submission\s*(?:kind|type|mode|overview)|selected\s*plan|plan\s*(?:selected|name|type|option)?|chosen\s*plan|pricing\s*plan|checkout\s*plan|billing\s*plan|order\s*plan|notary\s*plan|delivery\s*(?:plan|mode|type)|signing\s*mode|service\s*(?:plan|mode|type)|execution\s*mode|processing\s*mode|e[\s-]*sign\s*(?:mode|type|option)|digital\s*e[\s-]*sign|package\s*name|selected\s*package|total\s*(?:amount\s*)?payable\s*post[\s-]*delivery(?:\s*\(inr\))?|checkout\s*total|order\s*total\s*paid|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|witness\s*add[\s-]*on|with\s*witness\s*sign(?:\s*\([^)]*\))?|consent\s*proof|user[\s-]*agent|record\s*hash|hmac|page\s*number|section\s*title|signature\s*verified|encrypted\s*payload|state\s*\/\s*union\s*territory\s*selected|document\s*category|type\s*of\s*document|is\s*above\s*18)$/i;

const BARE_BOOL_RE = /^(?:yes|no|true|false|checked|ticked|accepted|agreed|confirmed|selected)$/i;

function normAlphaNum(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normDigits(s: string): string {
  return String(s || '').replace(/\D+/g, '');
}

function normDateComparable(s: string): string {
  const formatted = formatDateDDMMYYYY(s);
  return formatted ? formatted.replace(/\s+/g, '') : normAlphaNum(s);
}

function normTextLoose(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlaceholder(val: any): boolean {
  const s = String(val ?? '').trim();
  if (!s) return true;
  if (isMissingPlaceholderValue(s)) return true;
  return /^(client|customer|not provided|n\/a|none|null|undefined|tbd|-+|_+)$/i.test(s);
}

function cleanStr(val: any): string {
  const s = collapseDuplicateParens(String(val ?? '').trim());
  return isPlaceholder(s) ? '' : s;
}

function stripLeadingCurrencyFromAddr(raw: string): string {
  return String(raw || '')
    .replace(/^(?:(?:₹|rs\.?|inr)\s*\d[\d,.]*(?:\s*\/-)?\s*[,;\-–—]+\s*)+/i, '')
    .trim();
}

function isUnsafeNoiseField(label: string, value: string): boolean {
  if (!label || !value) return true;
  if (NOISE_FIELD_KEY_RE.test(label.trim())) return true;
  if (isInternalTechLeakKey(label)) return true;
  if (/^entity\s*type$/i.test(label.trim()) && isIndividualEntityType(value)) return true;
  if (isBannedNoiseKey(label)) return true;
  if (isBannedNoiseText(`${label}: ${value}`)) return true;
  if (isPlatformIndemnityText(label) || isPlatformIndemnityText(value)) return true;
  return false;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function contentWordTokens(s: string): string[] {
  const stop = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'shall', 'will', 'are', 'was',
    'were', 'been', 'have', 'has', 'had', 'not', 'any', 'all', 'its', 'their', 'under',
    'into', 'upon', 'per', 'may', 'can', 'such', 'which', 'who', 'whom', 'than', 'then',
    'also', 'only', 'both', 'each', 'hereby', 'thereof', 'herein', 'within', 'without'
  ]);
  return normTextLoose(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
}

function findMotherNameFromOrder(
  order: Order,
  viewFields: Array<{ label: string; value: string }>,
  partyIdx: 0 | 1
): string {
  const ldParty = partyIdx === 0 ? (order.legalData?.party1 as any) : (order.legalData?.party2 as any);
  const raw: Record<string, any> = order.rawPayload && typeof order.rawPayload === 'object' ? order.rawPayload : {};
  const rawParty =
    partyIdx === 0
      ? (raw.party1 || raw.firstParty || raw.deponent || raw.applicant || {})
      : (raw.party2 || raw.secondParty || {});

  const directCandidates = [
    ldParty?.motherName,
    ldParty?.mothersName,
    ldParty?.mother_name,
    rawParty?.motherName,
    rawParty?.mothersName,
    rawParty?.mother_name,
    ...(partyIdx === 0 ? [raw.motherName, raw.mothersName, raw.mother_name, raw.deponentMotherName, raw.applicantMotherName] : [])
  ];
  for (const c of directCandidates) {
    const val = cleanStr(c);
    if (val && normAlphaNum(val).length >= 2) return formatPersonProperName(val);
  }

  for (const f of viewFields) {
    if (!/\bmother'?s?\s*name\b|\bname\s+of\s+(?:the\s+)?mother\b/i.test(f.label)) continue;
    const isP2 = /\b(?:second\s*party|party\s*2|tenant|lessee|buyer|licensee|receiver)\b/i.test(f.label);
    if ((partyIdx === 1) !== isP2) continue;
    const val = cleanStr(f.value);
    if (val && normAlphaNum(val).length >= 2) return formatPersonProperName(val);
  }
  return '';
}

function findDobFromOrder(
  order: Order,
  ctxParty: any,
  viewFields: Array<{ label: string; value: string }>,
  partyIdx: 0 | 1
): string {
  const ldParty = partyIdx === 0 ? (order.legalData?.party1 as any) : (order.legalData?.party2 as any);
  const raw: Record<string, any> = order.rawPayload && typeof order.rawPayload === 'object' ? order.rawPayload : {};
  const rawParty =
    partyIdx === 0
      ? (raw.party1 || raw.firstParty || raw.deponent || raw.applicant || {})
      : (raw.party2 || raw.secondParty || {});

  const directCandidates = [
    ctxParty?.dob,
    ldParty?.dob,
    ldParty?.dateOfBirth,
    rawParty?.dob,
    rawParty?.dateOfBirth,
    ...(partyIdx === 0 ? [raw.dob, raw.dateOfBirth, raw.deponentDob, raw.applicantDob] : [])
  ];
  for (const c of directCandidates) {
    const val = cleanStr(c);
    if (!val) continue;
    return formatDateDDMMYYYY(val) || val;
  }

  for (const f of viewFields) {
    if (!/\b(?:date\s*of\s*birth|d\.?o\.?b\.?|birth\s*date)\b/i.test(f.label)) continue;
    const isP2 = /\b(?:second\s*party|party\s*2|tenant|lessee|buyer|licensee|receiver)\b/i.test(f.label);
    if ((partyIdx === 1) !== isP2) continue;
    const val = cleanStr(f.value);
    if (val) return formatDateDDMMYYYY(val) || val;
  }
  return '';
}

/**
 * Extracts authoritative core protected facts from the order (Website 1 / latest Edit+Save).
 */
export function extractProtectedFacts(order: Order): ProtectedFact[] {
  const ctx = extractNestedOrderContext(order);
  const req = buildFormatDocumentRequestFromOrder(order);
  const facts: ProtectedFact[] = [];
  const seenKeys = new Set<string>();

  const hasTwoParties = Boolean(
    ctx.hasRealParty2 ||
      ctx.party2?.fullName ||
      order.legalData?.party2?.fullName ||
      req.parties.length >= 2
  );
  const prefixFor = (partyIdx: 0 | 1) =>
    hasTwoParties ? (partyIdx === 0 ? 'First Party ' : 'Second Party ') : '';

  const push = (fact: ProtectedFact) => {
    const val = cleanStr(fact.value);
    if (!val || seenKeys.has(fact.fieldKey)) return;
    if (fact.kind === 'name' && normAlphaNum(val).length < 2) return;
    if (fact.kind === 'phone' && normDigits(val).length < 7) return;
    if (fact.kind === 'address' && normAlphaNum(val).length < 6) return;
    seenKeys.add(fact.fieldKey);
    facts.push({ ...fact, value: val });
  };

  // Party 1
  const p1Req = req.parties[0];
  const p1Prefix = prefixFor(0);
  const p1Name = cleanStr(p1Req?.fullName || ctx.party1.fullName || order.legalData?.party1?.fullName || order.clientName);
  push({ fieldKey: 'party1.fullName', label: `${p1Prefix}Name`, scheduleLabel: `${p1Prefix}Name`, value: p1Name, kind: 'name', core: true, partyIndex: 0 });
  push({
    fieldKey: 'party1.relativeName',
    label: `${p1Prefix}Father's / Husband's Name`,
    scheduleLabel: `${p1Prefix}Father's / Husband's Name`,
    value: cleanStr(p1Req?.relativeName || ctx.party1.relativeName || order.legalData?.party1?.relativeName),
    kind: 'name',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.motherName',
    label: `${p1Prefix}Mother's Name`,
    scheduleLabel: `${p1Prefix}Mother's Name`,
    value: findMotherNameFromOrder(order, req.fields, 0),
    kind: 'name',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.dob',
    label: `${p1Prefix}Date of Birth`,
    scheduleLabel: `${p1Prefix}Date of Birth`,
    value: findDobFromOrder(order, ctx.party1, req.fields, 0),
    kind: 'date',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.address',
    label: `${p1Prefix}Address`,
    scheduleLabel: `${p1Prefix}Residential Address`,
    value: stripLeadingCurrencyFromAddr(cleanStr(p1Req?.address || ctx.party1.address || order.legalData?.party1?.address)),
    kind: 'address',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.pincode',
    label: `${p1Prefix}PIN Code`,
    scheduleLabel: `${p1Prefix}PIN Code`,
    value: cleanStr(p1Req?.pincode || ctx.party1.pincode || order.legalData?.party1?.pincode),
    kind: 'id',
    strictDigits: true,
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.phone',
    label: `${p1Prefix}Mobile Number`,
    scheduleLabel: `${p1Prefix}Mobile Number`,
    value: cleanStr(p1Req?.phone || ctx.party1.phone || ctx.clientPhone || order.legalData?.party1?.phone || order.clientPhone),
    kind: 'phone',
    strictDigits: true,
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.email',
    label: `${p1Prefix}Email Address`,
    scheduleLabel: `${p1Prefix}Email Address`,
    value: cleanStr(p1Req?.email || ctx.party1.email || ctx.clientEmail || order.legalData?.party1?.email || order.clientEmail),
    kind: 'email',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.pan',
    label: `${p1Prefix}PAN Number`,
    scheduleLabel: `${p1Prefix}PAN Card Number`,
    value: cleanStr(p1Req?.pan || ctx.party1.pan || order.legalData?.party1?.pan).toUpperCase(),
    kind: 'id',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.aadhaar',
    label: `${p1Prefix}Aadhaar Number`,
    scheduleLabel: `${p1Prefix}Aadhaar Card Number`,
    value: cleanStr(p1Req?.aadhaar || (ctx.party1 as any).aadhaar || (ctx.party1 as any).aadhaarLast4 || order.legalData?.party1?.aadhaarLast4),
    kind: 'id',
    strictDigits: true,
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.gstin',
    label: `${p1Prefix}GSTIN`,
    scheduleLabel: `${p1Prefix}GSTIN`,
    value: cleanStr(p1Req?.gstin || ctx.party1.gstin || (order.legalData?.party1 as any)?.gstin).toUpperCase(),
    kind: 'id',
    core: true,
    partyIndex: 0
  });
  push({
    fieldKey: 'party1.cin',
    label: `${p1Prefix}CIN`,
    scheduleLabel: `${p1Prefix}CIN`,
    value: cleanStr(p1Req?.cin || ctx.party1.cin || (order.legalData?.party1 as any)?.cin).toUpperCase(),
    kind: 'id',
    core: true,
    partyIndex: 0
  });

  // Party 2 (if present)
  if (hasTwoParties) {
    const p2Req = req.parties[1];
    const p2Prefix = prefixFor(1);
    push({
      fieldKey: 'party2.fullName',
      label: `${p2Prefix}Name`,
      scheduleLabel: `${p2Prefix}Name`,
      value: cleanStr(p2Req?.fullName || ctx.party2?.fullName || order.legalData?.party2?.fullName),
      kind: 'name',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.relativeName',
      label: `${p2Prefix}Father's / Husband's Name`,
      scheduleLabel: `${p2Prefix}Father's / Husband's Name`,
      value: cleanStr(p2Req?.relativeName || ctx.party2?.relativeName || order.legalData?.party2?.relativeName),
      kind: 'name',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.motherName',
      label: `${p2Prefix}Mother's Name`,
      scheduleLabel: `${p2Prefix}Mother's Name`,
      value: findMotherNameFromOrder(order, req.fields, 1),
      kind: 'name',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.dob',
      label: `${p2Prefix}Date of Birth`,
      scheduleLabel: `${p2Prefix}Date of Birth`,
      value: findDobFromOrder(order, ctx.party2, req.fields, 1),
      kind: 'date',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.address',
      label: `${p2Prefix}Address`,
      scheduleLabel: `${p2Prefix}Residential Address`,
      value: stripLeadingCurrencyFromAddr(cleanStr(p2Req?.address || ctx.party2?.address || order.legalData?.party2?.address)),
      kind: 'address',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.pincode',
      label: `${p2Prefix}PIN Code`,
      scheduleLabel: `${p2Prefix}PIN Code`,
      value: cleanStr(p2Req?.pincode || ctx.party2?.pincode || order.legalData?.party2?.pincode),
      kind: 'id',
      strictDigits: true,
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.phone',
      label: `${p2Prefix}Mobile Number`,
      scheduleLabel: `${p2Prefix}Mobile Number`,
      value: cleanStr(p2Req?.phone || ctx.party2?.phone || order.legalData?.party2?.phone),
      kind: 'phone',
      strictDigits: true,
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.email',
      label: `${p2Prefix}Email Address`,
      scheduleLabel: `${p2Prefix}Email Address`,
      value: cleanStr(p2Req?.email || ctx.party2?.email || order.legalData?.party2?.email),
      kind: 'email',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.pan',
      label: `${p2Prefix}PAN Number`,
      scheduleLabel: `${p2Prefix}PAN Card Number`,
      value: cleanStr(p2Req?.pan || ctx.party2?.pan || order.legalData?.party2?.pan).toUpperCase(),
      kind: 'id',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.aadhaar',
      label: `${p2Prefix}Aadhaar Number`,
      scheduleLabel: `${p2Prefix}Aadhaar Card Number`,
      value: cleanStr(p2Req?.aadhaar || (ctx.party2 as any)?.aadhaar || (ctx.party2 as any)?.aadhaarLast4 || order.legalData?.party2?.aadhaarLast4),
      kind: 'id',
      strictDigits: true,
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.gstin',
      label: `${p2Prefix}GSTIN`,
      scheduleLabel: `${p2Prefix}GSTIN`,
      value: cleanStr(p2Req?.gstin || ctx.party2?.gstin || (order.legalData?.party2 as any)?.gstin).toUpperCase(),
      kind: 'id',
      core: true,
      partyIndex: 1
    });
    push({
      fieldKey: 'party2.cin',
      label: `${p2Prefix}CIN`,
      scheduleLabel: `${p2Prefix}CIN`,
      value: cleanStr(p2Req?.cin || ctx.party2?.cin || (order.legalData?.party2 as any)?.cin).toUpperCase(),
      kind: 'id',
      core: true,
      partyIndex: 1
    });
  }

  // Stamp Duty Value (only when > 0 in authoritative input)
  const rawStamp = Number(
    String(
      req.metadata?.stampDutyAmount ||
        ctx.stampDutyValue ||
        order.stampDutyValue ||
        order.legalData?.stampDutyAmount ||
        order.stampData?.stampDutyAmount ||
        0
    ).replace(/[^0-9.]/g, '')
  );
  if (Number.isFinite(rawStamp) && rawStamp > 0) {
    push({
      fieldKey: 'stampDutyAmount',
      label: 'Stamp Duty Value',
      scheduleLabel: 'Stamp Duty Value',
      value: `₹${Math.round(rawStamp)}`,
      kind: 'amount',
      strictDigits: true,
      core: true
    });
  }

  // Execution Date
  const execDate = cleanStr(req.metadata?.executionDate || order.legalData?.executionDate || ctx.executionDate);
  if (execDate) {
    push({
      fieldKey: 'executionDate',
      label: 'Execution Date',
      scheduleLabel: 'Execution Date',
      value: formatDateDDMMYYYY(execDate) || execDate,
      kind: 'date',
      core: true
    });
  }

  return facts;
}

function collectAllText(doc: FormattedLegalA4Document): string {
  const parts: string[] = [
    doc.header?.documentTitle || '',
    doc.header?.statutoryArticle || '',
    doc.header?.jurisdictionLine || '',
    doc.header?.stampDutyAmount ? `₹${doc.header.stampDutyAmount}` : '',
    doc.header?.stampDutyPaidBy || '',
    doc.header?.executionDate || '',
    doc.header?.executionPlace || '',
    doc.header?.commencementDate || '',
    doc.header?.tenure || '',
    doc.header?.preambleText || '',
    doc.header?.recitalText || '',
    doc.header?.operativeHeading || ''
  ];
  for (const p of doc.partyBlocks || []) {
    parts.push(p.roleLabel || '', p.displayName || '', p.introductionParagraph || '');
  }
  for (const s of doc.scheduleItems || []) {
    parts.push(s.label || '', s.value || '');
  }
  for (const c of doc.clauses || []) {
    parts.push(c.title || '', c.body || '');
  }
  if (doc.executionBlocks) {
    parts.push(doc.executionBlocks.verificationClause || '', doc.executionBlocks.closingStatement || '');
    for (const sig of doc.executionBlocks.signatories || []) {
      parts.push(sig.roleLabel || '', sig.displayName || '', sig.subLabel || '');
    }
    for (const w of doc.executionBlocks.witnesses || []) {
      parts.push(w.label || '', w.displayName || '', w.details || '');
    }
  }
  return parts.join('\n');
}

function replaceTextInDoc(doc: FormattedLegalA4Document, findStr: string, replaceStr: string): number {
  if (!findStr || findStr === replaceStr) return 0;
  const re = new RegExp(escapeRegExp(findStr), 'gi');
  let count = 0;
  const sub = (s: string) => {
    if (!s) return s;
    return s.replace(re, () => {
      count += 1;
      return replaceStr;
    });
  };
  doc.header.preambleText = sub(doc.header.preambleText);
  doc.header.recitalText = sub(doc.header.recitalText);
  doc.header.jurisdictionLine = sub(doc.header.jurisdictionLine);
  doc.partyBlocks = (doc.partyBlocks || []).map((p) => ({
    ...p,
    displayName: sub(p.displayName),
    introductionParagraph: sub(p.introductionParagraph)
  }));
  doc.scheduleItems = (doc.scheduleItems || []).map((it) => ({
    ...it,
    value: sub(it.value)
  }));
  doc.clauses = (doc.clauses || []).map((c) => ({
    ...c,
    body: sub(c.body)
  }));
  if (doc.executionBlocks) {
    doc.executionBlocks.verificationClause = sub(doc.executionBlocks.verificationClause);
    doc.executionBlocks.closingStatement = sub(doc.executionBlocks.closingStatement);
    doc.executionBlocks.signatories = (doc.executionBlocks.signatories || []).map((s) => ({
      ...s,
      displayName: sub(s.displayName)
    }));
  }
  return count;
}

function factExistsInText(fact: ProtectedFact, allText: string): boolean {
  if (fact.kind === 'date') {
    const targetNorm = normDateComparable(fact.value);
    if (!targetNorm) return true;
    const rawMatches = allText.match(/\b\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}\b/g) || [];
    if (rawMatches.some((m) => normDateComparable(m) === targetNorm)) return true;
    return normAlphaNum(allText).includes(normAlphaNum(fact.value));
  }
  if (fact.kind === 'amount') {
    const target = normDigits(fact.value);
    if (!target) return true;
    const allNums = (allText.match(/\d[\d,]*/g) || []).map((m) => normDigits(m));
    return allNums.includes(target);
  }
  if (fact.kind === 'phone') {
    const target = normDigits(fact.value);
    const tail10 = target.length >= 10 ? target.slice(-10) : target;
    return normDigits(allText).includes(tail10);
  }
  if (fact.kind === 'email') {
    return allText.toLowerCase().includes(fact.value.toLowerCase());
  }
  if (fact.kind === 'id') {
    if (fact.strictDigits) {
      const target = normDigits(fact.value);
      const tail = target.length >= 4 ? target.slice(-4) : target;
      return normDigits(allText).includes(target) || (fact.fieldKey.endsWith('aadhaar') && normDigits(allText).includes(tail));
    }
    return normAlphaNum(allText).includes(normAlphaNum(fact.value));
  }
  if (fact.kind === 'address') {
    const targetNorm = normAlphaNum(fact.value);
    const textNorm = normAlphaNum(allText);
    if (textNorm.includes(targetNorm)) return true;
    // Check if the majority of meaningful address tokens (and PIN if present) appear in the text
    const pins = fact.value.match(/\b\d{6}\b/g) || [];
    if (pins.some((pin) => !textNorm.includes(pin))) return false;
    const tokens = contentWordTokens(fact.value);
    if (tokens.length === 0) return true;
    const matched = tokens.filter((tok) => normTextLoose(allText).includes(tok));
    return matched.length / tokens.length >= 0.75;
  }
  const looseTarget = normTextLoose(fact.value);
  const looseText = normTextLoose(allText);
  if (looseText.includes(looseTarget)) return true;
  return normAlphaNum(allText).includes(normAlphaNum(fact.value));
}

function findSimilarNameCandidate(targetName: string, doc: FormattedLegalA4Document): string | null {
  const tNorm = normAlphaNum(targetName);
  if (tNorm.length < 4) return null;
  const maxDist = tNorm.length <= 6 ? 1 : 2;
  const targetTokens = targetName.trim().split(/\s+/).length;

  const candidates: string[] = [];
  for (const p of doc.partyBlocks || []) {
    if (p.displayName) candidates.push(p.displayName.trim());
  }
  for (const s of doc.executionBlocks?.signatories || []) {
    if (s.displayName) candidates.push(s.displayName.trim());
  }

  for (const cand of candidates) {
    const cNorm = normAlphaNum(cand);
    if (!cNorm || cNorm === tNorm) continue;
    const dist = levenshtein(tNorm, cNorm);
    if (dist > 0 && dist <= maxDist) {
      return cand;
    }
    const candTokens = cand.split(/\s+/).length;
    if (candTokens === targetTokens && dist <= Math.max(2, Math.floor(tNorm.length * 0.25))) {
      return cand;
    }
  }
  return null;
}

function findLikelyAiMismatchSnippet(fact: ProtectedFact, fullText: string): string {
  if (fact.kind === 'email') {
    const emails = fullText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
    const targetDomain = fact.value.split('@')[1]?.toLowerCase() || '';
    const close = emails.find((e) => targetDomain && e.toLowerCase().endsWith(targetDomain));
    return close || '';
  }
  if (fact.kind === 'phone') {
    const phones = fullText.match(/(?:\+91[\s-]?)?[6-9]\d{9}/g) || [];
    return phones.find((p) => normDigits(p).slice(-10) !== normDigits(fact.value).slice(-10)) || '';
  }
  if (fact.fieldKey.endsWith('.pan')) {
    const pans = fullText.match(/\b[A-Z]{5}\d{4}[A-Z]\b/g) || [];
    return pans.find((p) => p !== fact.value.toUpperCase()) || '';
  }
  if (fact.fieldKey.endsWith('.aadhaar')) {
    const aads = fullText.match(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g) || [];
    return aads.find((a) => normDigits(a) !== normDigits(fact.value)) || '';
  }
  return '';
}

function upsertScheduleItem(
  doc: FormattedLegalA4Document,
  label: string,
  value: string,
  matchRe?: RegExp
): boolean {
  const cleanLbl = collapseDuplicateParens(label.trim());
  const cleanVal = collapseDuplicateParens(value.trim());
  if (!cleanLbl || !cleanVal || isUnsafeNoiseField(cleanLbl, cleanVal)) return false;
  if (!Array.isArray(doc.scheduleItems)) doc.scheduleItems = [];

  const targetNorm = normAlphaNum(cleanLbl);
  const existingIdx = doc.scheduleItems.findIndex((it) => {
    const itNorm = normAlphaNum(it.label || '');
    if (itNorm && itNorm === targetNorm) return true;
    if (matchRe && matchRe.test(it.label || '')) return true;
    return false;
  });

  if (existingIdx !== -1) {
    const prevVal = String(doc.scheduleItems[existingIdx].value || '').trim();
    if (normAlphaNum(prevVal) === normAlphaNum(cleanVal)) return false;
    doc.scheduleItems[existingIdx] = { label: doc.scheduleItems[existingIdx].label || cleanLbl, value: cleanVal };
    return true;
  }

  doc.scheduleItems.push({ label: cleanLbl, value: cleanVal });
  return true;
}

function buildScheduleLabelMatchRegex(fact: ProtectedFact): RegExp | undefined {
  const partyGuard = fact.partyIndex === 1
    ? '(?:second\\s*party|party\\s*2|tenant|lessee|buyer|licensee)'
    : '(?:first\\s*party|party\\s*1|deponent|landlord|lessor|seller|owner|issuer|declarant)';
  if (fact.fieldKey.endsWith('.motherName')) return new RegExp(`${partyGuard}.*mother|mother'?s?\\s*name`, 'i');
  if (fact.fieldKey.endsWith('.relativeName')) return new RegExp(`${partyGuard}.*(?:father|husband|s\\/o|d\\/o|w\\/o)|^(?:father|husband)'?s?\\s*name`, 'i');
  if (fact.fieldKey.endsWith('.dob')) return new RegExp(`${partyGuard}.*(?:dob|birth)|^(?:date\\s*of\\s*birth|dob)`, 'i');
  if (fact.fieldKey.endsWith('.address')) return new RegExp(`${partyGuard}.*address|^(?:residential\\s*)?address$`, 'i');
  if (fact.fieldKey.endsWith('.phone')) return new RegExp(`${partyGuard}.*(?:phone|mobile)|^(?:phone|mobile)(?:\\s*number)?$`, 'i');
  if (fact.fieldKey.endsWith('.email')) return new RegExp(`${partyGuard}.*email|^email(?:\\s*address)?$`, 'i');
  if (fact.fieldKey.endsWith('.pan')) return new RegExp(`${partyGuard}.*pan|^pan(?:\\s*card)?(?:\\s*number)?$`, 'i');
  if (fact.fieldKey.endsWith('.aadhaar')) return new RegExp(`${partyGuard}.*aadhaar|^aadhaar(?:\\s*card)?(?:\\s*number)?$`, 'i');
  if (fact.fieldKey.endsWith('.pincode')) return new RegExp(`${partyGuard}.*pin|^pin(?:\\s*code)?$`, 'i');
  if (fact.fieldKey === 'stampDutyAmount') return /stamp\s*duty(?:\s*(?:amount|value))?/i;
  if (fact.fieldKey === 'executionDate') return /execution\s*date/i;
  return undefined;
}

function isFieldValueAlreadyInText(label: string, value: string, allText: string): boolean {
  const cleanVal = value.trim();
  if (!cleanVal) return true;
  if (BARE_BOOL_RE.test(cleanVal)) return true;

  // Date values
  if (/^\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}$/.test(cleanVal)) {
    const targetNorm = normDateComparable(cleanVal);
    const rawMatches = allText.match(/\b\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}\b/g) || [];
    if (rawMatches.some((m) => normDateComparable(m) === targetNorm)) return true;
  }

  // Exact normalized substring
  const valAlpha = normAlphaNum(cleanVal);
  const textAlpha = normAlphaNum(allText);
  if (valAlpha.length >= 2 && textAlpha.includes(valAlpha)) return true;

  // Currency / numeric amounts (e.g. "₹10,000" vs "10000")
  if (/^(?:₹|rs\.?|inr)?\s*[\d,.]+(?:\s*\/-)?$/i.test(cleanVal)) {
    const targetDigits = normDigits(cleanVal);
    if (targetDigits) {
      const allNums = (allText.match(/\d[\d,]*/g) || []).map((m) => normDigits(m));
      if (allNums.includes(targetDigits)) return true;
    }
  }

  // Long prose/declarations: consider covered if >= 45% of meaningful words appear
  const tokens = contentWordTokens(cleanVal);
  if (cleanVal.length > 50 && tokens.length >= 4) {
    const lowerText = normTextLoose(allText);
    const matched = tokens.filter((t) => lowerText.includes(t));
    if (matched.length / tokens.length >= 0.45) return true;
  }

  // Short label-paired field where value is numeric+unit (e.g. "10 Months" vs "10 Month")
  const numUnit = cleanVal.match(/^(\d+)\s+([a-zA-Z]+)/);
  if (numUnit) {
    const re = new RegExp(`\\b${numUnit[1]}\\s+${escapeRegExp(numUnit[2].replace(/s$/i, ''))}s?\\b`, 'i');
    if (re.test(allText)) return true;
  }

  // If the field label is a name/DOB/address/phone/email/PAN/Aadhaar already handled as a core fact
  if (/^(?:first\s*party|second\s*party|deponent|applicant|landlord|tenant|lessor|lessee)?\s*(?:full\s*)?(?:name|father'?s?\s*(?:\/\s*husband'?s?)?\s*name|mother'?s?\s*name|date\s*of\s*birth|dob|mobile|phone|email|pan|aadhaar|pin\s*code)$/i.test(label.trim())) {
    return true;
  }

  return false;
}

/**
 * Main scanner + silent auto-healer executed AFTER AI returns a proofread document
 * (and safe to run idempotently on any saved snapshot).
 *
 * 1. Fixes Party Names, Signatories, Stamp Duty, Execution Date/Place directly.
 * 2. Restores/injects ANY dropped or altered Core field (Name, Father's Name,
 *    Mother's Name, DOB, Address, PIN, Mobile, Email, PAN, Aadhaar, GSTIN, CIN,
 *    Stamp Duty, Execution Date) directly into the document without warning.
 * 3. Automatically restores ANY other dropped real View-tab field into
 *    scheduleItems and any dropped submitted witness into executionBlocks.witnesses.
 */
export function scanAndReconcileFormattedDoc(
  order: Order,
  incomingDoc: FormattedLegalA4Document
): FactScanResult {
  const doc: FormattedLegalA4Document = JSON.parse(JSON.stringify(incomingDoc));
  if (!doc.header) {
    doc.header = {
      documentTitle: order.formName || 'LEGAL DOCUMENT',
      documentCategory: 'agreement',
      statutoryArticle: '',
      jurisdictionLine: '',
      stampDutyAmount: 0,
      stampDutyPaidBy: '',
      executionDate: '',
      executionPlace: '',
      commencementDate: '',
      tenure: '',
      preambleText: '',
      recitalText: '',
      operativeHeading: ''
    };
  }
  if (!Array.isArray(doc.partyBlocks)) doc.partyBlocks = [];
  if (!Array.isArray(doc.clauses)) doc.clauses = [];
  if (!Array.isArray(doc.scheduleItems)) doc.scheduleItems = [];
  if (!doc.executionBlocks) {
    doc.executionBlocks = { verificationClause: '', closingStatement: '', signatories: [], witnesses: [] };
  }

  const req = buildFormatDocumentRequestFromOrder(order);
  const ctx = extractNestedOrderContext(order);
  const facts = extractProtectedFacts(order);
  const autoCorrectedItems: AiFactMismatch[] = [];
  const remainingMistakes: AiFactMismatch[] = [];

  const recordFix = (item: Omit<AiFactMismatch, 'autoCorrected'>) => {
    autoCorrectedItems.push({ ...item, autoCorrected: true });
  };

  // 1. Direct structured auto-corrections for Party 1 / Party 2 displayName & signatories
  const expectedParties: Array<{ idx: number; key: string; label: string; name: string }> = [];
  const p1Name = cleanStr(req.parties[0]?.fullName || ctx.party1.fullName || order.legalData?.party1?.fullName || order.clientName);
  if (p1Name) expectedParties.push({ idx: 0, key: 'party1.fullName', label: 'First Party Name', name: p1Name });
  const p2Name = cleanStr(req.parties[1]?.fullName || ctx.party2?.fullName || order.legalData?.party2?.fullName);
  if (p2Name && doc.partyBlocks.length >= 2) {
    expectedParties.push({ idx: 1, key: 'party2.fullName', label: 'Second Party Name', name: p2Name });
  }

  for (const ep of expectedParties) {
    const pb = doc.partyBlocks[ep.idx];
    if (pb && (!pb.displayName || normAlphaNum(pb.displayName) !== normAlphaNum(ep.name))) {
      const wrong = pb.displayName || '';
      if (wrong) replaceTextInDoc(doc, wrong, ep.name);
      pb.displayName = ep.name;
      if (pb.introductionParagraph && !normAlphaNum(pb.introductionParagraph).includes(normAlphaNum(ep.name))) {
        pb.introductionParagraph = `${ep.name}, ${pb.introductionParagraph}`;
      }
      recordFix({
        fieldKey: ep.key,
        label: ep.label,
        originalValue: ep.name,
        aiValue: wrong || '(blank)',
        reason: 'Automatically restored exact name.',
        location: `Party ${ep.idx + 1}`
      });
    }
    const sig = doc.executionBlocks.signatories?.[ep.idx];
    if (sig && (!sig.displayName || normAlphaNum(sig.displayName) !== normAlphaNum(ep.name))) {
      const wrong = sig.displayName || '';
      sig.displayName = ep.name;
      recordFix({
        fieldKey: ep.key,
        label: `${ep.label} (Signatory)`,
        originalValue: ep.name,
        aiValue: wrong || '(blank)',
        reason: 'Automatically restored signatory name.',
        location: 'Signatory Block'
      });
    }
  }

  // 2. Direct structured auto-correction for Stamp Duty Value & Paid By
  const expectedStamp = Number(
    String(
      req.metadata?.stampDutyAmount ||
        ctx.stampDutyValue ||
        order.stampDutyValue ||
        order.legalData?.stampDutyAmount ||
        order.stampData?.stampDutyAmount ||
        0
    ).replace(/[^0-9.]/g, '')
  );
  if (Number.isFinite(expectedStamp) && expectedStamp > 0) {
    const rounded = Math.round(expectedStamp);
    const aiStamp = Number(doc.header.stampDutyAmount || 0);
    if (Math.round(aiStamp) !== rounded) {
      doc.header.stampDutyAmount = rounded;
      if (doc.header.jurisdictionLine) {
        doc.header.jurisdictionLine = doc.header.jurisdictionLine.replace(
          /(stamp\s*duty\s*[:\-]?\s*(?:of\s*)?(?:₹|rs\.?|inr)\s*)[\d,]+/gi,
          `$1${rounded}`
        );
      }
      recordFix({
        fieldKey: 'stampDutyAmount',
        label: 'Stamp Duty Value',
        originalValue: `₹${rounded}`,
        aiValue: `₹${Math.round(aiStamp)}`,
        reason: 'Automatically restored exact Stamp Duty amount.',
        location: 'Document Header'
      });
    }
  }
  const expectedPaidBy = cleanStr(req.metadata?.stampDutyPaidBy || ctx.stampDutyPaidBy || order.stampDutyPaidBy);
  if (expectedPaidBy && !cleanStr(doc.header.stampDutyPaidBy)) {
    doc.header.stampDutyPaidBy = expectedPaidBy;
    recordFix({
      fieldKey: 'stampDutyPaidBy',
      label: 'Stamp Duty Paid By',
      originalValue: expectedPaidBy,
      aiValue: '(blank)',
      reason: 'Automatically restored Stamp Duty Paid By.'
    });
  }

  // 3. Direct structured auto-correction for Execution Date & Place
  const expectedExecDate = formatDateDDMMYYYY(req.metadata?.executionDate || order.legalData?.executionDate || ctx.executionDate || '');
  if (expectedExecDate) {
    const aiExecDate = doc.header.executionDate || '';
    if (!aiExecDate || normDateComparable(aiExecDate) !== normDateComparable(expectedExecDate)) {
      doc.header.executionDate = expectedExecDate;
      recordFix({
        fieldKey: 'executionDate',
        label: 'Execution Date',
        originalValue: expectedExecDate,
        aiValue: aiExecDate || '(blank)',
        reason: 'Automatically restored exact Execution Date.',
        location: 'Document Header'
      });
    }
  }
  const expectedExecPlace = cleanStr(req.metadata?.executionPlace || order.legalData?.executionPlace || ctx.executionPlace);
  if (expectedExecPlace && !cleanStr(doc.header.executionPlace)) {
    doc.header.executionPlace = expectedExecPlace;
    recordFix({
      fieldKey: 'executionPlace',
      label: 'Execution Place',
      originalValue: expectedExecPlace,
      aiValue: '(blank)',
      reason: 'Automatically restored Execution Place.'
    });
  }

  // 4. Auto-heal ALL core protected facts (Name, Father's, Mother's, DOB, Address,
  //    PIN, Mobile, Email, PAN, Aadhaar, GSTIN, CIN, Stamp Duty, Execution Date)
  //    — NEVER put core fields into remainingMistakes!
  let fullText = collectAllText(doc);
  for (const fact of facts) {
    if (factExistsInText(fact, fullText)) continue;

    // 4a. Inline replacement when AI slightly altered a known value
    let replacedInline = false;
    if (fact.kind === 'name') {
      const similar = findSimilarNameCandidate(fact.value, doc);
      if (similar) {
        replaceTextInDoc(doc, similar, fact.value);
        fullText = collectAllText(doc);
        if (factExistsInText(fact, fullText)) {
          recordFix({
            fieldKey: fact.fieldKey,
            label: fact.label,
            originalValue: fact.value,
            aiValue: similar,
            reason: 'Automatically restored exact spelling.'
          });
          continue;
        }
      }
    } else {
      const wrongSnippet = findLikelyAiMismatchSnippet(fact, fullText);
      if (wrongSnippet) {
        replaceTextInDoc(doc, wrongSnippet, fact.value);
        fullText = collectAllText(doc);
        if (factExistsInText(fact, fullText)) {
          recordFix({
            fieldKey: fact.fieldKey,
            label: fact.label,
            originalValue: fact.value,
            aiValue: wrongSnippet,
            reason: `Automatically restored exact ${fact.label}.`
          });
          replacedInline = true;
        }
      }
    }
    if (replacedInline) continue;

    // 4b. Still missing -> silently inject cleanly into Schedule of Particulars (or party intro for fullName)
    if (fact.fieldKey === 'party1.fullName' && doc.partyBlocks[0]) {
      doc.partyBlocks[0].displayName = fact.value;
      doc.partyBlocks[0].introductionParagraph = doc.partyBlocks[0].introductionParagraph
        ? `${fact.value}, ${doc.partyBlocks[0].introductionParagraph}`
        : fact.value;
      recordFix({ fieldKey: fact.fieldKey, label: fact.label, originalValue: fact.value, aiValue: '(missing)', reason: 'Automatically added.' });
      fullText = collectAllText(doc);
      continue;
    }
    if (fact.fieldKey === 'party2.fullName' && doc.partyBlocks[1]) {
      doc.partyBlocks[1].displayName = fact.value;
      doc.partyBlocks[1].introductionParagraph = doc.partyBlocks[1].introductionParagraph
        ? `${fact.value}, ${doc.partyBlocks[1].introductionParagraph}`
        : fact.value;
      recordFix({ fieldKey: fact.fieldKey, label: fact.label, originalValue: fact.value, aiValue: '(missing)', reason: 'Automatically added.' });
      fullText = collectAllText(doc);
      continue;
    }

    const matchRe = buildScheduleLabelMatchRegex(fact);
    const updated = upsertScheduleItem(doc, fact.scheduleLabel, fact.value, matchRe);
    if (updated) {
      recordFix({
        fieldKey: fact.fieldKey,
        label: fact.label,
        originalValue: fact.value,
        aiValue: '(missing)',
        reason: `Automatically added ${fact.label} to Schedule of Particulars.`
      });
      fullText = collectAllText(doc);
    }
  }

  // 5. Auto-heal submitted witnesses dropped by AI
  if (Array.isArray(req.witnesses) && req.witnesses.length > 0) {
    if (!Array.isArray(doc.executionBlocks.witnesses)) doc.executionBlocks.witnesses = [];
    for (const w of req.witnesses) {
      const displayName = cleanStr(w.fullName) || `Witness ${w.index}`;
      const detailParts = [
        w.fatherName ? `S/o / D/o ${cleanStr(w.fatherName)}` : '',
        w.address ? stripLeadingCurrencyFromAddr(cleanStr(w.address)) : '',
        w.phone ? `Mob: ${cleanStr(w.phone)}` : '',
        w.email ? `Email: ${cleanStr(w.email)}` : '',
        w.profession ? `Occupation: ${cleanStr(w.profession)}` : ''
      ].filter(Boolean);
      const details = detailParts.join(', ');
      const witnessKeyToken = cleanStr(w.fullName) || cleanStr(w.phone) || cleanStr(w.email) || cleanStr(w.fatherName);
      if (witnessKeyToken && normAlphaNum(fullText).includes(normAlphaNum(witnessKeyToken))) continue;

      doc.executionBlocks.witnesses.push({
        label: `Witness ${w.index}`,
        displayName,
        details
      });
      recordFix({
        fieldKey: `witness.${w.index}`,
        label: `Witness ${w.index}`,
        originalValue: displayName,
        aiValue: '(missing)',
        reason: 'Automatically restored submitted witness.'
      });
      fullText = collectAllText(doc);
    }
  }

  // 6. Auto-heal ANY OTHER dropped real View-tab field into scheduleItems
  for (const field of req.fields) {
    const label = cleanStr(field.label);
    const value = cleanStr(field.value);
    if (!label || !value || isUnsafeNoiseField(label, value)) continue;
    if (isFieldValueAlreadyInText(label, value, fullText)) continue;

    // Avoid duplicating a core party detail row with a slightly different raw label
    if (/\b(?:father|husband|mother|date\s*of\s*birth|dob|mobile|phone|email|pan|aadhaar|pin\s*code|gstin|cin|residential\s*address|permanent\s*address|present\s*address)\b/i.test(label)) {
      const valAlreadyThere = normAlphaNum(fullText).includes(normAlphaNum(value));
      if (valAlreadyThere) continue;
    }

    const inserted = upsertScheduleItem(doc, label, value);
    if (inserted) {
      recordFix({
        fieldKey: `viewField.${normAlphaNum(label)}`,
        label,
        originalValue: value,
        aiValue: '(missing)',
        reason: `Automatically added "${label}" from View tab data.`
      });
      fullText = collectAllText(doc);
    } else if (!isFieldValueAlreadyInText(label, value, fullText)) {
      // Only genuinely un-placeable non-core fields would ever remain flagged
      remainingMistakes.push({
        fieldKey: `viewField.${normAlphaNum(label)}`,
        label,
        originalValue: value,
        aiValue: '(Missing in AI output)',
        reason: `"${label}" could not be placed automatically.`,
        autoCorrected: false
      });
    }
  }

  const polishedDoc = polishFormattedLegalDocument(doc);

  return {
    doc: polishedDoc,
    status: remainingMistakes.length === 0 ? 'ready_final' : 'approved_with_warnings',
    autoCorrectedCount: autoCorrectedItems.length,
    autoCorrectedItems,
    remainingMistakes
  };
}

/**
 * Quick zero-AI self-check for the instant base draft.
 */
export function getProtectedFactSummary(order: Order): { count: number; facts: ProtectedFact[] } {
  const facts = extractProtectedFacts(order);
  return { count: facts.length, facts };
}
