/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Second Passing Verification Channel (Client-Side Mirror)
 * Re-verifies the FINAL displayed AI-formatted legal document against source order data
 * after placeholder restoration and fact reconciliation:
 * - First Party (Name, Father/Husband Name, DOB, Mobile, Email, Residential Address, Aadhaar, PAN)
 * - Second Party (Name, Father/Husband Name, DOB, Mobile, Email, Residential Address, Aadhaar, PAN)
 * - Stamp Duty Amount
 * - Witnesses (Name, Phone, Address)
 * - Zero leftover [[...]] placeholder tokens
 */

import { DataVerificationCheckItem, DataVerificationReport, Order } from '../types';
import { FormattedLegalA4Document, buildFormatDocumentRequestFromOrder } from './formatDocumentTypes';

function normDigits(str: unknown): string {
  return String(str ?? '').replace(/\D/g, '');
}

function normText(str: unknown): string {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatAadhaarStd(val: unknown): string {
  const raw = String(val ?? '').trim();
  const d = normDigits(raw);
  if (d.length === 12 && !/[x*•]/i.test(raw)) {
    return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8, 12)}`;
  }
  const m = raw.match(/(?:[x*•#]{2,}[\s\-_]*)+(\d{4})\b/i);
  if (m) return `XXXX XXXX ${m[1]}`;
  if (d.length === 4 && /^\d{4}$/.test(raw)) return `XXXX XXXX ${d}`;
  return raw;
}

function collectDocText(doc: FormattedLegalA4Document): string {
  const parts: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === 'string' && v.trim()) parts.push(v.trim());
    else if (typeof v === 'number' && Number.isFinite(v)) parts.push(String(v));
  };
  Object.values(doc.header || {}).forEach(push);
  for (const p of doc.partyBlocks || []) {
    push(p.roleLabel);
    push(p.displayName);
    push(p.introductionParagraph);
  }
  for (const c of doc.clauses || []) {
    push(c.title);
    push(c.body);
  }
  for (const s of doc.scheduleItems || []) {
    push(s.label);
    push(s.value);
  }
  const ex = doc.executionBlocks;
  if (ex) {
    push(ex.verificationClause);
    push(ex.closingStatement);
    for (const sig of ex.signatories || []) {
      push(sig.roleLabel);
      push(sig.displayName);
      push(sig.subLabel);
    }
    for (const w of ex.witnesses || []) {
      push(w.label);
      push(w.displayName);
      push(w.details);
    }
  }
  return parts.join('\n');
}

function valueIsPresent(key: string, expected: string, fullText: string, allDigits: string): boolean {
  const exp = expected.trim();
  if (!exp) return true;

  if (/phone|mobile/i.test(key)) {
    const d = normDigits(exp);
    const tail = d.length > 10 ? d.slice(-10) : d;
    return Boolean(tail && allDigits.includes(tail));
  }
  if (/aadhaar/i.test(key)) {
    const d = normDigits(exp);
    if (d.length === 12) return allDigits.includes(d);
    if (d.length >= 4) return allDigits.includes(d.slice(-4));
    return normText(fullText).includes(normText(exp));
  }
  if (/pan|gstin|cin/i.test(key)) {
    const ct = fullText.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const ce = exp.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return Boolean(ce && ct.includes(ce));
  }
  if (/email/i.test(key)) {
    return fullText.toLowerCase().includes(exp.toLowerCase());
  }
  if (/dob|age/i.test(key)) {
    const d = normDigits(exp);
    if (d.length >= 6 && allDigits.includes(d)) return true;
    return normText(fullText).includes(normText(exp));
  }
  if (/address/i.test(key)) {
    const nf = normText(fullText);
    const ne = normText(exp);
    if (!ne) return true;
    if (nf.includes(ne)) return true;
    const tokens = ne.split(' ').filter((t) => t.length >= 3);
    if (tokens.length === 0) return false;
    const hits = tokens.filter((t) => nf.includes(t)).length;
    return hits >= Math.ceil(tokens.length * 0.8);
  }
  return normText(fullText).includes(normText(exp));
}

function findScheduleMismatch(
  labelRe: RegExp,
  fieldKey: string,
  expectedVal: string,
  scheduleItems: Array<{ label: string; value: string }>
): string | null {
  const expNorm = normText(expectedVal);
  const expDigits = normDigits(expectedVal);
  for (const item of scheduleItems) {
    const lbl = String(item.label || '').trim();
    const val = String(item.value || '').trim();
    if (!lbl || !val || !labelRe.test(lbl)) continue;
    if (/phone|mobile/i.test(fieldKey)) {
      const vd = normDigits(val);
      if (vd && expDigits && !vd.includes(expDigits.slice(-10)) && !expDigits.includes(vd.slice(-10))) return val;
    } else if (/aadhaar/i.test(fieldKey)) {
      const vd = normDigits(val);
      if (vd.length >= 4 && expDigits.length >= 4 && !vd.includes(expDigits.slice(-4))) return val;
    } else if (/pan|gstin|cin/i.test(fieldKey)) {
      const vc = val.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const ec = expectedVal.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (vc && ec && vc !== ec) return val;
    } else if (/email/i.test(fieldKey)) {
      if (val.toLowerCase() !== expectedVal.toLowerCase()) return val;
    } else if (normText(val) && expNorm && !normText(val).includes(expNorm) && !expNorm.includes(normText(val))) {
      return val;
    }
  }
  return null;
}

export function runSecondPassDataVerification(
  order: Order,
  doc: FormattedLegalA4Document,
  maskedTokenCount = 0,
  serverLeftoverTokens: string[] = []
): DataVerificationReport {
  const req = buildFormatDocumentRequestFromOrder(order);
  const fullText = collectDocText(doc);
  const allDigits = normDigits(fullText);
  const scheduleItems = doc.scheduleItems || [];
  const checks: DataVerificationCheckItem[] = [];

  const checkField = (
    key: string,
    group: DataVerificationCheckItem['group'],
    label: string,
    expectedRaw: unknown,
    labelRe?: RegExp
  ) => {
    const clean = String(expectedRaw ?? '').trim();
    if (!clean) return;
    const displayExp = /aadhaar/i.test(key) ? formatAadhaarStd(clean) : clean;

    if (key === 'stampDutyAmount') {
      const origAmt = Number(clean);
      const headerAmt = Number(doc.header?.stampDutyAmount || 0);
      if (origAmt > 0 && headerAmt !== origAmt) {
        checks.push({
          key,
          group,
          label,
          expected: `₹${origAmt}/-`,
          found: headerAmt > 0 ? `₹${headerAmt}/-` : 'Missing',
          status: 'mismatch',
          note: 'Stamp duty value differed from order data.'
        });
      } else {
        checks.push({
          key,
          group,
          label,
          expected: `₹${origAmt}/-`,
          found: `₹${headerAmt}/-`,
          status: 'matched'
        });
      }
      return;
    }

    const mismatch = labelRe ? findScheduleMismatch(labelRe, key, displayExp, scheduleItems) : null;
    if (mismatch) {
      checks.push({
        key,
        group,
        label,
        expected: displayExp,
        found: mismatch,
        status: 'mismatch',
        note: 'Formatted value does not match order data.'
      });
      return;
    }

    const ok = valueIsPresent(key, displayExp, fullText, allDigits);
    checks.push({
      key,
      group,
      label,
      expected: displayExp,
      found: ok ? displayExp : undefined,
      status: ok ? 'matched' : 'missing',
      ...(ok ? {} : { note: 'Expected value was not found in formatted document.' })
    });
  };

  // Parties (First Party & Second Party)
  (req.parties || []).forEach((p, idx) => {
    const group: DataVerificationCheckItem['group'] = idx === 0 ? 'party1' : idx === 1 ? 'party2' : 'other';
    const pLabel = idx === 0 ? 'First Party' : idx === 1 ? 'Second Party' : `Party ${idx + 1}`;
    const guard =
      idx === 0
        ? '(?:first\\s*party|deponent|landlord|lessor|licensor|seller)?'
        : '(?:second\\s*party|tenant|lessee|licensee|buyer)';

    checkField(`${group}.fullName`, group, `${pLabel} Name`, p.fullName, new RegExp(`^${guard}\\s*(?:full\\s*)?name$`, 'i'));
    checkField(`${group}.relativeName`, group, `${pLabel} Father/Husband Name`, p.relativeName, new RegExp(`${guard}.*(?:father|husband)`, 'i'));
    checkField(`${group}.motherName`, group, `${pLabel} Mother Name`, p.motherName, new RegExp(`${guard}.*mother`, 'i'));
    checkField(`${group}.ageOrDob`, group, `${pLabel} Date of Birth / Age`, p.ageOrDob, new RegExp(`${guard}.*(?:dob|date\\s*of\\s*birth)`, 'i'));
    checkField(`${group}.phone`, group, `${pLabel} Mobile Number`, p.phone, new RegExp(`${guard}.*(?:mobile|phone)`, 'i'));
    checkField(`${group}.email`, group, `${pLabel} Email Address`, p.email, new RegExp(`${guard}.*e[\\s-]*mail`, 'i'));
    checkField(`${group}.address`, group, `${pLabel} Residential Address`, p.address, new RegExp(`${guard}.*address`, 'i'));
    checkField(`${group}.aadhaar`, group, `${pLabel} Aadhaar Card Number`, p.aadhaar, new RegExp(`${guard}.*a+d+h+a+r`, 'i'));
    checkField(`${group}.pan`, group, `${pLabel} PAN Card Number`, p.pan, new RegExp(`${guard}.*pan`, 'i'));
    checkField(`${group}.gstin`, group, `${pLabel} GSTIN`, p.gstin, new RegExp(`${guard}.*gstin`, 'i'));
    checkField(`${group}.cin`, group, `${pLabel} CIN`, p.cin, new RegExp(`${guard}.*cin`, 'i'));
  });

  // Stamp Duty
  if (Number(req.metadata?.stampDutyAmount || 0) > 0) {
    checkField('stampDutyAmount', 'stamp', 'Stamp Duty Amount', req.metadata.stampDutyAmount);
  }

  // Witnesses
  (req.witnesses || []).forEach((w, idx) => {
    const wNum = w.index || idx + 1;
    checkField(`witness_${wNum}.fullName`, 'witness', `Witness ${wNum} Name`, w.fullName);
    checkField(`witness_${wNum}.fatherName`, 'witness', `Witness ${wNum} Father Name`, w.fatherName);
    checkField(`witness_${wNum}.phone`, 'witness', `Witness ${wNum} Mobile`, w.phone);
    checkField(`witness_${wNum}.address`, 'witness', `Witness ${wNum} Address`, w.address);
  });

  // Leftover [[...]] brackets check
  const foundInlineBrackets = Array.from(
    new Set([
      ...serverLeftoverTokens,
      ...(fullText.match(/\[\[[^\]]+\]\]/g) || [])
    ])
  );

  if (foundInlineBrackets.length > 0) {
    checks.push({
      key: 'placeholders.leftover',
      group: 'placeholder',
      label: 'Placeholder Brackets Removed',
      expected: 'No remaining [[...]] tokens',
      found: foundInlineBrackets.join(', '),
      status: 'mismatch',
      note: 'One or more [[...]] placeholder tokens remained.'
    });
  } else {
    checks.push({
      key: 'placeholders.leftover',
      group: 'placeholder',
      label: 'Placeholder Brackets Removed',
      expected: 'All [[...]] tokens replaced cleanly',
      found: 'Clean (0 remaining)',
      status: 'matched'
    });
  }

  const matchedCount = checks.filter((c) => c.status === 'matched').length;
  const missingCount = checks.filter((c) => c.status === 'missing').length;
  const mismatchCount = checks.filter((c) => c.status === 'mismatch').length;

  let status: DataVerificationReport['status'] = 'passed';
  if (mismatchCount > 0 || foundInlineBrackets.length > 0) status = 'failed';
  else if (missingCount > 0) status = 'warning';

  return {
    status,
    verifiedAt: new Date().toISOString(),
    maskedTokenCount,
    checkedCount: checks.length,
    matchedCount,
    missingCount,
    mismatchCount,
    leftoverTokens: foundInlineBrackets,
    checks
  };
}
