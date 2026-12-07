/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Clean, Verbatim Form Q&A and Proof/Consent/Timestamp Extractor
 * - Never displays encrypted cipher strings (encryptedPayload, U2FsdGVk..., iv:cipher:tag).
 * - Suppresses internal schema descriptor metadata tags ONLY when inside descriptors or strict builder tags,
 *   never stripping real form keys like `name`, `title`, `type`, `status`, `documents`, `options`, etc.
 * - Walks ALL sections/blocks/documentSections/Main Terms/terms/clauses/legalData/formData generically
 *   without dropping parallel containers (`Blocks` alongside `Sections`, `documentSections` arrays/maps, etc.).
 * - Preserves 100% of user-submitted questions, filled answers, empty optional fields,
 *   and genuine proof / consent / timestamp details verbatim without altering values.
 */

import { Order } from '../types';

export interface QaItem {
  id: string;
  key?: string;
  question: string;
  answer: string;
  isOptional?: boolean;
}

export interface QaSection {
  id: string;
  title: string;
  items: QaItem[];
}

export interface QaDocument {
  title: string;
  sections: QaSection[];
  extractorVersion?: number;
}

export interface DirectDataLine {
  type: 'heading' | 'pair' | 'paragraph';
  label?: string;
  text: string;
  depth?: number;
}

const ENCRYPTED_KEY_RE = /^(encrypted_?payload|encrypted_?data|cipher_?text|cipher|enc_?key|raw_?input|hmac_?signature|signature)$/i;

function isEncryptedStringValue(val: any): boolean {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!s) return false;
  if (/^U2FsdGVk[A-Za-z0-9+/=_-]{12,}$/.test(s)) return true;
  if (/^[0-9a-fA-F]{24,}:[0-9a-fA-F]{16,}(:[0-9a-fA-F]{16,})?$/.test(s)) return true;
  if (s.startsWith('b64:') && s.length > 40) return true;
  return false;
}

export function stripEncryptedGarbageClient<T = any>(input: T): T {
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return (isEncryptedStringValue(input) ? undefined : input) as unknown as T;
  }
  if (Array.isArray(input)) {
    return input
      .map((item) => stripEncryptedGarbageClient(item))
      .filter((item) => item !== undefined) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input as Record<string, any>)) {
      if (ENCRYPTED_KEY_RE.test(k)) continue;
      if (typeof v === 'string' && isEncryptedStringValue(v)) continue;
      const cleaned = stripEncryptedGarbageClient(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out as T;
  }
  return input;
}

function tryParseJson(val: any): any {
  if (typeof val !== 'string') return val;
  const t = val.trim();
  if (
    (t.startsWith('{') && t.endsWith('}')) ||
    (t.startsWith('[') && t.endsWith(']'))
  ) {
    try {
      return JSON.parse(t);
    } catch {
      return val;
    }
  }
  return val;
}

function normKey(k: string): string {
  return String(k || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function scalarToVerbatimString(val: any): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return isEncryptedStringValue(val) ? '' : val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

// Strict internal form-builder/UI-schema keys that NEVER represent genuine user answers anywhere
const STRICT_BUILDER_META_KEYS = new Set([
  'filled',
  'isfilled',
  'rawlabel',
  'requirement',
  'displayvalue',
  'fieldid',
  'fieldkey',
  'fieldtype',
  'inputtype',
  'isrequired',
  'isoptional',
  'isempty',
  'placeholder',
  'hint',
  'helptext',
  'validation',
  'sourcepath',
  'fullwidth',
  'availableoptions',
  'optiondefinitions',
  'optionscatalog',
  'optionsmetadata',
  'fieldschema',
  'fieldsmetadata',
  'uischema',
  'formschema',
  'optionalfields',
  'requiredfields',
  'mandatoryfields',
  'completedsteps',
  'currentstep',
  'stepstatus'
]);

// Metadata keys suppressed ONLY inside recognized field descriptor / section header objects
const DESCRIPTOR_ONLY_META_KEYS = new Set([
  ...STRICT_BUILDER_META_KEYS,
  'fieldlabel',
  'question',
  'topic',
  'label',
  'title',
  'heading',
  'term',
  'clause',
  'name',
  'key',
  'id',
  'type',
  'required',
  'optional',
  'status',
  'empty',
  'order',
  'index',
  'step',
  'stepnumber',
  'pagenumber',
  'section',
  'sectionid',
  'sectiontitle',
  'sectionname',
  'stepname',
  'subtitle',
  'blockid',
  'blockkey',
  'options',
  'group'
]);

const SECTION_HEADER_META_KEYS = new Set([
  'sectiontitle',
  'title',
  'heading',
  'sectionname',
  'stepname',
  'name',
  'subtitle',
  'pagenumber',
  'stepnumber',
  'sectionid',
  'blockid',
  'blockkey',
  'status',
  'filled',
  'isfilled',
  'optional',
  'isoptional',
  'required',
  'isrequired',
  'requirement',
  'completed',
  'order',
  'index'
]);

// Website 2 transport, schema, and envelope keys never meant for Direct Data or Q&A rows
const SYSTEM_TRANSPORT_KEYS = new Set([
  'qadocument',
  'originalreceivedpayload',
  'encryptedpayload',
  'encrypteddata',
  'ciphertext',
  'cipher',
  'enckey',
  'rawinput',
  'hmac',
  'hmacsignature',
  'signature',
  'signatureverified',
  'hmacverified',
  'isdecrypted',
  'receivedat',
  'photourl',
  'mediaurls',
  'uploadedfiles',
  'stampdata',
  'aiformatted',
  'statutoryarticle',
  'availableoptions',
  'optiondefinitions',
  'optionscatalog',
  'optionsmetadata',
  'fieldschema',
  'fieldsmetadata',
  'uischema',
  'formschema',
  'optionalfields',
  'requiredfields',
  'mandatoryfields',
  'completedsteps',
  'currentstep',
  'stepstatus'
]);

// Root envelope metadata omitted from root scalar fallback (actual form fields like state, phone, email, duty ARE kept if not in sections)
const ROOT_ENVELOPE_SKIP_KEYS = new Set([
  'id',
  'orderid',
  'docketid',
  'referencecode',
  'formname',
  'doctype',
  'documenttitle',
  'servicetitle',
  'servicename',
  'documentname',
  'formtype',
  'documenttype',
  'category',
  'legalgroup',
  'subcategory',
  'source',
  'status',
  'createdat',
  'updatedat'
]);

const PROOF_CONTAINER_KEYS = new Set([
  'proofofdocument',
  'proofdocument',
  'proofsummary',
  'consentproof',
  'proofdata',
  'proof',
  'consentdata',
  'consentlog',
  'consentmetadata',
  'consentcheckboxes',
  'part2'
]);

const PROOF_SCALAR_KEYS = new Set([
  'consentid',
  'draftreferenceid',
  'noticeversion',
  'actionevent',
  'clienttimestamp',
  'servertimestamputc',
  'servertimestampist',
  'receivedtimestamputc',
  'receivedtimestampist',
  'ipaddress',
  'useragent',
  'allaccepted',
  'checkbox1',
  'checkbox2',
  'checkbox3',
  'checkbox4',
  'checkbox5'
]);

const NESTED_CONTAINER_ARRAY_OR_MAP_KEYS = new Set([
  'fields',
  'rows',
  'items',
  'inputs',
  'qa',
  'questions',
  'entries',
  'terms',
  'mainterms',
  'clauses',
  'termsresponses',
  'checkboxresponses',
  'declarationresponses',
  'acceptedterms',
  'termsanddeclarations',
  'declarations',
  'checkboxes',
  'blocks',
  'sections',
  'subsections'
]);

const VALUE_KEYS_ORDER = [
  'fieldValue',
  'answer',
  'value',
  'selectedValue',
  'response',
  'content',
  'text',
  'clause',
  'statement',
  'description',
  'detail',
  'details',
  'accepted',
  'agreed',
  'confirmed',
  'checked',
  'isChecked',
  'ticked',
  'selected',
  'enabled',
  'displayValue'
];

const VALUE_KEY_SET = new Set(VALUE_KEYS_ORDER);

function detectIsOptional(obj: Record<string, any>): boolean | undefined {
  if (typeof obj.optional === 'boolean') return obj.optional;
  if (typeof obj.isOptional === 'boolean') return obj.isOptional;
  if (typeof obj.required === 'boolean') return !obj.required;
  if (typeof obj.isRequired === 'boolean') return !obj.isRequired;
  const req = String(obj.requirement || '').trim().toLowerCase();
  if (req === 'optional') return true;
  if (req === 'required' || req === 'mandatory') return false;
  return undefined;
}

function hasNestedContentContainer(obj: any): boolean {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  for (const [k, v] of Object.entries(obj)) {
    if (!NESTED_CONTAINER_ARRAY_OR_MAP_KEYS.has(normKey(k))) continue;
    const parsed = tryParseJson(v);
    if (Array.isArray(parsed)) return true;
    if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) return true;
  }
  return false;
}

function isProofTitle(title: any): boolean {
  const nk = normKey(String(title || ''));
  if (!nk) return false;
  return (
    PROOF_CONTAINER_KEYS.has(nk) ||
    nk.includes('proofofdocument') ||
    nk === 'proofdocument' ||
    nk.includes('consentproof')
  );
}

/**
 * Returns the complete decrypted object from Website 1 with encrypted cipher strings removed
 * and any missing structural/form keys from rawPayload preserved cleanly.
 */
export function getRawAsIsSource(order: Order): Record<string, any> {
  const raw =
    order?.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient(order.rawPayload as Record<string, any>)
      : null;

  const orig =
    raw?.originalReceivedPayload &&
    typeof raw.originalReceivedPayload === 'object' &&
    !Array.isArray(raw.originalReceivedPayload) &&
    Object.keys(raw.originalReceivedPayload).length > 0
      ? (stripEncryptedGarbageClient(raw.originalReceivedPayload) as Record<string, any>)
      : null;

  if (orig) {
    const merged: Record<string, any> = { ...orig };
    if (raw) {
      for (const [k, v] of Object.entries(raw)) {
        const nk = normKey(k);
        if (SYSTEM_TRANSPORT_KEYS.has(nk)) continue;
        if (k in merged && merged[k] !== undefined && merged[k] !== null && merged[k] !== '') continue;
        if (v !== undefined && v !== null) {
          // Do not overwrite/append synthetic Website-2 mirror keys if orig already holds form sections,
          // unless they are genuine missing structural/form/proof containers
          const isContainerOrProof =
            NESTED_CONTAINER_ARRAY_OR_MAP_KEYS.has(nk) ||
            PROOF_CONTAINER_KEYS.has(nk) ||
            PROOF_SCALAR_KEYS.has(nk) ||
            ['documentsections', 'structuredblocks', 'formdata', 'answers', 'extrafields', 'customfields', 'submittedinputs', 'legaldata', 'registrationdata'].includes(nk);
          if (!(k in merged) && (isContainerOrProof || typeof v !== 'object')) {
            merged[k] = v;
          }
        }
      }
    }
    return merged;
  }

  if (raw) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k === 'qaDocument' || k === 'originalReceivedPayload') continue;
      out[k] = v;
    }
    if (Object.keys(out).length > 0) return out;
  }

  const ordAny = order as Record<string, any>;
  if (
    ordAny &&
    (Array.isArray(ordAny.sections) ||
      Array.isArray(ordAny.Sections) ||
      Array.isArray(ordAny.Steps) ||
      ordAny.Blocks ||
      ordAny.documentSections ||
      ordAny.formData ||
      ordAny.consentProof)
  ) {
    return stripEncryptedGarbageClient(ordAny);
  }

  if (order?.legalData && typeof order.legalData === 'object') {
    return stripEncryptedGarbageClient(order.legalData as Record<string, any>);
  }
  if (order?.registrationData && typeof order.registrationData === 'object') {
    return stripEncryptedGarbageClient(order.registrationData as Record<string, any>);
  }
  return stripEncryptedGarbageClient(ordAny || {});
}

function isFieldDescriptorObject(obj: any): boolean {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  if (hasNestedContentContainer(obj)) return false;

  const hasStrictLabel =
    'fieldLabel' in obj ||
    'rawLabel' in obj ||
    'question' in obj ||
    'topic' in obj ||
    'label' in obj;

  const hasTitleOrHeading = 'title' in obj || 'heading' in obj || 'term' in obj;
  const hasNameOrKey = 'name' in obj || 'key' in obj;

  const hasValue = VALUE_KEYS_ORDER.some((vk) => vk in obj && obj[vk] !== undefined);
  if (!hasValue) return false;

  if (hasStrictLabel || hasTitleOrHeading) {
    // Guard against multi-field domain entities like { name, title: "Mr.", phone, address, content: "..." }
    const nonMetaKeys = Object.keys(obj).filter(
      (k) => !VALUE_KEY_SET.has(k) && !DESCRIPTOR_ONLY_META_KEYS.has(normKey(k))
    );
    if (!hasStrictLabel && nonMetaKeys.length >= 2) {
      return false;
    }
    return true;
  }

  if (hasNameOrKey) {
    const hasCoreVal =
      'fieldValue' in obj ||
      'answer' in obj ||
      'value' in obj ||
      'selectedValue' in obj ||
      'response' in obj ||
      'checked' in obj ||
      'ticked' in obj ||
      'isChecked' in obj ||
      'agreed' in obj ||
      'selected' in obj ||
      'accepted' in obj ||
      'confirmed' in obj;
    if (!hasCoreVal) return false;
    const nonMetaKeys = Object.keys(obj).filter(
      (k) => !VALUE_KEY_SET.has(k) && !DESCRIPTOR_ONLY_META_KEYS.has(normKey(k))
    );
    return nonMetaKeys.length === 0;
  }

  return false;
}

/**
 * Checks if an object keyed by a parent label (e.g. `sellerName: { value: "Amit", filled: true, status: "filled", optional: false }`)
 * is strictly a scalar field-value wrapper without unrelated sibling user fields.
 */
function isPureFieldValueWrapper(obj: any): boolean {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  if (hasNestedContentContainer(obj)) return false;
  const hasScalarVal = VALUE_KEYS_ORDER.some((vk) => vk in obj && obj[vk] !== undefined);
  if (!hasScalarVal) return false;
  return Object.keys(obj).every(
    (k) => VALUE_KEY_SET.has(k) || DESCRIPTOR_ONLY_META_KEYS.has(normKey(k))
  );
}

function pickFieldQuestionAndAnswer(entry: Record<string, any>): {
  question: string;
  answerVal: any;
  matchedValKey: string;
  extraMeaningfulKeys: string[];
  isOptional?: boolean;
} {
  const rawQ =
    entry.fieldLabel ??
    entry.question ??
    entry.topic ??
    entry.label ??
    entry.rawLabel ??
    entry.title ??
    entry.heading ??
    entry.term ??
    entry.name ??
    entry.key ??
    '';

  const matchedValKey =
    VALUE_KEYS_ORDER.find((vk) => vk in entry && entry[vk] !== undefined) || 'value';

  const extraMeaningfulKeys = Object.keys(entry).filter((ek) => {
    if (ek === matchedValKey) return false;
    const nk = normKey(ek);
    if (DESCRIPTOR_ONLY_META_KEYS.has(nk) || SYSTEM_TRANSPORT_KEYS.has(nk)) return false;
    return true;
  });

  return {
    question: String(rawQ),
    answerVal: entry[matchedValKey],
    matchedValKey,
    extraMeaningfulKeys,
    isOptional: detectIsOptional(entry)
  };
}

/**
 * Collects clean Q&A rows from any section/container while suppressing internal schema metadata
 * tags ONLY inside field/section descriptors and preserving 100% of user values, nested terms, and empty optional fields.
 */
function collectCleanQaItems(
  node: any,
  itemsOut: QaItem[],
  prefixLabel: string,
  sectionPrefix: string,
  depth = 0
): void {
  const pushRow = (rawKey: string, rawQuestion: string, rawAnswer: any, isOptional?: boolean) => {
    if (isEncryptedStringValue(rawAnswer)) return;
    itemsOut.push({
      id: `${sectionPrefix}_item_${itemsOut.length + 1}`,
      key: rawKey || undefined,
      question: rawQuestion,
      answer: scalarToVerbatimString(rawAnswer),
      ...(isOptional !== undefined ? { isOptional } : {})
    });
  };

  const parsed = tryParseJson(node);
  if (parsed === null || parsed === undefined || typeof parsed !== 'object') {
    if (prefixLabel) {
      pushRow(prefixLabel, prefixLabel, parsed);
    }
    return;
  }

  if (Array.isArray(parsed)) {
    parsed.forEach((entry, idx) => {
      const parsedEntry = tryParseJson(entry);
      if (parsedEntry === null || parsedEntry === undefined || typeof parsedEntry !== 'object') {
        const label = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
        pushRow(label, label, parsedEntry);
        return;
      }

      if (Array.isArray(parsedEntry)) {
        const subPrefix = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
        collectCleanQaItems(parsedEntry, itemsOut, subPrefix, sectionPrefix, depth + 1);
        return;
      }

      if (hasNestedContentContainer(parsedEntry)) {
        const innerHeading =
          parsedEntry.sectionTitle ??
          parsedEntry.title ??
          parsedEntry.heading ??
          parsedEntry.sectionName ??
          parsedEntry.stepName ??
          parsedEntry.name ??
          (prefixLabel ? `${prefixLabel} [${idx + 1}]` : '');
        const headingStr = String(innerHeading || '');
        const nextPrefix =
          prefixLabel && headingStr && normKey(prefixLabel) !== normKey(headingStr)
            ? `${prefixLabel} — ${headingStr}`
            : headingStr || prefixLabel;

        // Walk ALL nested containers and sibling user fields inside this group (never early-return after .fields!)
        const handledContainerKeys = new Set<string>();
        for (const [ck, rawCv] of Object.entries(parsedEntry)) {
          const nck = normKey(ck);
          if (!NESTED_CONTAINER_ARRAY_OR_MAP_KEYS.has(nck)) continue;
          const cv = tryParseJson(rawCv);
          if (cv !== null && typeof cv === 'object') {
            handledContainerKeys.add(ck);
            const containerPrefix =
              ['terms', 'mainterms', 'clauses', 'termsresponses', 'acceptedterms', 'declarations', 'checkboxresponses', 'declarationresponses', 'termsanddeclarations'].includes(nck)
                ? (nextPrefix || ck)
                : nextPrefix;
            collectCleanQaItems(cv, itemsOut, containerPrefix, sectionPrefix, depth + 1);
          }
        }

        // Collect any remaining non-header, non-container sibling fields on parsedEntry
        for (const [sk, rawSv] of Object.entries(parsedEntry)) {
          if (handledContainerKeys.has(sk)) continue;
          const nsk = normKey(sk);
          if (ENCRYPTED_KEY_RE.test(sk) || SYSTEM_TRANSPORT_KEYS.has(nsk)) continue;
          if (SECTION_HEADER_META_KEYS.has(nsk) || STRICT_BUILDER_META_KEYS.has(nsk)) continue;
          if (nsk === 'rawproof') continue;
          const sv = tryParseJson(rawSv);
          const sibLabel = nextPrefix ? `${nextPrefix} — ${sk}` : sk;
          if (sv !== null && typeof sv === 'object') {
            collectCleanQaItems(sv, itemsOut, sibLabel, sectionPrefix, depth + 1);
          } else {
            pushRow(sk, sibLabel, sv);
          }
        }
        return;
      }

      if (isFieldDescriptorObject(parsedEntry)) {
        const { question, answerVal, extraMeaningfulKeys, isOptional } =
          pickFieldQuestionAndAnswer(parsedEntry);
        const parsedVal = tryParseJson(answerVal);
        const fullQ = prefixLabel && depth > 0 && question
          ? (normKey(prefixLabel) === normKey(question) ? question : `${prefixLabel} — ${question}`)
          : (question || prefixLabel || `Item ${idx + 1}`);

        if (parsedVal !== null && typeof parsedVal === 'object') {
          collectCleanQaItems(parsedVal, itemsOut, fullQ, sectionPrefix, depth + 1);
        } else {
          pushRow(
            String(parsedEntry.key || parsedEntry.name || question || fullQ),
            fullQ,
            parsedVal,
            isOptional
          );
        }

        for (const ek of extraMeaningfulKeys) {
          const ev = tryParseJson(parsedEntry[ek]);
          const extraLabel = `${fullQ} (${ek})`;
          if (ev !== null && typeof ev === 'object') {
            collectCleanQaItems(ev, itemsOut, extraLabel, sectionPrefix, depth + 1);
          } else {
            pushRow(ek, extraLabel, ev);
          }
        }
        return;
      }

      if (isPureFieldValueWrapper(parsedEntry)) {
        const { question, answerVal, extraMeaningfulKeys, isOptional } =
          pickFieldQuestionAndAnswer(parsedEntry);
        const label = question || (prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`);
        const parsedVal = tryParseJson(answerVal);
        if (parsedVal !== null && typeof parsedVal === 'object') {
          collectCleanQaItems(parsedVal, itemsOut, label, sectionPrefix, depth + 1);
        } else {
          pushRow(label, label, parsedVal, isOptional);
        }
        for (const ek of extraMeaningfulKeys) {
          const ev = tryParseJson(parsedEntry[ek]);
          if (ev !== null && typeof ev === 'object') {
            collectCleanQaItems(ev, itemsOut, `${label} (${ek})`, sectionPrefix, depth + 1);
          } else {
            pushRow(ek, `${label} (${ek})`, ev);
          }
        }
        return;
      }

      const itemLabel = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
      collectCleanQaItems(parsedEntry, itemsOut, itemLabel, sectionPrefix, depth + 1);
    });
    return;
  }

  // Plain object: unwrap ONLY if it is a pure scalar descriptor / wrapper (no nested containers!)
  if (isFieldDescriptorObject(parsed) || isPureFieldValueWrapper(parsed)) {
    const { question, answerVal, extraMeaningfulKeys, isOptional } = pickFieldQuestionAndAnswer(parsed);
    const effectiveQ = question || prefixLabel;
    const parsedA = tryParseJson(answerVal);
    if (parsedA !== null && typeof parsedA === 'object') {
      collectCleanQaItems(parsedA, itemsOut, effectiveQ, sectionPrefix, depth + 1);
    } else if (effectiveQ) {
      pushRow(String(parsed.key || parsed.name || effectiveQ), effectiveQ, parsedA, isOptional);
    }
    for (const ek of extraMeaningfulKeys) {
      const ev = tryParseJson(parsed[ek]);
      const extraLabel = effectiveQ ? `${effectiveQ} (${ek})` : ek;
      if (ev !== null && typeof ev === 'object') {
        collectCleanQaItems(ev, itemsOut, extraLabel, sectionPrefix, depth + 1);
      } else {
        pushRow(ek, extraLabel, ev);
      }
    }
    return;
  }

  // Regular plain key-value object or section object: iterate ALL keys cleanly
  const entries = Object.entries(parsed);
  for (const [k, rawV] of entries) {
    const nk = normKey(k);
    if (ENCRYPTED_KEY_RE.test(k) || SYSTEM_TRANSPORT_KEYS.has(nk) || STRICT_BUILDER_META_KEYS.has(nk)) {
      continue;
    }
    if (depth === 0 && SECTION_HEADER_META_KEYS.has(nk) && (rawV === null || typeof rawV !== 'object')) {
      continue;
    }
    // Suppress redundant `rawProof` inside `consentProof` when parent already holds all proof fields
    if (nk === 'rawproof' && typeof rawV === 'object' && rawV !== null) {
      continue;
    }

    const v = tryParseJson(rawV);

    if (
      depth === 0 &&
      (NESTED_CONTAINER_ARRAY_OR_MAP_KEYS.has(nk) || ['answers', 'data', 'values', 'details'].includes(nk)) &&
      v !== null &&
      typeof v === 'object'
    ) {
      // Unwrap section's direct content keys cleanly without forcing redundant prefix at section top-level,
      // while keeping distinct sub-label for named sub-blocks like `clauses` or `terms` if sibling fields exist
      collectCleanQaItems(v, itemsOut, prefixLabel, sectionPrefix, depth + 1);
      continue;
    }

    if (v !== null && typeof v === 'object') {
      if (isPureFieldValueWrapper(v) || isFieldDescriptorObject(v)) {
        const { question, answerVal, extraMeaningfulKeys, isOptional } = pickFieldQuestionAndAnswer(v as Record<string, any>);
        const innerLabel = question || k;
        const fullLabel = prefixLabel ? `${prefixLabel} — ${innerLabel}` : innerLabel;
        const parsedInner = tryParseJson(answerVal);
        if (parsedInner !== null && typeof parsedInner === 'object') {
          collectCleanQaItems(parsedInner, itemsOut, fullLabel, sectionPrefix, depth + 1);
        } else {
          pushRow(k, fullLabel, parsedInner, isOptional);
        }
        for (const ek of extraMeaningfulKeys) {
          const ev = tryParseJson((v as Record<string, any>)[ek]);
          const extraLabel = `${fullLabel} (${ek})`;
          if (ev !== null && typeof ev === 'object') {
            collectCleanQaItems(ev, itemsOut, extraLabel, sectionPrefix, depth + 1);
          } else {
            pushRow(ek, extraLabel, ev);
          }
        }
        continue;
      }

      const fullLabel = prefixLabel ? `${prefixLabel} — ${k}` : k;
      collectCleanQaItems(v, itemsOut, fullLabel, sectionPrefix, depth + 1);
    } else {
      const fullLabel = prefixLabel ? `${prefixLabel} — ${k}` : k;
      pushRow(k, fullLabel, v);
    }
  }
}

function isSectionArray(arr: any[]): boolean {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return arr.some(
    (item) =>
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      ('fields' in item ||
        'rows' in item ||
        'items' in item ||
        'inputs' in item ||
        'qa' in item ||
        'questions' in item ||
        'entries' in item ||
        'terms' in item ||
        'mainTerms' in item ||
        'clauses' in item ||
        'termsResponses' in item ||
        'declarations' in item ||
        'checkboxes' in item ||
        'answers' in item ||
        'data' in item ||
        'values' in item ||
        'sectionTitle' in item ||
        'sectionName' in item ||
        'stepName' in item ||
        (!isFieldDescriptorObject(item) && ('title' in item || 'heading' in item)))
  );
}

function extractSectionsFromSource(order: Order): QaDocument {
  const src = getRawAsIsSource(order);
  const resolvedTitle = String(
    src.formName ||
      src.documentTitle ||
      src.serviceTitle ||
      src.serviceName ||
      order.formName ||
      order.legalData?.documentTitle ||
      order.registrationData?.serviceTitle ||
      ''
  );

  const sections: QaSection[] = [];
  // Track non-empty `question::answer` pairs globally across parallel mirrors (Sections vs Blocks vs formData vs legalData)
  const seenNonEmptyPairs = new Set<string>();
  // Track `(sectionTitleNorm::questionNorm)` so identical empty optional fields in DIFFERENT sections NEVER collide!
  const seenSectionQuestionKeys = new Set<string>();
  let hasPrimarySection = false;

  const proofItems: QaItem[] = [];
  const proofSeen = new Set<string>();

  const pushProofItems = (container: any, prefix = '') => {
    const temp: QaItem[] = [];
    collectCleanQaItems(container, temp, prefix, 'proof', 0);
    for (const it of temp) {
      const sig = `${normKey(it.question)}::${it.answer.trim()}`;
      if (proofSeen.has(sig)) continue;
      proofSeen.add(sig);
      proofItems.push({
        ...it,
        id: `proof_item_${proofItems.length + 1}`
      });
    }
  };

  const addSection = (
    title: string,
    container: any,
    mode: 'primary' | 'secondary'
  ) => {
    if (container === undefined || container === null) return;
    if (isProofTitle(title)) {
      pushProofItems(container);
      return;
    }

    const secId = `section_${sections.length + 1}`;
    const rawItems: QaItem[] = [];
    collectCleanQaItems(container, rawItems, '', secId, 0);

    const normTitle = normKey(title);
    const finalItems: QaItem[] = [];

    for (const item of rawItems) {
      const qNorm = normKey(item.question);
      const ansTrim = String(item.answer ?? '').trim();
      const secQSig = `${normTitle}::${qNorm}`;
      const nonEmptySig = `${qNorm}::${ansTrim}`;

      // Within the exact same section title, prevent adding the exact same question+answer twice
      if (seenSectionQuestionKeys.has(`${secQSig}::${ansTrim}`)) {
        continue;
      }

      if (mode === 'secondary') {
        if (ansTrim !== '' && seenNonEmptyPairs.has(nonEmptySig)) {
          continue;
        }
        if (seenSectionQuestionKeys.has(secQSig)) {
          continue;
        }
      }

      seenSectionQuestionKeys.add(secQSig);
      seenSectionQuestionKeys.add(`${secQSig}::${ansTrim}`);
      if (ansTrim !== '') {
        seenNonEmptyPairs.add(nonEmptySig);
      }

      finalItems.push({
        ...item,
        id: `${secId}_item_${finalItems.length + 1}`
      });
    }

    if (finalItems.length > 0) {
      sections.push({
        id: secId,
        title: title || `Section ${sections.length + 1}`,
        items: finalItems
      });
      if (mode === 'primary') hasPrimarySection = true;
    }
  };

  const processSectionContainer = (
    container: any,
    fallbackTitle: string,
    preferredMode: 'primary' | 'secondary'
  ) => {
    const parsed = tryParseJson(container);
    if (!parsed || typeof parsed !== 'object') return;

    if (Array.isArray(parsed)) {
      if (isSectionArray(parsed)) {
        parsed.forEach((secObj: any, idx: number) => {
          if (!secObj || typeof secObj !== 'object') return;
          const title = String(
            secObj.sectionTitle ??
              secObj.title ??
              secObj.heading ??
              secObj.sectionName ??
              secObj.stepName ??
              secObj.name ??
              `${fallbackTitle} ${idx + 1}`
          );
          if (isProofTitle(title)) {
            pushProofItems(secObj);
          } else {
            addSection(title, secObj, preferredMode);
          }
        });
      } else if (parsed.length > 0) {
        addSection(fallbackTitle, parsed, preferredMode);
      }
      return;
    }

    // Object container: check if it wraps `sections`/`Sections`/`Steps`/`structuredBlocks`/`Blocks`
    const subKeysHandled = new Set<string>();
    const innerSections =
      (Array.isArray((parsed as any).sections) && (parsed as any).sections) ||
      (Array.isArray((parsed as any).Sections) && (parsed as any).Sections) ||
      (Array.isArray((parsed as any).Steps) && (parsed as any).Steps) ||
      (Array.isArray((parsed as any).steps) && (parsed as any).steps) ||
      (Array.isArray((parsed as any).structuredBlocks) && (parsed as any).structuredBlocks) ||
      null;

    if (innerSections) {
      for (const k of ['sections', 'Sections', 'Steps', 'steps', 'structuredBlocks']) {
        if (k in parsed) subKeysHandled.add(k);
      }
      processSectionContainer(innerSections, fallbackTitle, preferredMode);
    }

    const innerBlocks =
      ((parsed as any).Blocks && typeof (parsed as any).Blocks === 'object' && !Array.isArray((parsed as any).Blocks) ? (parsed as any).Blocks : null) ||
      ((parsed as any).blocks && typeof (parsed as any).blocks === 'object' && !Array.isArray((parsed as any).blocks) ? (parsed as any).blocks : null);

    if (innerBlocks) {
      for (const k of ['Blocks', 'blocks']) {
        if (k in parsed) subKeysHandled.add(k);
      }
      for (const [blkKey, blkVal] of Object.entries(innerBlocks)) {
        if (isProofTitle(blkKey)) {
          pushProofItems(blkVal);
          continue;
        }
        const parsedBlk = tryParseJson(blkVal);
        if (Array.isArray(parsedBlk) && isSectionArray(parsedBlk)) {
          processSectionContainer(parsedBlk, blkKey, innerSections ? 'secondary' : preferredMode);
        } else {
          const blkTitle =
            (parsedBlk &&
              typeof parsedBlk === 'object' &&
              !Array.isArray(parsedBlk) &&
              ((parsedBlk as any).sectionTitle ??
                (parsedBlk as any).title ??
                (parsedBlk as any).heading ??
                (parsedBlk as any).sectionName)) ||
            blkKey;
          addSection(String(blkTitle), parsedBlk, innerSections ? 'secondary' : preferredMode);
        }
      }
    }

    // Process remaining keys on `parsed` (e.g. `Main Terms`, `terms`, `clauses`, `party1`, or full plain section)
    if (subKeysHandled.size > 0) {
      const remainder: Record<string, any> = {};
      for (const [rk, rv] of Object.entries(parsed)) {
        if (subKeysHandled.has(rk)) continue;
        const nrk = normKey(rk);
        if (ENCRYPTED_KEY_RE.test(rk) || SYSTEM_TRANSPORT_KEYS.has(nrk) || ROOT_ENVELOPE_SKIP_KEYS.has(nrk)) continue;
        if (SECTION_HEADER_META_KEYS.has(nrk) && (rv === null || typeof rv !== 'object')) continue;
        remainder[rk] = rv;
      }
      if (Object.keys(remainder).length > 0) {
        addSection(`${fallbackTitle} Details`, remainder, 'secondary');
      }
    } else {
      const objTitle =
        (parsed as any).sectionTitle ??
        (parsed as any).title ??
        (parsed as any).heading ??
        (parsed as any).sectionName ??
        fallbackTitle;
      addSection(String(objTitle), parsed, preferredMode);
    }
  };

  // 1. Walk `documentSections` / `document_sections` (supporting BOTH Object and Array!)
  const docSectionsRaw = tryParseJson(src.documentSections ?? src.document_sections);
  if (docSectionsRaw && typeof docSectionsRaw === 'object') {
    if (Array.isArray(docSectionsRaw)) {
      docSectionsRaw.forEach((dsEntry: any, idx: number) => {
        if (!dsEntry || typeof dsEntry !== 'object') return;
        const dsTitle = String(
          dsEntry.sectionTitle ??
            dsEntry.title ??
            dsEntry.heading ??
            dsEntry.section ??
            dsEntry.name ??
            `Document Section ${idx + 1}`
        );
        if (isProofTitle(dsTitle)) {
          pushProofItems(dsEntry);
        } else {
          processSectionContainer(dsEntry, dsTitle, 'primary');
        }
      });
    } else {
      for (const [dsKey, dsVal] of Object.entries(docSectionsRaw)) {
        if (isProofTitle(dsKey)) {
          pushProofItems(dsVal);
          continue;
        }
        const parsedDs = tryParseJson(dsVal);
        if (parsedDs && typeof parsedDs === 'object') {
          processSectionContainer(parsedDs, dsKey, 'primary');
        } else if (parsedDs !== undefined && parsedDs !== null) {
          addSection('Document Details', { [dsKey]: parsedDs }, 'primary');
        }
      }
    }
  }

  // 2. Walk top-level structured Section arrays (`sections`, `Sections`, `Steps`, `steps`, `structuredBlocks`)
  //    Never skip them blindly even when `documentSections` also exists — `secondary` dedupe eliminates exact mirrors while keeping anything unique!
  for (const secKey of ['sections', 'Sections', 'Steps', 'steps', 'structuredBlocks']) {
    const val = tryParseJson((src as any)[secKey]);
    if (Array.isArray(val) && val.length > 0) {
      processSectionContainer(val, secKey, hasPrimarySection ? 'secondary' : 'primary');
    }
  }

  // 3. ALWAYS walk `Blocks` / `blocks` too (never skip via `else if` — this preserves `block4_terms_authority_and_inputs` / `Main Terms` when `Sections` lacks it!)
  for (const blkContainerKey of ['Blocks', 'blocks']) {
    const blkMap = tryParseJson((src as any)[blkContainerKey]);
    if (blkMap && typeof blkMap === 'object' && !Array.isArray(blkMap)) {
      for (const [blkKey, blkVal] of Object.entries(blkMap)) {
        if (isProofTitle(blkKey)) {
          pushProofItems(blkVal);
          continue;
        }
        const parsedBlk = tryParseJson(blkVal);
        if (Array.isArray(parsedBlk) && isSectionArray(parsedBlk)) {
          processSectionContainer(parsedBlk, blkKey, hasPrimarySection ? 'secondary' : 'primary');
        } else {
          const blkTitle =
            (parsedBlk &&
              typeof parsedBlk === 'object' &&
              !Array.isArray(parsedBlk) &&
              ((parsedBlk as any).sectionTitle ??
                (parsedBlk as any).title ??
                (parsedBlk as any).heading ??
                (parsedBlk as any).sectionName)) ||
            blkKey;
          addSection(String(blkTitle), parsedBlk, hasPrimarySection ? 'secondary' : 'primary');
        }
      }
    }
  }

  // 4. Explicit Terms / Clauses / Declarations containers at root (always inspected in secondary mode)
  const termsContainerKeys: Array<[string, string]> = [
    ['Main Terms', 'Main Terms'],
    ['mainTerms', 'Main Terms'],
    ['main_terms', 'Main Terms'],
    ['terms', 'Main Terms & Conditions'],
    ['termsResponses', 'Main Terms Responses'],
    ['termsAndDeclarations', 'Terms & Declarations'],
    ['clauses', 'Clauses & Terms'],
    ['declarations', 'Declarations'],
    ['customClauses', 'Custom Clauses'],
    ['selectedTerms', 'Selected Terms']
  ];
  const handledRootKeys = new Set([
    'documentsections',
    'sections',
    'steps',
    'structuredblocks',
    'blocks',
    ...termsContainerKeys.map(([k]) => normKey(k))
  ]);

  for (const [tk, label] of termsContainerKeys) {
    if (tk in src && (src as any)[tk] !== undefined && (src as any)[tk] !== null) {
      const tv = tryParseJson((src as any)[tk]);
      if (tv !== null && typeof tv === 'object') {
        addSection(label, tv, hasPrimarySection ? 'secondary' : 'primary');
      } else {
        addSection(label, { [tk]: tv }, hasPrimarySection ? 'secondary' : 'primary');
      }
    }
  }

  // 5. Flat form maps (`formData`, `fields`, `answers`, `extraFields`, `customFields`, `submittedInputs`)
  const secondaryFlatKeys = [
    'formData',
    'fields',
    'answers',
    'extraFields',
    'customFields',
    'submittedInputs'
  ];
  for (const sk of secondaryFlatKeys) {
    handledRootKeys.add(normKey(sk));
    const sv = tryParseJson((src as any)[sk]);
    if (sv && typeof sv === 'object') {
      addSection(
        sk === 'formData' ? 'Submitted Form Details' : sk,
        sv,
        hasPrimarySection ? 'secondary' : 'primary'
      );
    }
  }

  // 6. Walk ALL remaining object/array containers on `src` (including `legalData`, `registrationData`, `party1`, `party2`, `propertyDetails`, `witnesses`, `checkboxes` if form terms, etc.)
  for (const [k, rawV] of Object.entries(src)) {
    const nk = normKey(k);
    if (ENCRYPTED_KEY_RE.test(k) || SYSTEM_TRANSPORT_KEYS.has(nk) || ROOT_ENVELOPE_SKIP_KEYS.has(nk)) continue;
    if (PROOF_CONTAINER_KEYS.has(nk) || PROOF_SCALAR_KEYS.has(nk)) continue;
    if (handledRootKeys.has(nk)) continue;

    const v = tryParseJson(rawV);
    if (v !== null && typeof v === 'object') {
      // Distinguish proof checkboxes `{ checkbox1..5, allAccepted }` from regular form term checkboxes
      if (nk === 'checkboxes' && !Array.isArray(v)) {
        const boxKeys = Object.keys(v).map(normKey);
        if (boxKeys.some((bk) => /^checkbox[1-5]$|^cb[1-5]$|^allaccepted$/.test(bk))) {
          pushProofItems(v);
          continue;
        }
      }
      const heading =
        !Array.isArray(v) &&
        ((v as any).sectionTitle ?? (v as any).title ?? (v as any).heading ?? (v as any).sectionName)
          ? String(
              (v as any).sectionTitle ??
                (v as any).title ??
                (v as any).heading ??
                (v as any).sectionName
            )
          : (nk === 'legaldata'
              ? 'Legal Document Details'
              : nk === 'registrationdata'
                ? 'Registration Details'
                : k);
      addSection(heading, v, hasPrimarySection ? 'secondary' : 'primary');
    }
  }

  // Ensure any unique fields from `order.legalData` / `order.registrationData` (if populated by DB columns outside `src`) are also preserved
  if (order.legalData && typeof order.legalData === 'object') {
    addSection('Legal Document Details', stripEncryptedGarbageClient(order.legalData), 'secondary');
  }
  if (order.registrationData && typeof order.registrationData === 'object') {
    addSection('Registration Details', stripEncryptedGarbageClient(order.registrationData), 'secondary');
  }

  // 7. Collect any unique root scalar user inputs not already shown in sections (including clientPhone, clientEmail, state, stampDutyPaidBy, etc.)
  const rootScalarItems: QaItem[] = [];
  for (const [k, rawV] of Object.entries(src)) {
    const nk = normKey(k);
    if (
      ENCRYPTED_KEY_RE.test(k) ||
      SYSTEM_TRANSPORT_KEYS.has(nk) ||
      ROOT_ENVELOPE_SKIP_KEYS.has(nk) ||
      PROOF_SCALAR_KEYS.has(nk) ||
      STRICT_BUILDER_META_KEYS.has(nk)
    ) {
      continue;
    }
    const v = tryParseJson(rawV);
    if (v !== null && typeof v === 'object') continue;
    const ansStr = scalarToVerbatimString(v);
    const sig = `${nk}::${ansStr.trim()}`;
    if (ansStr.trim() !== '' && seenNonEmptyPairs.has(sig)) continue;
    if (seenSectionQuestionKeys.has(`additionaldetails::${nk}`)) continue;
    seenSectionQuestionKeys.add(`additionaldetails::${nk}`);
    if (ansStr.trim() !== '') seenNonEmptyPairs.add(sig);
    rootScalarItems.push({
      id: `root_item_${rootScalarItems.length + 1}`,
      key: k,
      question: k,
      answer: ansStr
    });
  }
  if (rootScalarItems.length > 0) {
    sections.push({
      id: `section_${sections.length + 1}`,
      title: 'Additional Submitted Details',
      items: rootScalarItems
    });
  }

  // 8. Extract Real Proof / Consent / Timestamps cleanly (once, without duplicate rawProof)
  for (const [k, rawV] of Object.entries(src)) {
    const nk = normKey(k);
    if (PROOF_CONTAINER_KEYS.has(nk) && rawV && typeof rawV === 'object') {
      if (nk === 'part2') {
        const obj = tryParseJson(rawV);
        const isProofPart2 =
          obj &&
          typeof obj === 'object' &&
          ('checkboxes' in obj ||
            'consentId' in obj ||
            'draftReferenceId' in obj ||
            'checkbox1' in obj);
        if (isProofPart2) {
          pushProofItems(obj);
        } else {
          addSection('Part 2', obj, 'secondary');
        }
      } else {
        pushProofItems(tryParseJson(rawV));
      }
    } else if (PROOF_SCALAR_KEYS.has(nk) && (rawV === null || typeof rawV !== 'object')) {
      const valStr = scalarToVerbatimString(rawV);
      const sig = `${nk}::${valStr.trim()}`;
      if (!proofSeen.has(sig)) {
        proofSeen.add(sig);
        proofItems.push({
          id: `proof_item_${proofItems.length + 1}`,
          key: k,
          question: k,
          answer: valStr
        });
      }
    }
  }

  if (proofItems.length > 0) {
    sections.push({
      id: `section_${sections.length + 1}`,
      title: 'Consent Proof & Timestamps',
      items: proofItems
    });
  }

  return {
    title: resolvedTitle,
    sections,
    extractorVersion: 2
  };
}

/**
 * Extracts clean, deduplicated Form Questions & Answers (filled + optional + Main Terms),
 * plus real Proof / Consent / Timestamp records, with ZERO encrypted cipher strings
 * and ZERO internal metadata noise.
 */
export function extractOrderQaDocument(order: Order): QaDocument {
  if (!order) {
    return { title: '', sections: [] };
  }

  const raw =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient(order.rawPayload as Record<string, any>)
      : {};

  // If admin explicitly edited and saved Q&A on Website 2 with the v2 extractor, honor the saved snapshot directly
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    const savedDoc: QaDocument = {
      title: String(raw.qaDocument.title ?? order.formName ?? ''),
      extractorVersion: Number(raw.qaDocument.extractorVersion || 0) || undefined,
      sections: raw.qaDocument.sections.map((sec: any, sIdx: number) => ({
        id: String(sec.id || `section_${sIdx + 1}`),
        title: String(sec.title ?? ''),
        items: Array.isArray(sec.items)
          ? sec.items
              .filter((it: any) => !isEncryptedStringValue(it?.answer))
              .map((it: any, iIdx: number) => ({
                id: String(it.id || `section_${sIdx + 1}_item_${iIdx + 1}`),
                key: it.key !== undefined ? String(it.key) : undefined,
                question: String(it.question ?? ''),
                answer: String(it.answer ?? ''),
                ...(typeof it.isOptional === 'boolean' ? { isOptional: it.isOptional } : {})
              }))
          : []
      }))
    };

    if ((savedDoc.extractorVersion || 0) >= 2) {
      return savedDoc;
    }

    // Legacy pre-v2 saved qaDocument: preserve saved edits AND recover any sections/items missing from the old extractor (e.g. Main Terms)
    const freshDoc = extractSectionsFromSource(order);
    const savedTitleSet = new Set(savedDoc.sections.map((s) => normKey(s.title)));
    const savedPairsSet = new Set<string>();
    for (const s of savedDoc.sections) {
      for (const it of s.items) {
        const a = String(it.answer ?? '').trim();
        if (a !== '') savedPairsSet.add(`${normKey(it.question)}::${a}`);
      }
    }

    const mergedSections = [...savedDoc.sections];
    for (const fSec of freshDoc.sections) {
      const fNorm = normKey(fSec.title);
      if (!savedTitleSet.has(fNorm)) {
        const novelItems = fSec.items.filter((it) => {
          const a = String(it.answer ?? '').trim();
          return a === '' || !savedPairsSet.has(`${normKey(it.question)}::${a}`);
        });
        if (novelItems.length > 0) {
          mergedSections.push({
            ...fSec,
            id: `section_${mergedSections.length + 1}`,
            items: novelItems
          });
        }
      }
    }

    return {
      title: savedDoc.title || freshDoc.title,
      sections: mergedSections
    };
  }

  return extractSectionsFromSource(order);
}

/**
 * Applies admin edits cleanly back into an Order while preserving untouched originalReceivedPayload.
 */
export function applyQaEditsToOrder(order: Order, qaDoc: QaDocument): Order {
  const existingRaw =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient({ ...order.rawPayload })
      : {};

  if (!existingRaw.originalReceivedPayload) {
    existingRaw.originalReceivedPayload = getRawAsIsSource(order);
  }

  const normalizedSections: QaSection[] = qaDoc.sections.map((sec, sIdx) => ({
    id: sec.id || `section_${sIdx + 1}`,
    title: String(sec.title ?? ''),
    items: sec.items.map((it, iIdx) => ({
      id: it.id || `section_${sIdx + 1}_item_${iIdx + 1}`,
      ...(it.key !== undefined ? { key: it.key } : {}),
      question: String(it.question ?? ''),
      answer: String(it.answer ?? ''),
      ...(typeof it.isOptional === 'boolean' ? { isOptional: it.isOptional } : {})
    }))
  }));

  const normalizedDoc: QaDocument = {
    title: String(qaDoc.title ?? order.formName ?? ''),
    extractorVersion: 2,
    sections: normalizedSections
  };

  existingRaw.qaDocument = normalizedDoc;

  return {
    ...order,
    formName: normalizedDoc.title || order.formName,
    rawPayload: existingRaw,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Returns clean verbatim Website 1 payload (never contains encrypted cipher strings)
 * for display inside Profile -> Direct Data.
 */
export function getDirectDataSource(order: Order): any {
  return getRawAsIsSource(order);
}

/**
 * Formats decrypted payload cleanly line-by-line & paragraph-by-paragraph for Direct Data,
 * filtering ONLY encrypted strings & strict internal descriptor/schema tags
 * while preserving 100% of user inputs, Main Terms, and real proof/consent/timestamp info.
 */
export function buildDirectDataLines(source: any): DirectDataLine[] {
  const cleanSource = stripEncryptedGarbageClient(source);
  const lines: DirectDataLine[] = [];

  const toVerbatimDisplay = (val: any): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean' || typeof val === 'number') return String(val);
    return String(val);
  };

  const emitPairOrParagraph = (label: string, val: any, depth: number) => {
    if (isEncryptedStringValue(val)) return;
    const str = toVerbatimDisplay(val);
    if (str.includes('\n') || str.length > 120) {
      lines.push({ type: 'heading', text: label, depth });
      lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
    } else {
      lines.push({ type: 'pair', label, text: str, depth });
    }
  };

  const walk = (node: any, depth = 0, labelHint?: string) => {
    const parsedNode = tryParseJson(node);

    if (parsedNode === null || parsedNode === undefined) {
      if (labelHint) {
        lines.push({ type: 'pair', label: labelHint, text: '', depth });
      }
      return;
    }

    if (typeof parsedNode === 'string' || typeof parsedNode === 'number' || typeof parsedNode === 'boolean') {
      if (isEncryptedStringValue(parsedNode)) return;
      const str = toVerbatimDisplay(parsedNode);
      if (labelHint) {
        emitPairOrParagraph(labelHint, str, depth);
      } else {
        lines.push({ type: 'paragraph', text: str, depth });
      }
      return;
    }

    if (Array.isArray(parsedNode)) {
      if (labelHint) {
        lines.push({ type: 'heading', text: labelHint, depth });
      }
      if (parsedNode.length === 0) return;

      parsedNode.forEach((rawItem, idx) => {
        const item = tryParseJson(rawItem);
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          if (isFieldDescriptorObject(item) || isPureFieldValueWrapper(item)) {
            const { question, answerVal, extraMeaningfulKeys } = pickFieldQuestionAndAnswer(item);
            const effQ = question || `Item ${idx + 1}`;
            const parsedAns = tryParseJson(answerVal);
            if (parsedAns === null || typeof parsedAns !== 'object') {
              emitPairOrParagraph(effQ, parsedAns, depth + (labelHint ? 1 : 0));
            } else {
              walk(parsedAns, depth + (labelHint ? 1 : 0), effQ);
            }
            for (const ek of extraMeaningfulKeys) {
              walk(item[ek], depth + (labelHint ? 1 : 0), `${effQ} (${ek})`);
            }
            return;
          }

          const itemHeading =
            item.sectionTitle ??
            item.title ??
            item.heading ??
            item.sectionName ??
            item.stepName ??
            item.name ??
            '';
          if (itemHeading) {
            lines.push({
              type: 'heading',
              text: String(itemHeading),
              depth: depth + (labelHint ? 1 : 0)
            });
          } else if (!hasNestedContentContainer(item)) {
            lines.push({
              type: 'heading',
              text: `Item ${idx + 1}`,
              depth: depth + (labelHint ? 1 : 0)
            });
          }
          walk(item, depth + (labelHint ? 1 : 0), undefined);
        } else {
          walk(item, depth + (labelHint ? 1 : 0));
        }
      });
      return;
    }

    if (typeof parsedNode === 'object') {
      if (isFieldDescriptorObject(parsedNode) || isPureFieldValueWrapper(parsedNode)) {
        const { question, answerVal, extraMeaningfulKeys } = pickFieldQuestionAndAnswer(parsedNode as Record<string, any>);
        const effectiveLabel = question || labelHint || 'Value';
        const parsedA = tryParseJson(answerVal);
        if (parsedA !== null && typeof parsedA === 'object') {
          walk(parsedA, depth, effectiveLabel);
        } else {
          emitPairOrParagraph(effectiveLabel, parsedA, depth);
        }
        for (const ek of extraMeaningfulKeys) {
          walk((parsedNode as Record<string, any>)[ek], depth, `${effectiveLabel} (${ek})`);
        }
        return;
      }

      const entries = Object.entries(parsedNode);
      if (entries.length === 0) return;

      if (labelHint && depth > 0) {
        lines.push({ type: 'heading', text: labelHint, depth: depth - 1 });
      }

      const isSectionLikeObj = hasNestedContentContainer(parsedNode);

      for (const [k, rawV] of entries) {
        const nk = normKey(k);
        if (ENCRYPTED_KEY_RE.test(k) || SYSTEM_TRANSPORT_KEYS.has(nk) || STRICT_BUILDER_META_KEYS.has(nk)) continue;
        if (nk === 'rawproof') continue;

        const v = tryParseJson(rawV);
        if (v !== null && typeof v === 'object') {
          walk(v, depth + 1, k);
        } else {
          // Only skip redundant section header tags if this object is an explicit section wrapper (`fields`/`items`/etc.)
          if (isSectionLikeObj && SECTION_HEADER_META_KEYS.has(nk)) continue;
          emitPairOrParagraph(k, v, depth);
        }
      }
    }
  };

  walk(cleanSource, 0);
  return lines;
}

export function directDataLinesToPlainText(lines: DirectDataLine[]): string {
  return lines
    .map((line) => {
      const indent = '  '.repeat(Math.min(line.depth || 0, 3));
      if (line.type === 'heading') return `\n${indent}${line.text}`;
      if (line.type === 'pair') return `${indent}${line.label}: ${line.text}`;
      return `${indent}${line.text}`;
    })
    .join('\n')
    .trim();
}
