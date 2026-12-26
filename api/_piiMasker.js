/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Double-Bracket PII Masker, Automatic Value Restorer, & Second Verification Pass Channel
 *
 * Flow:
 *  1. Before sending any legal document to AI (Groq or Gemini), sensitive values
 *     (party names, father/husband names, DOB, mobile, email, residential address,
 *      Aadhaar, PAN, GSTIN/CIN, stamp duty, witness details) are replaced with
 *     double-bracket placeholders such as [[FIRST_PARTY_NAME]], [[FIRST_PARTY_AADHAAR]],
 *     [[FIRST_PARTY_ADDRESS]], [[STAMP_DUTY_AMOUNT]], [[WITNESS_1_NAME]], etc.
 *  2. After the AI returns the proofread/formatted JSON, every [[...]] placeholder
 *     is automatically replaced with the exact original value in standard legal format
 *     (double brackets removed cleanly).
 *  3. A second independent verification pass audits the restored document against
 *     the original order data (checking First Party, Second Party, Stamp Duty, Witnesses,
 *     and zero leftover [[...]] tokens) to confirm exact data integrity.
 */

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normDigits(str) {
  return String(str || '').replace(/\D/g, '');
}

function normText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatStandardAadhaarValue(val) {
  const raw = String(val || '').trim();
  const digits = normDigits(raw);
  if (digits.length === 12 && !/[x*•]/i.test(raw)) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  }
  const maskedTail = raw.match(/(?:[x*•#]{2,}[\s\-_]*)+(\d{4})\b/i);
  if (maskedTail) {
    return `XXXX XXXX ${maskedTail[1]}`;
  }
  if (digits.length === 4 && /^\d{4}$/.test(raw)) {
    return `XXXX XXXX ${digits}`;
  }
  return raw;
}

function formatStandardValueForKey(key, rawValue) {
  const val = String(rawValue ?? '').trim();
  if (!val) return '';
  if (/aadhaar/i.test(key)) return formatStandardAadhaarValue(val);
  if (/pan|gstin|cin/i.test(key)) return val.toUpperCase().replace(/\s+/g, '');
  if (/email/i.test(key)) return val.toLowerCase().trim();
  if (/phone|mobile/i.test(key)) return val.trim();
  return val;
}

const PARTY_FIELD_TOKEN_SUFFIX = [
  ['fullName', 'NAME'],
  ['relativeName', 'FATHER_HUSBAND_NAME'],
  ['motherName', 'MOTHER_NAME'],
  ['ageOrDob', 'DOB'],
  ['phone', 'PHONE'],
  ['email', 'EMAIL'],
  ['address', 'ADDRESS'],
  ['pincode', 'PINCODE'],
  ['aadhaar', 'AADHAAR'],
  ['pan', 'PAN'],
  ['gstin', 'GSTIN'],
  ['cin', 'CIN'],
  ['authorizedSignatory', 'SIGNATORY'],
  ['poaHolderName', 'POA_HOLDER']
];

const WITNESS_FIELD_TOKEN_SUFFIX = [
  ['fullName', 'NAME'],
  ['fatherName', 'FATHER_NAME'],
  ['phone', 'PHONE'],
  ['email', 'EMAIL'],
  ['address', 'ADDRESS']
];

const FIELD_LABEL_PII_RULES = [
  { re: /^(?:first\s*party|deponent|landlord|lessor|licensor|seller|vendor|applicant|employer)?\s*(?:full\s*)?name$/i, token: 'FIRST_PARTY_NAME', group: 'party1' },
  { re: /^(?:second\s*party|tenant|lessee|licensee|buyer|purchaser|employee)\s*(?:full\s*)?name$/i, token: 'SECOND_PARTY_NAME', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*(?:father'?s?|husband'?s?|father\s*\/\s*husband(?:'?s)?|s\/o|w\/o|d\/o)\s*name/i, token: 'FIRST_PARTY_FATHER_HUSBAND_NAME', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*(?:father'?s?|husband'?s?|father\s*\/\s*husband(?:'?s)?)\s*name/i, token: 'SECOND_PARTY_FATHER_HUSBAND_NAME', group: 'party2' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*(?:mother'?s?)\s*name/i, token: 'SECOND_PARTY_MOTHER_NAME', group: 'party2' },
  { re: /(?:mother'?s?)\s*name/i, token: 'FIRST_PARTY_MOTHER_NAME', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*(?:date\s*of\s*birth|dob|age)/i, token: 'SECOND_PARTY_DOB', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*(?:date\s*of\s*birth|dob)\b/i, token: 'FIRST_PARTY_DOB', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*(?:mobile|phone|contact(?:\s*no\.?|\s*number)?)/i, token: 'SECOND_PARTY_PHONE', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*(?:mobile|phone|contact(?:\s*no\.?|\s*number)?)\b/i, token: 'FIRST_PARTY_PHONE', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*e[\s-]*mail/i, token: 'SECOND_PARTY_EMAIL', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*e[\s-]*mail/i, token: 'FIRST_PARTY_EMAIL', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*(?:residential|permanent|present|current)?\s*address/i, token: 'SECOND_PARTY_ADDRESS', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*(?:residential|permanent|present|current)\s*address/i, token: 'FIRST_PARTY_ADDRESS', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*(?:a+d+h+a+r)/i, token: 'SECOND_PARTY_AADHAAR', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*(?:a+d+h+a+r)/i, token: 'FIRST_PARTY_AADHAAR', group: 'party1' },
  { re: /(?:second\s*party|tenant|lessee|licensee|buyer|employee)\s*pan(?:\s*card)?(?:\s*no\.?|\s*number)?/i, token: 'SECOND_PARTY_PAN', group: 'party2' },
  { re: /(?:first\s*party|deponent|landlord|lessor|licensor|seller|applicant)?\s*pan(?:\s*card)?(?:\s*no\.?|\s*number)?\b/i, token: 'FIRST_PARTY_PAN', group: 'party1' },
  { re: /^stamp\s*duty(?:\s*(?:amount|value|paid))?$/i, token: 'STAMP_DUTY_AMOUNT', group: 'stamp' }
];

const EXTRA_REGEX_PATTERNS = [
  { prefix: 'DETECTED_AADHAAR', re: /\b\d{4}[\s-]\d{4}[\s-]\d{4}\b|\b\d{12}\b/g, kind: 'aadhaar' },
  { prefix: 'DETECTED_MASKED_AADHAAR', re: /\b[X*•x]{4}[\s-]?[X*•x]{4}[\s-]?\d{4}\b/gi, kind: 'aadhaar' },
  { prefix: 'DETECTED_PAN', re: /\b[A-Z]{5}\d{4}[A-Z]\b/gi, kind: 'pan' },
  { prefix: 'DETECTED_EMAIL', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, kind: 'email' },
  { prefix: 'DETECTED_PHONE', re: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, kind: 'phone' }
];

function getPartyPrefix(index) {
  if (index === 0) return 'FIRST_PARTY';
  if (index === 1) return 'SECOND_PARTY';
  return `PARTY_${index + 1}`;
}

/**
 * Builds masking map & returns a masked clone of `sanitized` safe to send to external AI models.
 */
export function maskSensitiveDataForAi(sanitized) {
  const tokenToValue = new Map(); // "[[FIRST_PARTY_NAME]]" -> exact standardized value
  const tokenToMeta = new Map();  // token -> { key, group, label, rawValue, standardValue }
  const valueToToken = new Map(); // normalized raw value -> token (dedupe identical values only if same key or prose scan)
  let detectedCounter = 0;

  const registerToken = (baseName, rawVal, meta) => {
    const cleanRaw = String(rawVal ?? '').trim();
    if (!cleanRaw) return null;
    if (/^\[\[[^\]]+\]\]$/.test(cleanRaw)) return cleanRaw;

    let token = `[[${baseName}]]`;
    if (tokenToValue.has(token) && tokenToValue.get(token) !== formatStandardValueForKey(meta.key, cleanRaw)) {
      let suffix = 2;
      while (tokenToValue.has(`[[${baseName}_${suffix}]]`)) suffix += 1;
      token = `[[${baseName}_${suffix}]]`;
    }

    const standardValue = formatStandardValueForKey(meta.key, cleanRaw);
    tokenToValue.set(token, standardValue);
    tokenToMeta.set(token, {
      ...meta,
      rawValue: cleanRaw,
      standardValue
    });

    const low = cleanRaw.toLowerCase();
    if (cleanRaw.length >= 3 && !valueToToken.has(low)) {
      valueToToken.set(low, token);
    }
    return token;
  };

  // Clone input so original sanitized object stays untouched
  const masked = JSON.parse(JSON.stringify(sanitized || {}));

  // 1. Mask parties
  if (Array.isArray(masked.parties)) {
    masked.parties = masked.parties.map((party, idx) => {
      if (!party || typeof party !== 'object') return party;
      const prefix = getPartyPrefix(idx);
      const group = idx === 0 ? 'party1' : idx === 1 ? 'party2' : 'other';
      const out = { ...party };
      for (const [fieldKey, tokenSuffix] of PARTY_FIELD_TOKEN_SUFFIX) {
        if (out[fieldKey] !== undefined && String(out[fieldKey]).trim()) {
          const tok = registerToken(`${prefix}_${tokenSuffix}`, out[fieldKey], {
            key: fieldKey,
            group,
            label: `${prefix.replace(/_/g, ' ')} ${tokenSuffix.replace(/_/g, ' ')}`
          });
          if (tok) out[fieldKey] = tok;
        }
      }
      return out;
    });
  }

  // 2. Mask witnesses
  if (Array.isArray(masked.witnesses)) {
    masked.witnesses = masked.witnesses.map((witness, idx) => {
      if (!witness || typeof witness !== 'object') return witness;
      const wNum = Number(witness.index) || idx + 1;
      const prefix = `WITNESS_${wNum}`;
      const out = { ...witness };
      for (const [fieldKey, tokenSuffix] of WITNESS_FIELD_TOKEN_SUFFIX) {
        if (out[fieldKey] !== undefined && String(out[fieldKey]).trim()) {
          const tok = registerToken(`${prefix}_${tokenSuffix}`, out[fieldKey], {
            key: fieldKey,
            group: 'witness',
            label: `Witness ${wNum} ${tokenSuffix.replace(/_/g, ' ')}`
          });
          if (tok) out[fieldKey] = tok;
        }
      }
      return out;
    });
  }

  // 3. Mask metadata (stamp duty, stamp UIN, NOC recipient)
  if (masked.metadata && typeof masked.metadata === 'object') {
    const m = masked.metadata;
    if (Number(m.stampDutyAmount) > 0) {
      const tok = registerToken('STAMP_DUTY_AMOUNT', String(Number(m.stampDutyAmount)), {
        key: 'stampDutyAmount',
        group: 'stamp',
        label: 'Stamp Duty Amount'
      });
      if (tok) m.stampDutyAmount = tok;
    }
    if (m.stampUin && String(m.stampUin).trim()) {
      const tok = registerToken('STAMP_UIN', m.stampUin, {
        key: 'stampUin',
        group: 'stamp',
        label: 'Stamp UIN'
      });
      if (tok) m.stampUin = tok;
    }
    if (m.nocRecipientName && String(m.nocRecipientName).trim()) {
      const tok = registerToken('NOC_RECIPIENT_NAME', m.nocRecipientName, {
        key: 'nocRecipientName',
        group: 'other',
        label: 'NOC Recipient Name'
      });
      if (tok) m.nocRecipientName = tok;
    }
  }

  // Helper to replace exact known PII occurrences inside arbitrary strings (longest first)
  const buildReplacerList = () => {
    const entries = [];
    for (const [token, meta] of tokenToMeta.entries()) {
      const val = meta.rawValue;
      // Avoid replacing very short numeric strings like "10" or "50" globally inside prose
      if (meta.key === 'stampDutyAmount') continue;
      if (!val || val.length < 4) continue;
      entries.push({ val, token });
    }
    // Also add unspaced 12-digit / 10-digit variants for Aadhaar & phones
    for (const [token, meta] of tokenToMeta.entries()) {
      if (meta.key === 'aadhaar' || meta.key === 'phone') {
        const digits = normDigits(meta.rawValue);
        if (digits.length >= 10 && digits !== meta.rawValue) {
          entries.push({ val: digits, token });
        }
      }
    }
    entries.sort((a, b) => b.val.length - a.val.length);
    return entries;
  };

  const scrubText = (text) => {
    if (typeof text !== 'string' || !text) return text;
    let out = text;
    const replacers = buildReplacerList();
    for (const { val, token } of replacers) {
      if (!out.toLowerCase().includes(val.toLowerCase())) continue;
      // Use boundary-safe replacement for short alphanumeric strings
      const needsBoundary = val.length <= 12 && /^[a-zA-Z0-9]+$/.test(val);
      const re = needsBoundary
        ? new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(val)}(?![A-Za-z0-9])`, 'gi')
        : new RegExp(escapeRegExp(val), 'gi');
      out = out.replace(re, token);
    }

    // Tokenize any remaining unmapped Aadhaar / PAN / Email / Phone patterns
    for (const pat of EXTRA_REGEX_PATTERNS) {
      out = out.replace(pat.re, (match) => {
        if (!match) return match;
        const low = match.toLowerCase();
        if (valueToToken.has(low)) return valueToToken.get(low);
        detectedCounter += 1;
        const tok = registerToken(`${pat.prefix}_${detectedCounter}`, match, {
          key: pat.kind,
          group: 'other',
          label: pat.prefix.replace(/_/g, ' ')
        });
        return tok || match;
      });
    }
    return out;
  };

  // 4. Mask fields[] by label AND content
  if (Array.isArray(masked.fields)) {
    masked.fields = masked.fields.map((field) => {
      if (!field || typeof field !== 'object') return field;
      const label = String(field.label || '').trim();
      const val = String(field.value ?? '').trim();
      if (!val) return field;

      // Skip if exact match already mapped
      const knownByValue = valueToToken.get(val.toLowerCase());
      if (knownByValue && !/stamp\s*duty/i.test(label)) {
        return { ...field, value: knownByValue };
      }

      // Check label rules
      for (const rule of FIELD_LABEL_PII_RULES) {
        if (rule.re.test(label)) {
          const existingToken = `[[${rule.token}]]`;
          if (tokenToValue.has(existingToken)) {
            const existingStd = tokenToValue.get(existingToken);
            const curStd = formatStandardValueForKey(
              rule.token.toLowerCase(),
              val.replace(/[₹,\s\/\-]|rs\.?|inr/gi, (m) => (rule.token === 'STAMP_DUTY_AMOUNT' ? '' : m))
            );
            if (
              existingStd.toLowerCase() === curStd.toLowerCase() ||
              normDigits(existingStd) === normDigits(val) && normDigits(val).length >= 4
            ) {
              return { ...field, value: existingToken };
            }
          }
          const created = registerToken(rule.token, val, {
            key: rule.token.toLowerCase(),
            group: rule.group,
            label
          });
          if (created) return { ...field, value: created };
        }
      }

      // Otherwise scrub embedded PII strings/patterns inside field value
      return { ...field, value: scrubText(val) };
    });
  }

  // 5. Mask customNotes[]
  if (Array.isArray(masked.customNotes)) {
    masked.customNotes = masked.customNotes.map((note) => scrubText(String(note || '')));
  }

  return {
    maskedPayload: masked,
    maskContext: {
      tokenToValue,
      tokenToMeta,
      tokenCount: tokenToValue.size,
      scrubText
    }
  };
}

/**
 * Restores all [[TOKEN]] placeholders in the AI-formatted document back to their
 * exact standardized values (stripping all double brackets cleanly).
 */
export function restorePlaceholdersInDocument(docData, maskContext, originalSanitized) {
  const { tokenToValue, tokenToMeta } = maskContext;
  const leftoverSet = new Set();

  // Build tolerant lookup map: normalized token name (without brackets/spaces) -> { token, standardValue, meta }
  const normalizedLookup = new Map();
  for (const [tok, val] of tokenToValue.entries()) {
    const inner = tok.slice(2, -2).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    normalizedLookup.set(inner, { token: tok, value: val, meta: tokenToMeta.get(tok) });
  }

  const restoreString = (str) => {
    if (typeof str !== 'string' || !str) return str;
    if (!str.includes('[') && !str.includes(']')) return str;

    // 1. Replace [[ TOKEN ]] (handles optional whitespace or minor hyphens inside double brackets)
    let out = str.replace(/\[\[\s*([A-Za-z0-9_\-\s]{2,80})\s*\]\]/g, (fullMatch, rawInner) => {
      const innerKey = String(rawInner).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      const hit = normalizedLookup.get(innerKey);
      if (!hit) {
        leftoverSet.add(fullMatch);
        return fullMatch;
      }
      return hit.value;
    });

    // 2. Also rescue accidental single-bracketed known tokens like [FIRST_PARTY_NAME]
    out = out.replace(/(?<!\[)\[\s*([A-Z][A-Z0-9_]{3,60})\s*\](?!\])/g, (fullMatch, rawInner) => {
      const innerKey = String(rawInner).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      const hit = normalizedLookup.get(innerKey);
      if (hit) {
        return hit.value;
      }
      return fullMatch;
    });

    // Clean any accidental double currency prefix around restored stamp duty e.g. "₹₹100" or "Rs. ₹100"
    out = out.replace(/(?:₹\s*|Rs\.?\s*|INR\s*){2,}(\d)/gi, '₹$1');
    return out;
  };

  const walkRestore = (node) => {
    if (node === null || node === undefined) return node;
    if (typeof node === 'string') return restoreString(node);
    if (Array.isArray(node)) return node.map(walkRestore);
    if (typeof node === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        out[k] = walkRestore(v);
      }
      return out;
    }
    return node;
  };

  const restored = walkRestore(docData);

  // Enforce exact numeric stamp duty amount on header if original metadata had one
  const origDuty = Number(originalSanitized?.metadata?.stampDutyAmount || 0);
  if (origDuty > 0 && restored?.header && typeof restored.header === 'object') {
    restored.header.stampDutyAmount = origDuty;
  }

  return {
    restoredDoc: restored,
    leftoverTokens: Array.from(leftoverSet)
  };
}

function collectAllDocText(doc) {
  const parts = [];
  const push = (val) => {
    if (typeof val === 'string' && val.trim()) parts.push(val.trim());
    else if (typeof val === 'number' && Number.isFinite(val)) parts.push(String(val));
  };
  const h = doc?.header || {};
  Object.values(h).forEach(push);
  for (const p of Array.isArray(doc?.partyBlocks) ? doc.partyBlocks : []) {
    push(p?.roleLabel);
    push(p?.displayName);
    push(p?.introductionParagraph);
  }
  for (const c of Array.isArray(doc?.clauses) ? doc.clauses : []) {
    push(c?.title);
    push(c?.body);
  }
  for (const s of Array.isArray(doc?.scheduleItems) ? doc.scheduleItems : []) {
    push(s?.label);
    push(s?.value);
  }
  const ex = doc?.executionBlocks || {};
  push(ex.verificationClause);
  push(ex.closingStatement);
  for (const sig of Array.isArray(ex.signatories) ? ex.signatories : []) {
    push(sig?.roleLabel);
    push(sig?.displayName);
    push(sig?.subLabel);
  }
  for (const w of Array.isArray(ex.witnesses) ? ex.witnesses : []) {
    push(w?.label);
    push(w?.displayName);
    push(w?.details);
  }
  return parts.join('\n');
}

function checkValuePresent(fieldKey, expectedValue, fullText, allDigits) {
  const exp = String(expectedValue || '').trim();
  if (!exp) return true;

  if (/phone|mobile/i.test(fieldKey)) {
    const d = normDigits(exp);
    const tail = d.length > 10 ? d.slice(-10) : d;
    return Boolean(tail && allDigits.includes(tail));
  }

  if (/aadhaar/i.test(fieldKey)) {
    const d = normDigits(exp);
    if (d.length === 12) return allDigits.includes(d);
    if (d.length >= 4) return allDigits.includes(d.slice(-4));
    return normText(fullText).includes(normText(exp));
  }

  if (/pan|gstin|cin/i.test(fieldKey)) {
    const compactText = fullText.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const compactExp = exp.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return Boolean(compactExp && compactText.includes(compactExp));
  }

  if (/email/i.test(fieldKey)) {
    return fullText.toLowerCase().includes(exp.toLowerCase());
  }

  if (/stampduty/i.test(fieldKey)) {
    const d = normDigits(exp);
    return Boolean(d && allDigits.includes(d));
  }

  if (/dob|age/i.test(fieldKey)) {
    const d = normDigits(exp);
    if (d.length >= 6 && allDigits.includes(d)) return true;
    return normText(fullText).includes(normText(exp));
  }

  if (/address/i.test(fieldKey)) {
    const normFull = normText(fullText);
    const normExp = normText(exp);
    if (!normExp) return true;
    if (normFull.includes(normExp)) return true;
    // Check significant address tokens (>= 3 chars)
    const tokens = normExp.split(' ').filter((t) => t.length >= 3);
    if (tokens.length === 0) return false;
    const hitCount = tokens.filter((t) => normFull.includes(t)).length;
    return hitCount >= Math.ceil(tokens.length * 0.8);
  }

  // Names / relative names / general text
  return normText(fullText).includes(normText(exp));
}

function findScheduleMismatchValue(labelRe, fieldKey, expectedVal, scheduleItems) {
  const expNorm = normText(expectedVal);
  const expDigits = normDigits(expectedVal);
  for (const item of scheduleItems) {
    const lbl = String(item?.label || '').trim();
    const val = String(item?.value || '').trim();
    if (!lbl || !val) continue;
    if (!labelRe.test(lbl)) continue;
    if (/phone|mobile/i.test(fieldKey)) {
      const vd = normDigits(val);
      if (vd && expDigits && !vd.includes(expDigits.slice(-10)) && !expDigits.includes(vd.slice(-10))) {
        return val;
      }
    } else if (/aadhaar/i.test(fieldKey)) {
      const vd = normDigits(val);
      if (vd.length >= 4 && expDigits.length >= 4 && !vd.includes(expDigits.slice(-4))) {
        return val;
      }
    } else if (/pan|gstin|cin/i.test(fieldKey)) {
      const vc = val.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const ec = expectedVal.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (vc && ec && vc !== ec) return val;
    } else if (/stampduty/i.test(fieldKey)) {
      const vd = normDigits(val);
      if (vd && expDigits && vd !== expDigits) return val;
    } else if (/email/i.test(fieldKey)) {
      if (val.toLowerCase() !== expectedVal.toLowerCase()) return val;
    } else if (normText(val) && expNorm && !normText(val).includes(expNorm) && !expNorm.includes(normText(val))) {
      return val;
    }
  }
  return null;
}

/**
 * Second Passing Verification Channel:
 * Thoroughly verifies that the restored AI-formatted document contains the EXACT source data
 * for First Party, Second Party, Stamp Duty, Witnesses, and ZERO leftover [[...]] tokens.
 */
export function verifyRestoredDocumentData(originalSanitized, restoredDoc, maskContext, leftoverTokens = []) {
  const fullText = collectAllDocText(restoredDoc);
  const allDigits = normDigits(fullText);
  const scheduleItems = Array.isArray(restoredDoc?.scheduleItems) ? restoredDoc.scheduleItems : [];
  const checks = [];

  const runCheck = ({ key, group, label, expected, labelRe }) => {
    const cleanExp = String(expected ?? '').trim();
    if (!cleanExp) return;
    const displayExp = /aadhaar/i.test(key) ? formatStandardAadhaarValue(cleanExp) : cleanExp;

    // Special check for header numeric stampDutyAmount
    if (key === 'stampDutyAmount') {
      const headerAmt = Number(restoredDoc?.header?.stampDutyAmount || 0);
      const origAmt = Number(cleanExp);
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
        return;
      }
      checks.push({
        key,
        group,
        label,
        expected: `₹${origAmt}/-`,
        found: `₹${headerAmt}/-`,
        status: 'matched'
      });
      return;
    }

    const mismatchFound = labelRe
      ? findScheduleMismatchValue(labelRe, key, cleanExp, scheduleItems)
      : null;

    if (mismatchFound) {
      checks.push({
        key,
        group,
        label,
        expected: displayExp,
        found: mismatchFound,
        status: 'mismatch',
        note: 'Document field value does not match Website 1 order data.'
      });
      return;
    }

    const present = checkValuePresent(key, displayExp, fullText, allDigits);
    checks.push({
      key,
      group,
      label,
      expected: displayExp,
      found: present ? displayExp : undefined,
      status: present ? 'matched' : 'missing',
      ...(present ? {} : { note: 'Expected value from order data was not found in formatted document.' })
    });
  };

  // Verify First Party & Second Party
  const parties = Array.isArray(originalSanitized?.parties) ? originalSanitized.parties : [];
  parties.forEach((p, idx) => {
    const group = idx === 0 ? 'party1' : idx === 1 ? 'party2' : 'other';
    const prefixLabel = idx === 0 ? 'First Party' : idx === 1 ? 'Second Party' : `Party ${idx + 1}`;
    const partyGuard = idx === 0 ? '(?:first\\s*party|deponent|landlord|lessor|licensor|seller)?' : '(?:second\\s*party|tenant|lessee|licensee|buyer)';

    runCheck({ key: `${group}.fullName`, group, label: `${prefixLabel} Name`, expected: p?.fullName, labelRe: new RegExp(`^${partyGuard}\\s*(?:full\\s*)?name$`, 'i') });
    runCheck({ key: `${group}.relativeName`, group, label: `${prefixLabel} Father/Husband Name`, expected: p?.relativeName, labelRe: new RegExp(`${partyGuard}.*(?:father|husband)`, 'i') });
    runCheck({ key: `${group}.motherName`, group, label: `${prefixLabel} Mother Name`, expected: p?.motherName, labelRe: new RegExp(`${partyGuard}.*mother`, 'i') });
    runCheck({ key: `${group}.ageOrDob`, group, label: `${prefixLabel} Date of Birth / Age`, expected: p?.ageOrDob, labelRe: new RegExp(`${partyGuard}.*(?:dob|date\\s*of\\s*birth)`, 'i') });
    runCheck({ key: `${group}.phone`, group, label: `${prefixLabel} Mobile Number`, expected: p?.phone, labelRe: new RegExp(`${partyGuard}.*(?:mobile|phone)`, 'i') });
    runCheck({ key: `${group}.email`, group, label: `${prefixLabel} Email Address`, expected: p?.email, labelRe: new RegExp(`${partyGuard}.*e[\\s-]*mail`, 'i') });
    runCheck({ key: `${group}.address`, group, label: `${prefixLabel} Residential Address`, expected: p?.address, labelRe: new RegExp(`${partyGuard}.*address`, 'i') });
    runCheck({ key: `${group}.aadhaar`, group, label: `${prefixLabel} Aadhaar Card Number`, expected: p?.aadhaar, labelRe: new RegExp(`${partyGuard}.*a+d+h+a+r`, 'i') });
    runCheck({ key: `${group}.pan`, group, label: `${prefixLabel} PAN Card Number`, expected: p?.pan, labelRe: new RegExp(`${partyGuard}.*pan`, 'i') });
    runCheck({ key: `${group}.gstin`, group, label: `${prefixLabel} GSTIN`, expected: p?.gstin, labelRe: new RegExp(`${partyGuard}.*gstin`, 'i') });
    runCheck({ key: `${group}.cin`, group, label: `${prefixLabel} CIN`, expected: p?.cin, labelRe: new RegExp(`${partyGuard}.*cin`, 'i') });
  });

  // Verify Stamp Duty
  if (Number(originalSanitized?.metadata?.stampDutyAmount || 0) > 0) {
    runCheck({
      key: 'stampDutyAmount',
      group: 'stamp',
      label: 'Stamp Duty Amount',
      expected: String(Number(originalSanitized.metadata.stampDutyAmount))
    });
  }

  // Verify Witnesses (if any exist in order data)
  const witnesses = Array.isArray(originalSanitized?.witnesses) ? originalSanitized.witnesses : [];
  witnesses.forEach((w, idx) => {
    const wNum = Number(w?.index) || idx + 1;
    runCheck({ key: `witness_${wNum}.fullName`, group: 'witness', label: `Witness ${wNum} Name`, expected: w?.fullName });
    runCheck({ key: `witness_${wNum}.fatherName`, group: 'witness', label: `Witness ${wNum} Father Name`, expected: w?.fatherName });
    runCheck({ key: `witness_${wNum}.phone`, group: 'witness', label: `Witness ${wNum} Mobile`, expected: w?.phone });
    runCheck({ key: `witness_${wNum}.address`, group: 'witness', label: `Witness ${wNum} Address`, expected: w?.address });
  });

  // Also scan for ANY remaining [[...]] tokens anywhere in final document text
  const foundInlineBrackets = Array.from(
    new Set([
      ...(Array.isArray(leftoverTokens) ? leftoverTokens : []),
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
      note: 'One or more placeholder tokens were not automatically restored.'
    });
  } else {
    checks.push({
      key: 'placeholders.leftover',
      group: 'placeholder',
      label: 'Placeholder Brackets Removed',
      expected: 'All [[...]] tokens cleanly replaced',
      found: 'Clean (0 remaining)',
      status: 'matched'
    });
  }

  const matchedCount = checks.filter((c) => c.status === 'matched').length;
  const missingCount = checks.filter((c) => c.status === 'missing').length;
  const mismatchCount = checks.filter((c) => c.status === 'mismatch').length;

  let status = 'passed';
  if (mismatchCount > 0 || foundInlineBrackets.length > 0) status = 'failed';
  else if (missingCount > 0) status = 'warning';

  return {
    status,
    verifiedAt: new Date().toISOString(),
    maskedTokenCount: Number(maskContext?.tokenCount || 0),
    checkedCount: checks.length,
    matchedCount,
    missingCount,
    mismatchCount,
    leftoverTokens: foundInlineBrackets,
    checks
  };
}
