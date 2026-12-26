/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Aadhaar Card Status Detection, Masked Last-4 Extraction, and 12-Digit Completion Utility
 * Handles Aadhaar data arriving from ANY Website 1 section (payment, parties, document details, etc.)
 * without modifying default order ingestion or viewing behavior.
 */

import { AadhaarCompletionRecord, Order } from '../types';

export interface AadhaarPendingEntry {
  /** Stable key identifying this Aadhaar slot (used to deduplicate across nested mirrors) */
  id: string;
  /** Human-readable label shown on the card/completion screen */
  label: string;
  /** Group/section hint (e.g. 'First Party', 'Second Party', 'Payment Details', 'Witness 1') */
  sectionLabel: string;
  /** Scope bucket used for smart deduplication */
  scopeKey: string;
  /** Last 4 numeric digits locked from Website 1 (only editable via Edit View) */
  last4: string;
  /** Current raw value found in the order */
  currentValue: string;
  /** Current full 12-digit value if already completed */
  fullDigits?: string;
  /** Whether this entry is already completed to 12 digits */
  completed: boolean;
}

export interface OrderAadhaarInspection {
  /** True if Website 1 sent an Aadhaar status flag indicating Yes / Having */
  hasAadhaarStatusFlag: boolean;
  /** Raw status value if present */
  rawStatusValue?: string;
  /** Only entries still requiring the first 8 digits */
  pendingEntries: AadhaarPendingEntry[];
  /** All detected Aadhaar entries (pending + completed) */
  allEntries: AadhaarPendingEntry[];
  /** True if the card should show the thick black outline + Complete Aadhaar Card Number bar */
  needsCompletion: boolean;
  /** True if an Aadhaar status/entry existed and all entries are now full 12 digits */
  isCompleted: boolean;
}

const SKIP_OBJECT_KEYS = new Set([
  'formattedDoc',
  'formatted_doc',
  'proofreadMeta',
  'proofread_meta',
  'editHistory',
  'edit_history',
  'canonicalAttachments',
  'canonical_attachments',
  'canonicalEsign',
  'canonical_esign',
  'esignStatus',
  'esign_status',
  'encryptedPayload',
  'encrypted_payload',
  'stampData',
  'stamp_data',
  'aadhaarCompletions',
  'auditLog',
  'audit_log',
  'consentProof',
  'consent_proof',
  'uploadedFiles',
  'mediaUrls'
]);

const AADHAAR_STATUS_KEY_RE =
  /^(?:has[_\s-]*a+d+h+a+r(?:[_\s-]*card)?|a+d+h+a+r(?:[_\s-]*card)?[_\s-]*(?:status|having|present|available|provided|included|flag|check|exists|option|mode)?|is[_\s-]*a+d+h+a+r[_\s-]*(?:available|provided|present|having))$/i;

const AADHAAR_VALUE_KEY_RE =
  /(?:a+d+h+a+r(?:[_\s-]*card)?(?:[_\s-]*(?:no|num|number|last4|last[_\s-]*4|digits|id|val|value))?|uidai(?:[_\s-]*(?:no|num|number|last4))?|last[_\s-]*4[_\s-]*a+d+h+a+r)/i;

const MASKED_AADHAAR_RE =
  /(?:^|[^\dA-Za-z])(?:[X*•x#]{4}[\s\-_]*[X*•x#]{4}[\s\-_]*|[X*•x#]{8}[\s\-_]*|X{4}[\s\-_]*X{4}[\s\-_]*)(\d{4})(?=$|[^\d])/i;

const MASKED_AADHAAR_GLOBAL_RE =
  /(?:[X*•x#]{4}[\s\-_]*[X*•x#]{4}[\s\-_]*|[X*•x#]{8}[\s\-_]*)(\d{4})\b/gi;

const FULL_12_AADHAAR_RE = /^(\d{4})[\s\-]*(\d{4})[\s\-]*(\d{4})$/;
const FOUR_DIGITS_ONLY_RE = /^(\d{4})$/;

export function formatFullAadhaar12(digits: string): string {
  const clean = String(digits || '').replace(/\D/g, '').slice(0, 12);
  if (clean.length !== 12) return clean;
  return `${clean.slice(0, 4)} ${clean.slice(4, 8)} ${clean.slice(8, 12)}`;
}

export function formatMaskedAadhaar(last4: string): string {
  const clean = String(last4 || '').replace(/\D/g, '').slice(-4);
  if (clean.length !== 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${clean}`;
}

export function isAadhaarStatusTruthy(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1;
  if (typeof val !== 'string') return false;
  const norm = val.trim().toLowerCase().replace(/[_\-]+/g, ' ');
  if (!norm) return false;
  if (/^(?:no|n|false|0|none|not\s*having|not\s*available|not\s*provided|absent|missing|na|n\/a|null|undefined|completed|done|verified)$/i.test(norm)) {
    return false;
  }
  return /^(?:yes|y|true|1|having|has|has\s*aadhaa?r|available|provided|present|included|masked|partial|aadhaa?r\s*(?:yes|having|available|provided|present)|yes\s*[-–,]?\s*having)$/i.test(norm) ||
    (/\b(?:yes|having|available|provided|present|masked)\b/i.test(norm) && !/\b(?:no|not|without|absent|none|completed)\b/i.test(norm));
}

function isAadhaarStatusExplicitlyFalse(val: unknown): boolean {
  if (val === false || val === 0) return true;
  if (typeof val !== 'string') return false;
  const norm = val.trim().toLowerCase().replace(/[_\-]+/g, ' ');
  return /^(?:no|n|false|0|none|not\s*having|not\s*available|not\s*provided|absent|without)$/i.test(norm);
}

function normalizeScopeFromPath(path: string): { scopeKey: string; sectionLabel: string; label: string } {
  const p = path.toLowerCase();
  if (/witness(?:es)?[\[\._\s]*(\d+)/i.test(p)) {
    const m = p.match(/witness(?:es)?[\[\._\s]*(\d+)/i);
    const idx = m ? Number(m[1]) + (p.includes('witnesses[') ? 1 : 0) : 1;
    const wNum = Number.isFinite(idx) && idx > 0 ? idx : 1;
    return {
      scopeKey: `witness_${wNum}`,
      sectionLabel: `Witness ${wNum}`,
      label: `Witness ${wNum} Aadhaar Card`
    };
  }
  if (/(?:party\s*2|second\s*party|tenant|lessee|licensee|buyer|purchaser|employee|party2|p2)\b/i.test(p)) {
    return {
      scopeKey: 'party2',
      sectionLabel: 'Second Party',
      label: 'Second Party Aadhaar Card'
    };
  }
  if (/(?:party\s*1|first\s*party|landlord|lessor|licensor|seller|vendor|deponent|applicant|employer|party1|p1)\b/i.test(p)) {
    return {
      scopeKey: 'party1',
      sectionLabel: 'First Party',
      label: 'First Party Aadhaar Card'
    };
  }
  if (/(?:payment|checkout|billing|transaction|order\s*payment|stamp\s*payment|fee)/i.test(p)) {
    return {
      scopeKey: 'payment',
      sectionLabel: 'Payment Details',
      label: 'Payment / Applicant Aadhaar Card'
    };
  }
  if (/(?:document\s*detail|doc\s*detail|property|subject|registration|applicant)/i.test(p)) {
    return {
      scopeKey: 'document',
      sectionLabel: 'Document Details',
      label: 'Aadhaar Card Number'
    };
  }
  return {
    scopeKey: 'party1',
    sectionLabel: 'Order Details',
    label: 'Aadhaar Card Number'
  };
}

function parseAadhaarValue(key: string, val: unknown): { kind: 'full' | 'masked'; last4: string; fullDigits?: string; raw: string } | null {
  if (typeof val !== 'string' && typeof val !== 'number') return null;
  const raw = String(val).trim();
  if (!raw || /^(?:n\/?a|na|none|null|undefined|not\s*provided|not\s*filled|-+|_+)$/i.test(raw)) {
    return null;
  }

  const isAadhaarKey = AADHAAR_VALUE_KEY_RE.test(key);
  const isLast4Key = /last[_\s-]*4/i.test(key);

  // Check full 12-digit Aadhaar (only for Aadhaar keys or formatted 4-4-4)
  const fullMatch = raw.match(FULL_12_AADHAAR_RE);
  if (fullMatch && (isAadhaarKey || /[\s\-]/.test(raw))) {
    const digits = `${fullMatch[1]}${fullMatch[2]}${fullMatch[3]}`;
    if (isAadhaarKey) {
      return { kind: 'full', last4: digits.slice(-4), fullDigits: digits, raw };
    }
  }

  // Check masked Aadhaar (e.g. XXXX XXXX 1234, ****-****-1234, xxxx1234)
  const maskedMatch = raw.match(MASKED_AADHAAR_RE);
  if (maskedMatch && (isAadhaarKey || /[X*•x#]{4}[\s\-_]*[X*•x#]{4}/i.test(raw))) {
    return { kind: 'masked', last4: maskedMatch[1], raw };
  }

  // Check pure 4-digit value inside explicit aadhaarLast4 / aadhaar key
  if (isAadhaarKey) {
    const fourMatch = raw.match(FOUR_DIGITS_ONLY_RE);
    if (fourMatch && (isLast4Key || /a+d+h+a+r/i.test(key))) {
      return { kind: 'masked', last4: fourMatch[1], raw };
    }
    // Check if string has trailing 4 digits after mask chars e.g. "•••• 1234" or "XXXX1234"
    const anyMaskedLast4 = raw.match(/(?:[X*•x#]{2,}|x+)[\s\-_]*(\d{4})$/i);
    if (anyMaskedLast4) {
      return { kind: 'masked', last4: anyMaskedLast4[1], raw };
    }
    // Ignore status strings like "yes" / "no" / "having"
    if (/^(?:yes|no|having|not\s*having|true|false|available|completed)$/i.test(raw)) {
      return null;
    }
  }

  return null;
}

/**
 * Inspects an entire order (including payment, parties, document details, nested blocks,
 * rawPayload, legalData, registrationData) for Aadhaar card status and masked/completed numbers.
 */
export function inspectOrderAadhaarStatus(order: Order | null | undefined): OrderAadhaarInspection {
  if (!order) {
    return {
      hasAadhaarStatusFlag: false,
      pendingEntries: [],
      allEntries: [],
      needsCompletion: false,
      isCompleted: false
    };
  }

  let hasAadhaarStatusFlag = false;
  let hasExplicitFalseFlag = false;
  let rawStatusValue: string | undefined;

  const foundMasked: Array<{ scopeKey: string; sectionLabel: string; label: string; last4: string; raw: string; path: string }> = [];
  const foundFullByLast4 = new Map<string, string>(); // last4 -> full12Digits
  const foundFullByScopeLast4 = new Map<string, string>(); // scopeKey::last4 -> full12Digits

  const seenObjects = new WeakSet<object>();

  const walk = (node: unknown, path: string, depth: number, contextHint: string) => {
    if (!node || depth > 8) return;
    if (typeof node !== 'object') return;
    if (seenObjects.has(node as object)) return;
    seenObjects.add(node as object);

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const item = node[i];
        if (!item || typeof item !== 'object') continue;
        // Handle Q&A block items { label / key / title / name, value / answer / text }
        const rec = item as Record<string, unknown>;
        const itemLabel = String(rec.label || rec.key || rec.title || rec.name || rec.field || '');
        const itemSection = String(rec.section || rec.group || rec.page || contextHint || '');
        const itemVal = rec.value ?? rec.answer ?? rec.text;

        if (itemLabel && (typeof itemVal === 'string' || typeof itemVal === 'number' || typeof itemVal === 'boolean')) {
          const combinedContext = `${path}[${i}].${itemSection}.${itemLabel}`;
          if (AADHAAR_STATUS_KEY_RE.test(itemLabel.trim())) {
            if (isAadhaarStatusTruthy(itemVal)) {
              hasAadhaarStatusFlag = true;
              if (!rawStatusValue) rawStatusValue = String(itemVal);
            } else if (isAadhaarStatusExplicitlyFalse(itemVal)) {
              hasExplicitFalseFlag = true;
            }
          }
          const parsed = parseAadhaarValue(itemLabel, itemVal);
          if (parsed) {
            const info = normalizeScopeFromPath(combinedContext);
            if (parsed.kind === 'full' && parsed.fullDigits) {
              foundFullByLast4.set(parsed.last4, parsed.fullDigits);
              foundFullByScopeLast4.set(`${info.scopeKey}::${parsed.last4}`, parsed.fullDigits);
            } else {
              foundMasked.push({ ...info, last4: parsed.last4, raw: parsed.raw, path: combinedContext });
            }
          }
        }

        const nextContext = itemSection || contextHint;
        walk(item, `${path}[${i}]`, depth + 1, nextContext);
      }
      return;
    }

    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_OBJECT_KEYS.has(k)) continue;
      const nextPath = path ? `${path}.${k}` : k;

      if (AADHAAR_STATUS_KEY_RE.test(k.trim())) {
        if (isAadhaarStatusTruthy(v)) {
          hasAadhaarStatusFlag = true;
          if (!rawStatusValue) rawStatusValue = String(v);
        } else if (isAadhaarStatusExplicitlyFalse(v)) {
          hasExplicitFalseFlag = true;
        }
      }

      if (v && typeof v === 'object') {
        const nextHint = /payment|party|witness|document|applicant|registration|details/i.test(k)
          ? k
          : contextHint;
        walk(v, nextPath, depth + 1, nextHint);
        continue;
      }

      const parsed = parseAadhaarValue(k, v);
      if (parsed) {
        const info = normalizeScopeFromPath(`${nextPath}.${contextHint}`);
        if (parsed.kind === 'full' && parsed.fullDigits) {
          foundFullByLast4.set(parsed.last4, parsed.fullDigits);
          foundFullByScopeLast4.set(`${info.scopeKey}::${parsed.last4}`, parsed.fullDigits);
        } else {
          foundMasked.push({ ...info, last4: parsed.last4, raw: parsed.raw, path: nextPath });
        }
      }
    }
  };

  // Walk root status hints + primary sections
  if (isAadhaarStatusTruthy(order.aadhaarCardStatus) || isAadhaarStatusTruthy(order.aadhaarStatus)) {
    hasAadhaarStatusFlag = true;
    rawStatusValue = String(order.aadhaarCardStatus || order.aadhaarStatus);
  }
  walk(order.legalData, 'legalData', 0, 'legalData');
  walk(order.registrationData, 'registrationData', 0, 'registrationData');
  walk(order.rawPayload, 'rawPayload', 0, 'rawPayload');

  // Deduplicate masked entries by (scopeKey::last4), preferring specific scopes (party1/party2/witness) over generic (payment/document)
  const SPECIFIC_PRIORITY: Record<string, number> = {
    party1: 4,
    party2: 4,
    witness_1: 3,
    witness_2: 3,
    witness_3: 3,
    payment: 2,
    document: 1
  };

  const byLast4 = new Map<string, typeof foundMasked>();
  for (const item of foundMasked) {
    const arr = byLast4.get(item.last4) || [];
    arr.push(item);
    byLast4.set(item.last4, arr);
  }

  const dedupedEntries: AadhaarPendingEntry[] = [];
  const usedIds = new Set<string>();

  for (const [last4, items] of byLast4.entries()) {
    // Check if items belong to distinct party/witness scopes
    const specificItems = items.filter((it) => it.scopeKey.startsWith('party') || it.scopeKey.startsWith('witness'));
    const chosenMap = new Map<string, (typeof foundMasked)[number]>();

    if (specificItems.length > 0) {
      for (const it of specificItems) {
        if (!chosenMap.has(it.scopeKey)) {
          chosenMap.set(it.scopeKey, it);
        }
      }
    } else {
      const sorted = [...items].sort(
        (a, b) => (SPECIFIC_PRIORITY[b.scopeKey] || 0) - (SPECIFIC_PRIORITY[a.scopeKey] || 0)
      );
      if (sorted[0]) {
        chosenMap.set(sorted[0].scopeKey, sorted[0]);
      }
    }

    for (const chosen of chosenMap.values()) {
      const id = `${chosen.scopeKey}__${last4}`;
      if (usedIds.has(id)) continue;
      usedIds.add(id);

      const matchedFull =
        foundFullByScopeLast4.get(`${chosen.scopeKey}::${last4}`) ||
        foundFullByLast4.get(last4);

      dedupedEntries.push({
        id,
        label: chosen.label,
        sectionLabel: chosen.sectionLabel,
        scopeKey: chosen.scopeKey,
        last4,
        currentValue: matchedFull ? formatFullAadhaar12(matchedFull) : formatMaskedAadhaar(last4),
        ...(matchedFull ? { fullDigits: matchedFull } : {}),
        completed: Boolean(matchedFull)
      });
    }
  }

  // Also include completed full 12-digit entries that had no masked counterpart
  for (const [scopeLast4, fullDigits] of foundFullByScopeLast4.entries()) {
    const [scopeKey, last4] = scopeLast4.split('::');
    const id = `${scopeKey}__${last4}`;
    if (usedIds.has(id)) continue;
    usedIds.add(id);
    const info = normalizeScopeFromPath(scopeKey);
    dedupedEntries.push({
      id,
      label: info.label,
      sectionLabel: info.sectionLabel,
      scopeKey,
      last4,
      currentValue: formatFullAadhaar12(fullDigits),
      fullDigits,
      completed: true
    });
  }

  // Edge case: If Website 1 sent explicit "aadhaar having = yes" with NO masked entry detected yet,
  // check if any explicit 4-digit value wasn't missed; we only prompt completion when we actually
  // have a masked/last4 Aadhaar entry (so we always show the locked last 4 digits faithfully).
  const effectiveFlag = hasAadhaarStatusFlag && !hasExplicitFalseFlag;
  const pendingEntries = dedupedEntries.filter((e) => !e.completed);
  const allCompleted = dedupedEntries.length > 0 && pendingEntries.length === 0;

  return {
    hasAadhaarStatusFlag: effectiveFlag,
    rawStatusValue,
    pendingEntries,
    allEntries: dedupedEntries,
    needsCompletion: pendingEntries.length > 0,
    isCompleted: allCompleted && (effectiveFlag || Boolean(order.aadhaarCompleted))
  };
}

/**
 * Replaces masked / last-4 Aadhaar values across the order (legalData, registrationData,
 * rawPayload, structuredBlocks, and any cached formattedDoc) with the complete 12-digit Aadhaar.
 */
export function applyCompletedAadhaarToOrder(
  order: Order,
  completions: Array<{ id: string; label: string; sectionLabel?: string; scopeKey?: string; last4: string; first8: string }>
): Order {
  const validMap = new Map<string, { fullDigits: string; formatted: string; last4: string; label: string; sectionLabel?: string; id: string }>();

  for (const c of completions) {
    const first8 = String(c.first8 || '').replace(/\D/g, '');
    const last4 = String(c.last4 || '').replace(/\D/g, '');
    if (first8.length !== 8 || last4.length !== 4) continue;
    const fullDigits = `${first8}${last4}`;
    const formatted = formatFullAadhaar12(fullDigits);
    validMap.set(last4, { fullDigits, formatted, last4, label: c.label, sectionLabel: c.sectionLabel, id: c.id });
  }

  if (validMap.size === 0) return order;

  const cloned: Order = JSON.parse(JSON.stringify(order));

  const replaceMaskedInText = (text: string): string => {
    if (!text) return text;
    return text.replace(MASKED_AADHAAR_GLOBAL_RE, (fullMatch, tail: string) => {
      const hit = validMap.get(tail);
      return hit ? hit.formatted : fullMatch;
    });
  };

  const replaceRecursive = (node: any, path: string, depth: number): any => {
    if (node === null || node === undefined || depth > 10) return node;
    if (typeof node === 'string') {
      return replaceMaskedInText(node);
    }
    if (typeof node !== 'object') return node;

    if (Array.isArray(node)) {
      return node.map((item, idx) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const rec = item as Record<string, any>;
          const label = String(rec.label || rec.key || rec.title || rec.name || rec.field || '');
          const rawVal = rec.value ?? rec.answer ?? rec.text;
          if (label && AADHAAR_VALUE_KEY_RE.test(label) && (typeof rawVal === 'string' || typeof rawVal === 'number')) {
            const parsed = parseAadhaarValue(label, rawVal);
            if (parsed && validMap.has(parsed.last4)) {
              const hit = validMap.get(parsed.last4)!;
              const updated = { ...rec };
              if (rec.value !== undefined) updated.value = hit.formatted;
              if (rec.answer !== undefined) updated.answer = hit.formatted;
              if (rec.text !== undefined) updated.text = hit.formatted;
              return updated;
            }
          }
        }
        return replaceRecursive(item, `${path}[${idx}]`, depth + 1);
      });
    }

    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === 'editHistory' || k === 'encryptedPayload' || k === 'aadhaarCompletions') {
        out[k] = v;
        continue;
      }

      if (typeof v === 'string' || typeof v === 'number') {
        const parsed = parseAadhaarValue(k, v);
        if (parsed && parsed.kind === 'masked' && validMap.has(parsed.last4)) {
          const hit = validMap.get(parsed.last4)!;
          out[k] = hit.formatted;
          // Also populate canonical aadhaar & aadhaarNumber sibling fields on party objects
          if (/aadhaarLast4|aadharLast4/i.test(k)) {
            out.aadhaar = hit.formatted;
            out.aadhaarNumber = hit.formatted;
          }
          continue;
        }
        if (typeof v === 'string') {
          out[k] = replaceMaskedInText(v);
          continue;
        }
      }

      if (v && typeof v === 'object') {
        out[k] = replaceRecursive(v, path ? `${path}.${k}` : k, depth + 1);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  if (cloned.legalData) {
    cloned.legalData = replaceRecursive(cloned.legalData, 'legalData', 0);
  }
  if (cloned.registrationData) {
    cloned.registrationData = replaceRecursive(cloned.registrationData, 'registrationData', 0);
  }
  if (cloned.rawPayload) {
    cloned.rawPayload = replaceRecursive(cloned.rawPayload, 'rawPayload', 0);
  }
  if (cloned.formattedDoc) {
    cloned.formattedDoc = replaceRecursive(cloned.formattedDoc, 'formattedDoc', 0);
  }

  // Record completion metadata on the order
  const nowIso = new Date().toISOString();
  const prevRecords: AadhaarCompletionRecord[] = Array.isArray(cloned.aadhaarCompletions)
    ? cloned.aadhaarCompletions
    : [];
  const nextRecordsMap = new Map<string, AadhaarCompletionRecord>();
  for (const r of prevRecords) {
    nextRecordsMap.set(`${r.last4}`, r);
  }
  for (const entry of validMap.values()) {
    nextRecordsMap.set(entry.last4, {
      id: entry.id,
      label: entry.label,
      last4: entry.last4,
      fullFormatted: entry.formatted,
      completedAt: nowIso,
      sourceSection: entry.sectionLabel
    });
  }

  cloned.aadhaarCompletions = Array.from(nextRecordsMap.values());
  const postInspection = inspectOrderAadhaarStatus(cloned);
  cloned.aadhaarCompleted = !postInspection.needsCompletion;
  if (!postInspection.needsCompletion) {
    cloned.aadhaarCardStatus = 'completed';
    cloned.aadhaarStatus = 'completed';
  }
  cloned.updatedAt = nowIso;

  return cloned;
}
