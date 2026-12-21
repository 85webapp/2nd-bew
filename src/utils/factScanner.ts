/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Deterministic Protected-Fact Scanner & Auto-Restorer (ZERO AI)
 * Compares authoritative Website 1 / Edit+Save order facts against any
 * rendered or AI-proofread legal document.
 *
 * - Never alters names, father/husband names, DOB, mobile, email, PAN,
 *   Aadhaar, GSTIN, CIN, addresses, PIN codes, dates, or stamp values.
 * - If AI subtly alters a protected value (e.g., typo in a party name or ID),
 *   auto-restores the exact Website 1 value first so the user gets clean
 *   "Approved by AI" without false alarms.
 * - Only genuinely missing or ambiguously altered facts are surfaced in
 *   Profile -> AI Confirmation Mistakes (Website 1 Green vs AI Yellow).
 */

import { AiFactMismatch, Order } from '../types';
import { extractNestedOrderContext } from './formFieldExtractor';
import { formatDateDDMMYYYY, isMissingPlaceholderValue } from './legalDocumentHelpers';
import type { FormattedLegalA4Document } from './formatDocumentTypes';

export interface ProtectedFact {
  fieldKey: string;
  label: string;
  value: string;
  kind: 'name' | 'id' | 'phone' | 'email' | 'date' | 'amount' | 'text';
  strictDigits?: boolean;
}

export interface FactScanResult {
  doc: FormattedLegalA4Document;
  status: 'ready_final' | 'approved_with_warnings';
  autoCorrectedCount: number;
  autoCorrectedItems: AiFactMismatch[];
  remainingMistakes: AiFactMismatch[];
}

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
  return /^(client|customer|not provided|n\/a|none|null|undefined|tbd|-+)$/i.test(s);
}

function cleanStr(val: any): string {
  const s = String(val ?? '').trim();
  return isPlaceholder(s) ? '' : s;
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

/**
 * Extracts authoritative protected facts from the order (Website 1 / latest Edit+Save).
 */
export function extractProtectedFacts(order: Order): ProtectedFact[] {
  const ctx = extractNestedOrderContext(order);
  const facts: ProtectedFact[] = [];
  const seenKeys = new Set<string>();

  const push = (fact: ProtectedFact) => {
    const val = cleanStr(fact.value);
    if (!val || seenKeys.has(fact.fieldKey)) return;
    // Skip very short ambiguous tokens for free-text matching
    if (fact.kind === 'name' && normAlphaNum(val).length < 2) return;
    if (fact.kind === 'phone' && normDigits(val).length < 7) return;
    seenKeys.add(fact.fieldKey);
    facts.push({ ...fact, value: val });
  };

  // Party 1
  const p1Name = cleanStr(ctx.party1.fullName || order.legalData?.party1?.fullName || order.clientName);
  push({ fieldKey: 'party1.fullName', label: 'First Party Name', value: p1Name, kind: 'name' });
  push({
    fieldKey: 'party1.relativeName',
    label: "First Party Father's / Husband's Name",
    value: cleanStr(ctx.party1.relativeName || order.legalData?.party1?.relativeName),
    kind: 'name'
  });
  push({
    fieldKey: 'party1.dob',
    label: 'First Party Date of Birth',
    value: cleanStr((ctx.party1 as any).dob || (order.legalData?.party1 as any)?.dob),
    kind: 'date'
  });
  push({
    fieldKey: 'party1.phone',
    label: 'First Party Mobile Number',
    value: cleanStr(ctx.party1.phone || ctx.clientPhone || order.legalData?.party1?.phone || order.clientPhone),
    kind: 'phone',
    strictDigits: true
  });
  push({
    fieldKey: 'party1.email',
    label: 'First Party Email Address',
    value: cleanStr(ctx.party1.email || ctx.clientEmail || order.legalData?.party1?.email || order.clientEmail),
    kind: 'email'
  });
  push({
    fieldKey: 'party1.pan',
    label: 'First Party PAN Number',
    value: cleanStr(ctx.party1.pan || order.legalData?.party1?.pan),
    kind: 'id'
  });
  push({
    fieldKey: 'party1.aadhaar',
    label: 'First Party Aadhaar Number',
    value: cleanStr((ctx.party1 as any).aadhaar || (ctx.party1 as any).aadhaarLast4 || order.legalData?.party1?.aadhaarLast4),
    kind: 'id',
    strictDigits: true
  });
  push({
    fieldKey: 'party1.pincode',
    label: 'First Party PIN Code',
    value: cleanStr(ctx.party1.pincode || order.legalData?.party1?.pincode),
    kind: 'id',
    strictDigits: true
  });

  // Party 2 (if present)
  if (ctx.party2?.fullName || order.legalData?.party2?.fullName) {
    push({
      fieldKey: 'party2.fullName',
      label: 'Second Party Name',
      value: cleanStr(ctx.party2?.fullName || order.legalData?.party2?.fullName),
      kind: 'name'
    });
    push({
      fieldKey: 'party2.relativeName',
      label: "Second Party Father's / Husband's Name",
      value: cleanStr(ctx.party2?.relativeName || order.legalData?.party2?.relativeName),
      kind: 'name'
    });
    push({
      fieldKey: 'party2.dob',
      label: 'Second Party Date of Birth',
      value: cleanStr((ctx.party2 as any)?.dob || (order.legalData?.party2 as any)?.dob),
      kind: 'date'
    });
    push({
      fieldKey: 'party2.phone',
      label: 'Second Party Mobile Number',
      value: cleanStr(ctx.party2?.phone || order.legalData?.party2?.phone),
      kind: 'phone',
      strictDigits: true
    });
    push({
      fieldKey: 'party2.email',
      label: 'Second Party Email Address',
      value: cleanStr(ctx.party2?.email || order.legalData?.party2?.email),
      kind: 'email'
    });
    push({
      fieldKey: 'party2.pan',
      label: 'Second Party PAN Number',
      value: cleanStr(ctx.party2?.pan || order.legalData?.party2?.pan),
      kind: 'id'
    });
    push({
      fieldKey: 'party2.aadhaar',
      label: 'Second Party Aadhaar Number',
      value: cleanStr((ctx.party2 as any)?.aadhaar || (ctx.party2 as any)?.aadhaarLast4 || order.legalData?.party2?.aadhaarLast4),
      kind: 'id',
      strictDigits: true
    });
    push({
      fieldKey: 'party2.pincode',
      label: 'Second Party PIN Code',
      value: cleanStr(ctx.party2?.pincode || order.legalData?.party2?.pincode),
      kind: 'id',
      strictDigits: true
    });
  }

  // Stamp Duty Value (only when > 0 in authoritative input)
  const rawStamp = Number(
    String(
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
      value: String(Math.round(rawStamp)),
      kind: 'amount',
      strictDigits: true
    });
  }

  // Execution Date
  const execDate = cleanStr(order.legalData?.executionDate || ctx.executionDate);
  if (execDate) {
    push({
      fieldKey: 'executionDate',
      label: 'Execution Date',
      value: formatDateDDMMYYYY(execDate) || execDate,
      kind: 'date'
    });
  }

  return facts;
}

function collectAllText(doc: FormattedLegalA4Document): string {
  const parts: string[] = [
    doc.header?.documentTitle || '',
    doc.header?.statutoryArticle || '',
    doc.header?.jurisdictionLine || '',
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
    const next = s.replace(re, () => {
      count += 1;
      return replaceStr;
    });
    return next;
  };
  doc.header.preambleText = sub(doc.header.preambleText);
  doc.header.recitalText = sub(doc.header.recitalText);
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
    // Allow commas like 10,000 or 10000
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
      // Support masked Aadhaar last 4 digits
      const tail = target.length >= 4 ? target.slice(-4) : target;
      return normDigits(allText).includes(target) || (fact.fieldKey.endsWith('aadhaar') && normDigits(allText).includes(tail));
    }
    return normAlphaNum(allText).includes(normAlphaNum(fact.value));
  }
  // Name matching: case-insensitive, flexible whitespace
  const looseTarget = normTextLoose(fact.value);
  const looseText = normTextLoose(allText);
  if (looseText.includes(looseTarget)) return true;
  // Also allow initials/punctuation spacing differences that preserve exact spelling tokens
  return normAlphaNum(allText).includes(normAlphaNum(fact.value));
}

/**
 * Attempts to locate a slightly misspelled party name in text (edit distance <= 2).
 */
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
    // Check token-count match for close spelling change
    const candTokens = cand.split(/\s+/).length;
    if (candTokens === targetTokens && dist <= Math.max(2, Math.floor(tNorm.length * 0.25))) {
      return cand;
    }
  }
  return null;
}

/**
 * Main scanner + auto-restorer executed AFTER AI returns a proofread document.
 * - Restores exact Website 1 values wherever safe (e.g., Party displayName, Signatory name, Stamp Duty Amount, Execution Date).
 * - Flags ONLY genuinely missing / un-restorable mismatches for AI Confirmation Mistakes.
 */
export function scanAndReconcileFormattedDoc(
  order: Order,
  incomingDoc: FormattedLegalA4Document
): FactScanResult {
  const doc: FormattedLegalA4Document = JSON.parse(JSON.stringify(incomingDoc));
  const facts = extractProtectedFacts(order);
  const autoCorrectedItems: AiFactMismatch[] = [];
  const remainingMistakes: AiFactMismatch[] = [];

  // 1. Direct structured auto-corrections for Party 1 / Party 2 displayName & signatories
  const ctx = extractNestedOrderContext(order);
  const expectedParties: Array<{ idx: number; key: string; label: string; name: string }> = [];
  const p1Name = cleanStr(ctx.party1.fullName || order.legalData?.party1?.fullName || order.clientName);
  if (p1Name) expectedParties.push({ idx: 0, key: 'party1.fullName', label: 'First Party Name', name: p1Name });
  const p2Name = cleanStr(ctx.party2?.fullName || order.legalData?.party2?.fullName);
  if (p2Name && (doc.partyBlocks || []).length >= 2) {
    expectedParties.push({ idx: 1, key: 'party2.fullName', label: 'Second Party Name', name: p2Name });
  }

  for (const ep of expectedParties) {
    const pb = doc.partyBlocks?.[ep.idx];
    if (pb && pb.displayName && normAlphaNum(pb.displayName) !== normAlphaNum(ep.name)) {
      const wrong = pb.displayName;
      replaceTextInDoc(doc, wrong, ep.name);
      pb.displayName = ep.name;
      autoCorrectedItems.push({
        fieldKey: ep.key,
        label: ep.label,
        originalValue: ep.name,
        aiValue: wrong,
        reason: 'Auto-restored exact spelling from Website 1.',
        autoCorrected: true,
        location: `Party ${ep.idx + 1} / Signatory`
      });
    }
    const sig = doc.executionBlocks?.signatories?.[ep.idx];
    if (sig && sig.displayName && normAlphaNum(sig.displayName) !== normAlphaNum(ep.name)) {
      const wrong = sig.displayName;
      sig.displayName = ep.name;
      if (!autoCorrectedItems.some((it) => it.fieldKey === ep.key && it.aiValue === wrong)) {
        autoCorrectedItems.push({
          fieldKey: ep.key,
          label: `${ep.label} (Signatory)`,
          originalValue: ep.name,
          aiValue: wrong,
          reason: 'Auto-restored signatory name from Website 1.',
          autoCorrected: true,
          location: 'Signatory Block'
        });
      }
    }
  }

  // 2. Direct structured auto-correction for Stamp Duty Value
  const expectedStamp = Number(
    String(
      ctx.stampDutyValue ||
        order.stampDutyValue ||
        order.legalData?.stampDutyAmount ||
        order.stampData?.stampDutyAmount ||
        0
    ).replace(/[^0-9.]/g, '')
  );
  if (Number.isFinite(expectedStamp) && expectedStamp > 0) {
    const aiStamp = Number(doc.header?.stampDutyAmount || 0);
    if (Math.round(aiStamp) !== Math.round(expectedStamp)) {
      doc.header.stampDutyAmount = Math.round(expectedStamp);
      autoCorrectedItems.push({
        fieldKey: 'stampDutyAmount',
        label: 'Stamp Duty Value',
        originalValue: `₹${Math.round(expectedStamp)}`,
        aiValue: `₹${Math.round(aiStamp)}`,
        reason: 'Auto-restored exact Stamp Duty amount from Website 1.',
        autoCorrected: true,
        location: 'Document Header'
      });
    }
  }

  // 3. Direct structured auto-correction for Execution Date
  const expectedExecDate = formatDateDDMMYYYY(order.legalData?.executionDate || ctx.executionDate || '');
  if (expectedExecDate) {
    const aiExecDate = doc.header?.executionDate || '';
    if (aiExecDate && normDateComparable(aiExecDate) !== normDateComparable(expectedExecDate)) {
      doc.header.executionDate = expectedExecDate;
      autoCorrectedItems.push({
        fieldKey: 'executionDate',
        label: 'Execution Date',
        originalValue: expectedExecDate,
        aiValue: aiExecDate,
        reason: 'Auto-restored exact Execution Date from Website 1.',
        autoCorrected: true,
        location: 'Document Header'
      });
    }
  }

  // 4. Full-text scan of all protected facts against reconciled document
  let fullText = collectAllText(doc);
  for (const fact of facts) {
    if (factExistsInText(fact, fullText)) continue;

    // Try safe fuzzy name auto-restore if AI made a minor spelling slip inside prose
    if (fact.kind === 'name') {
      const similar = findSimilarNameCandidate(fact.value, doc);
      if (similar) {
        replaceTextInDoc(doc, similar, fact.value);
        fullText = collectAllText(doc);
        if (factExistsInText(fact, fullText)) {
          autoCorrectedItems.push({
            fieldKey: fact.fieldKey,
            label: fact.label,
            originalValue: fact.value,
            aiValue: similar,
            reason: 'Auto-restored exact spelling from Website 1.',
            autoCorrected: true
          });
          continue;
        }
      }
    }

    // Couldn't auto-restore cleanly -> surface in Profile -> AI Confirmation Mistakes
    const detectedSnippet = findLikelyAiMismatchSnippet(fact, fullText);
    remainingMistakes.push({
      fieldKey: fact.fieldKey,
      label: fact.label,
      originalValue: fact.value,
      aiValue: detectedSnippet || '(Missing or altered in AI output)',
      reason:
        detectedSnippet
          ? `AI changed "${fact.label}" compared to Website 1.`
          : `"${fact.label}" from Website 1 could not be verified in the AI output.`,
      autoCorrected: false
    });
  }

  return {
    doc,
    status: remainingMistakes.length === 0 ? 'ready_final' : 'approved_with_warnings',
    autoCorrectedCount: autoCorrectedItems.length,
    autoCorrectedItems,
    remainingMistakes
  };
}

function findLikelyAiMismatchSnippet(fact: ProtectedFact, fullText: string): string {
  if (fact.kind === 'email') {
    const emails = fullText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
    const targetDomain = fact.value.split('@')[1]?.toLowerCase() || '';
    const close = emails.find((e) => e.toLowerCase().endsWith(targetDomain));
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
  return '';
}

/**
 * Quick zero-AI self-check for the instant base draft.
 */
export function getProtectedFactSummary(order: Order): { count: number; facts: ProtectedFact[] } {
  const facts = extractProtectedFacts(order);
  return { count: facts.length, facts };
}
