/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Clean, Verbatim Form Q&A and Proof/Consent/Timestamp Extractor
 * - Never displays encrypted cipher strings (encryptedPayload, U2FsdGVk..., iv:cipher:tag).
 * - Suppresses internal schema metadata tags (filled, status, optional, rawLabel, requirement, displayValue, etc.).
 * - Deduplicates repeated containers (sections vs Blocks vs structuredBlocks vs AI legalData).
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

// Internal form-builder/schema metadata tags that should NEVER appear as Q&A rows
const SCHEMA_META_KEYS = new Set([
  'fieldlabel',
  'rawlabel',
  'question',
  'topic',
  'label',
  'title',
  'name',
  'key',
  'id',
  'fieldid',
  'fieldkey',
  'type',
  'fieldtype',
  'inputtype',
  'required',
  'isrequired',
  'optional',
  'isoptional',
  'requirement',
  'filled',
  'isfilled',
  'status',
  'empty',
  'isempty',
  'displayvalue',
  'placeholder',
  'hint',
  'helptext',
  'order',
  'index',
  'step',
  'stepnumber',
  'pagenumber',
  'section',
  'sectionid',
  'sectiontitle',
  'sectionname',
  'heading',
  'subtitle',
  'blockid',
  'blockkey',
  'validation',
  'options',
  'availableoptions',
  'sourcepath',
  'fullwidth',
  'group'
]);

const SECTION_META_KEYS = new Set([
  'sectionTitle',
  'title',
  'heading',
  'sectionName',
  'stepName',
  'name',
  'subtitle',
  'pageNumber',
  'stepNumber',
  'sectionId',
  'blockId',
  'blockKey',
  'status',
  'filled',
  'optional',
  'requirement'
]);

// Website 2 transport, catalog, and system keys never meant for Q&A rows
const SYSTEM_OR_CATALOG_KEYS = new Set([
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
  'photo',
  'applicantphoto',
  'photos',
  'attachments',
  'files',
  'documents',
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

const HEADER_SUMMARY_ROOT_KEYS = new Set([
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
  'updatedat',
  'clientname',
  'customername',
  'clientphone',
  'clientemail',
  'state',
  'stampdutyvalue',
  'stampdutyamount',
  'stampdutypaidby'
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

/**
 * Returns the exact decrypted object from Website 1 with all encrypted cipher strings removed.
 */
export function getRawAsIsSource(order: Order): Record<string, any> {
  const raw =
    order?.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient(order.rawPayload as Record<string, any>)
      : null;

  if (raw?.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object') {
    return stripEncryptedGarbageClient(raw.originalReceivedPayload as Record<string, any>);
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
  const hasLabel =
    'fieldLabel' in obj ||
    'question' in obj ||
    'topic' in obj ||
    'label' in obj ||
    'rawLabel' in obj ||
    'title' in obj;
  const hasValue =
    'fieldValue' in obj ||
    'answer' in obj ||
    'value' in obj ||
    'selectedValue' in obj ||
    'response' in obj ||
    'content' in obj ||
    'text' in obj ||
    'checked' in obj ||
    'ticked' in obj ||
    'isChecked' in obj ||
    'agreed' in obj ||
    'displayValue' in obj;
  return Boolean(hasLabel && hasValue);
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
    entry.name ??
    entry.key ??
    '';

  const valueKeyPriority = [
    'fieldValue',
    'answer',
    'value',
    'selectedValue',
    'response',
    'content',
    'text',
    'checked',
    'ticked',
    'isChecked',
    'agreed',
    'displayValue'
  ];

  // Prefer actual value key; if fieldValue is "" and displayValue is placeholder, keep fieldValue
  const matchedValKey =
    valueKeyPriority.find((vk) => vk in entry && entry[vk] !== undefined) || 'value';

  const extraMeaningfulKeys = Object.keys(entry).filter((ek) => {
    if (ek === matchedValKey) return false;
    const nk = normKey(ek);
    if (SCHEMA_META_KEYS.has(nk) || SYSTEM_OR_CATALOG_KEYS.has(nk)) return false;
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
 * tags (filled, status, optional, rawLabel, requirement, displayValue) and preserving 100% of user values.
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

      const nestedContainer =
        parsedEntry.fields ||
        parsedEntry.rows ||
        parsedEntry.items ||
        parsedEntry.inputs ||
        parsedEntry.qa;

      if (Array.isArray(nestedContainer)) {
        const innerHeading =
          parsedEntry.sectionTitle ||
          parsedEntry.title ||
          parsedEntry.heading ||
          parsedEntry.sectionName ||
          parsedEntry.name ||
          (prefixLabel ? `${prefixLabel} [${idx + 1}]` : '');
        collectCleanQaItems(
          nestedContainer,
          itemsOut,
          String(innerHeading),
          sectionPrefix,
          depth + 1
        );
        return;
      }

      if (isFieldDescriptorObject(parsedEntry)) {
        const { question, answerVal, extraMeaningfulKeys, isOptional } =
          pickFieldQuestionAndAnswer(parsedEntry);
        const parsedVal = tryParseJson(answerVal);
        const fullQ = prefixLabel && depth > 0 ? `${prefixLabel} — ${question}` : question;

        if (parsedVal !== null && typeof parsedVal === 'object') {
          collectCleanQaItems(parsedVal, itemsOut, fullQ, sectionPrefix, depth + 1);
        } else {
          pushRow(
            String(parsedEntry.key || parsedEntry.name || question),
            fullQ,
            parsedVal,
            isOptional
          );
        }

        // Preserve genuine extra fields (like `checked` beside `text`, or `timestamp`)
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

      const itemLabel = prefixLabel ? `${prefixLabel} [${idx + 1}]` : `Item ${idx + 1}`;
      collectCleanQaItems(parsedEntry, itemsOut, itemLabel, sectionPrefix, depth + 1);
    });
    return;
  }

  // Plain object: unwrap descriptor object like { value: "Mohan", filled: true, optional: false, rawLabel: "Name" }
  if (isFieldDescriptorObject(parsed) && !Array.isArray(parsed.fields) && !Array.isArray(parsed.rows)) {
    const { question, answerVal, extraMeaningfulKeys, isOptional } = pickFieldQuestionAndAnswer(parsed);
    const effectiveQ = question || prefixLabel;
    const parsedA = tryParseJson(answerVal);
    if (parsedA !== null && typeof parsedA === 'object') {
      collectCleanQaItems(parsedA, itemsOut, effectiveQ, sectionPrefix, depth + 1);
    } else if (effectiveQ) {
      pushRow(String(parsed.key || effectiveQ), effectiveQ, parsedA, isOptional);
    }
    for (const ek of extraMeaningfulKeys) {
      const ev = tryParseJson(parsed[ek]);
      const extraLabel = `${effectiveQ} (${ek})`;
      if (ev !== null && typeof ev === 'object') {
        collectCleanQaItems(ev, itemsOut, extraLabel, sectionPrefix, depth + 1);
      } else {
        pushRow(ek, extraLabel, ev);
      }
    }
    return;
  }

  const entries = Object.entries(parsed);
  for (const [k, rawV] of entries) {
    const nk = normKey(k);
    if (ENCRYPTED_KEY_RE.test(k) || SYSTEM_OR_CATALOG_KEYS.has(nk)) continue;
    if (depth === 0 && (SECTION_META_KEYS.has(k) || SCHEMA_META_KEYS.has(nk)) && typeof rawV !== 'object') {
      continue;
    }
    // Suppress redundant `rawProof` inside `consentProof` if it repeats parent keys
    if (nk === 'rawproof' && typeof rawV === 'object' && rawV !== null) {
      continue;
    }

    if (
      depth === 0 &&
      ['fields', 'data', 'values', 'inputs', 'rows', 'details', 'answers', 'items', 'entries', 'qa'].includes(k) &&
      rawV !== null &&
      typeof rawV === 'object'
    ) {
      collectCleanQaItems(rawV, itemsOut, '', sectionPrefix, depth + 1);
      continue;
    }

    const v = tryParseJson(rawV);
    if (v !== null && typeof v === 'object') {
      // Unwrap `{ value: "...", optional: true, filled: false, status: "..." }` keyed by field name
      if (!Array.isArray(v) && ('value' in v || 'fieldValue' in v || 'answer' in v) && !Array.isArray((v as any).fields)) {
        const innerVal = (v as any).fieldValue ?? (v as any).answer ?? (v as any).value;
        const innerLabel = String((v as any).fieldLabel ?? (v as any).label ?? (v as any).rawLabel ?? k);
        const fullLabel = prefixLabel ? `${prefixLabel} — ${innerLabel}` : innerLabel;
        const parsedInner = tryParseJson(innerVal);
        if (parsedInner !== null && typeof parsedInner === 'object') {
          collectCleanQaItems(parsedInner, itemsOut, fullLabel, sectionPrefix, depth + 1);
        } else {
          pushRow(k, fullLabel, parsedInner, detectIsOptional(v as Record<string, any>));
        }
        continue;
      }

      const fullLabel = prefixLabel ? `${prefixLabel} — ${k}` : k;
      collectCleanQaItems(v, itemsOut, fullLabel, sectionPrefix, depth + 1);
    } else {
      if (SCHEMA_META_KEYS.has(nk)) continue;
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
        'sectionTitle' in item ||
        'sectionName' in item ||
        'stepName' in item)
  );
}

/**
 * Extracts clean, deduplicated Form Questions & Answers (filled + optional),
 * plus real Proof / Consent / Timestamp records, with ZERO encrypted cipher strings
 * and ZERO internal metadata noise (filled, status, optional, rawLabel, requirement, displayValue).
 */
export function extractOrderQaDocument(order: Order): QaDocument {
  if (!order) {
    return { title: '', sections: [] };
  }

  const raw =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient(order.rawPayload as Record<string, any>)
      : {};

  // If admin explicitly edited and saved Q&A on Website 2, return the saved Q&A document (sanitized)
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    return {
      title: String(raw.qaDocument.title ?? order.formName ?? ''),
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
  }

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
  const seenPairs = new Set<string>();

  const recordSection = (title: string, container: any, dedupeAgainstSeen = false) => {
    const secIdx = sections.length + 1;
    const secId = `section_${secIdx}`;
    const rawItems: QaItem[] = [];
    collectCleanQaItems(container, rawItems, '', secId, 0);

    const finalItems: QaItem[] = [];
    for (const item of rawItems) {
      const sig = `${normKey(item.question)}::${String(item.answer).trim()}`;
      if (dedupeAgainstSeen && seenPairs.has(sig)) continue;
      seenPairs.add(sig);
      finalItems.push(item);
    }

    if (finalItems.length > 0 || !dedupeAgainstSeen) {
      sections.push({
        id: secId,
        title,
        items: finalItems
      });
    }
  };

  // 1. Identify canonical primary form sections ONCE (never duplicate Sections + Blocks + structuredBlocks + legalData)
  const mainDocSec =
    src.documentSections && typeof src.documentSections === 'object'
      ? src.documentSections['Main Document'] ||
        src.documentSections.mainDocument ||
        src.documentSections.MainDocument
      : null;

  const primarySectionArray =
    (Array.isArray(mainDocSec?.sections) && isSectionArray(mainDocSec.sections) ? mainDocSec.sections : null) ||
    (Array.isArray(src.sections) && isSectionArray(src.sections) ? src.sections : null) ||
    (Array.isArray(src.Sections) && isSectionArray(src.Sections) ? src.Sections : null) ||
    (Array.isArray(src.Steps) && isSectionArray(src.Steps) ? src.Steps : null) ||
    (Array.isArray(src.steps) && isSectionArray(src.steps) ? src.steps : null) ||
    (Array.isArray(mainDocSec?.structuredBlocks) && isSectionArray(mainDocSec.structuredBlocks) ? mainDocSec.structuredBlocks : null) ||
    (Array.isArray(src.structuredBlocks) && isSectionArray(src.structuredBlocks) ? src.structuredBlocks : null);

  const primaryBlocksMap =
    (mainDocSec?.Blocks && typeof mainDocSec.Blocks === 'object' && !Array.isArray(mainDocSec.Blocks) ? mainDocSec.Blocks : null) ||
    (src.Blocks && typeof src.Blocks === 'object' && !Array.isArray(src.Blocks) ? src.Blocks : null) ||
    (src.blocks && typeof src.blocks === 'object' && !Array.isArray(src.blocks) ? src.blocks : null);

  let hasPrimaryFormStructure = false;

  if (primarySectionArray) {
    hasPrimaryFormStructure = true;
    primarySectionArray.forEach((secObj: any, idx: number) => {
      const title = String(
        secObj?.sectionTitle ??
          secObj?.title ??
          secObj?.heading ??
          secObj?.sectionName ??
          secObj?.stepName ??
          secObj?.name ??
          `Section ${idx + 1}`
      );
      if (PROOF_CONTAINER_KEYS.has(normKey(title))) return;
      recordSection(title, secObj, false);
    });
  } else if (primaryBlocksMap) {
    hasPrimaryFormStructure = true;
    for (const [blkKey, blkVal] of Object.entries(primaryBlocksMap)) {
      if (PROOF_CONTAINER_KEYS.has(normKey(blkKey))) continue;
      const parsedBlk = tryParseJson(blkVal);
      if (Array.isArray(parsedBlk) && isSectionArray(parsedBlk)) {
        parsedBlk.forEach((secObj: any, idx: number) => {
          const title = String(
            secObj?.sectionTitle ?? secObj?.title ?? secObj?.heading ?? secObj?.sectionName ?? `${blkKey} [${idx + 1}]`
          );
          recordSection(title, secObj, false);
        });
      } else {
        const title =
          (parsedBlk &&
            typeof parsedBlk === 'object' &&
            !Array.isArray(parsedBlk) &&
            ((parsedBlk as any).sectionTitle ??
              (parsedBlk as any).title ??
              (parsedBlk as any).heading ??
              (parsedBlk as any).sectionName)) ||
          blkKey;
        recordSection(String(title), parsedBlk, false);
      }
    }
  }

  // 2. If primary form sections existed, ONLY pull uniquely missing fields from secondary containers;
  //    if no primary form sections existed, pull from flat formData / fields / answers / legalData / registrationData
  const secondaryKeys = [
    'formData',
    'fields',
    'answers',
    'extraFields',
    'customFields',
    'submittedInputs'
  ];

  for (const sk of secondaryKeys) {
    if (src[sk] && typeof src[sk] === 'object') {
      hasPrimaryFormStructure = true;
      recordSection(
        sk === 'formData' ? 'Submitted Form Details' : sk,
        src[sk],
        true
      );
    }
  }

  // Fallback for direct user-filled nested objects not covered above (excluding system/duplicate/proof keys)
  for (const [k, rawV] of Object.entries(src)) {
    const nk = normKey(k);
    if (ENCRYPTED_KEY_RE.test(k) || SYSTEM_OR_CATALOG_KEYS.has(nk) || HEADER_SUMMARY_ROOT_KEYS.has(nk)) continue;
    if (PROOF_CONTAINER_KEYS.has(nk) || PROOF_SCALAR_KEYS.has(nk)) continue;
    if (
      [
        'sections',
        'steps',
        'structuredblocks',
        'blocks',
        'documentsections',
        'formdata',
        'fields',
        'answers',
        'extrafields',
        'customfields',
        'submittedinputs',
        'legaldata',
        'registrationdata'
      ].includes(nk)
    ) {
      continue;
    }

    const v = tryParseJson(rawV);
    if (v !== null && typeof v === 'object') {
      hasPrimaryFormStructure = true;
      const heading =
        !Array.isArray(v) &&
        ((v as any).sectionTitle ?? (v as any).title ?? (v as any).heading ?? (v as any).sectionName)
          ? String(
              (v as any).sectionTitle ??
                (v as any).title ??
                (v as any).heading ??
                (v as any).sectionName
            )
          : k;
      recordSection(heading, v, true);
    }
  }

  // Legacy preset fallback ONLY if no form sections/fields existed anywhere in payload
  if (!hasPrimaryFormStructure) {
    if (src.legalData && typeof src.legalData === 'object') {
      recordSection('Document Details', src.legalData, false);
    } else if (src.registrationData && typeof src.registrationData === 'object') {
      recordSection('Registration Details', src.registrationData, false);
    }
  }

  // Collect any unique root scalar user inputs not already shown
  const rootScalarItems: QaItem[] = [];
  for (const [k, rawV] of Object.entries(src)) {
    const nk = normKey(k);
    if (
      ENCRYPTED_KEY_RE.test(k) ||
      SYSTEM_OR_CATALOG_KEYS.has(nk) ||
      HEADER_SUMMARY_ROOT_KEYS.has(nk) ||
      PROOF_SCALAR_KEYS.has(nk) ||
      SCHEMA_META_KEYS.has(nk)
    ) {
      continue;
    }
    const v = tryParseJson(rawV);
    if (v !== null && typeof v === 'object') continue;
    const ansStr = scalarToVerbatimString(v);
    const sig = `${nk}::${ansStr.trim()}`;
    if (seenPairs.has(sig)) continue;
    seenPairs.add(sig);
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

  // 3. Extract Real Proof / Consent / Timestamps cleanly (once, without duplicate rawProof)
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

  if (src.documentSections && typeof src.documentSections === 'object') {
    for (const [dsKey, dsVal] of Object.entries(src.documentSections)) {
      if (PROOF_CONTAINER_KEYS.has(normKey(dsKey)) && dsVal && typeof dsVal === 'object') {
        pushProofItems(dsVal);
      }
    }
  }
  for (const [k, rawV] of Object.entries(src)) {
    const nk = normKey(k);
    if (PROOF_CONTAINER_KEYS.has(nk) && rawV && typeof rawV === 'object') {
      // For `part2`, only treat as proof if it actually holds consent/proof fields (otherwise show as form section)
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
          recordSection('Part 2', obj, true);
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
    sections
  };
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
 * filtering ONLY encrypted strings & internal schema tags (filled, status, optional, rawLabel, requirement, displayValue)
 * while preserving 100% of user inputs and real proof/consent/timestamp info.
 */
export function buildDirectDataLines(source: any): DirectDataLine[] {
  const cleanSource = stripEncryptedGarbageClient(source);
  const lines: DirectDataLine[] = [];

  const toVerbatimDisplay = (val: any): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean' || typeof val === 'number') return String(val);
    return String(val);
  };

  const walk = (node: any, depth = 0, labelHint?: string) => {
    if (node === null || node === undefined) {
      if (labelHint) {
        lines.push({ type: 'pair', label: labelHint, text: '', depth });
      }
      return;
    }

    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
      if (isEncryptedStringValue(node)) return;
      const str = toVerbatimDisplay(node);
      if (labelHint) {
        if (str.includes('\n') || str.length > 120) {
          lines.push({ type: 'heading', text: labelHint, depth });
          lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
        } else {
          lines.push({ type: 'pair', label: labelHint, text: str, depth });
        }
      } else {
        lines.push({ type: 'paragraph', text: str, depth });
      }
      return;
    }

    if (Array.isArray(node)) {
      if (labelHint) {
        lines.push({ type: 'heading', text: labelHint, depth });
      }
      if (node.length === 0) return;

      node.forEach((rawItem, idx) => {
        const item = tryParseJson(rawItem);
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          if (isFieldDescriptorObject(item)) {
            const { question, answerVal, extraMeaningfulKeys } = pickFieldQuestionAndAnswer(item);
            if (answerVal === null || typeof answerVal !== 'object') {
              const ansStr = toVerbatimDisplay(answerVal);
              if (ansStr.includes('\n') || ansStr.length > 120) {
                lines.push({ type: 'heading', text: question, depth: depth + (labelHint ? 1 : 0) });
                lines.push({ type: 'paragraph', text: ansStr, depth: depth + (labelHint ? 2 : 1) });
              } else {
                lines.push({
                  type: 'pair',
                  label: question,
                  text: ansStr,
                  depth: depth + (labelHint ? 1 : 0)
                });
              }
              for (const ek of extraMeaningfulKeys) {
                walk(item[ek], depth + (labelHint ? 1 : 0), `${question} (${ek})`);
              }
              return;
            }
          }

          const itemHeading =
            item.sectionTitle ??
            item.title ??
            item.heading ??
            item.sectionName ??
            item.name ??
            '';
          if (itemHeading) {
            lines.push({
              type: 'heading',
              text: String(itemHeading),
              depth: depth + (labelHint ? 1 : 0)
            });
          } else if (!Array.isArray(item.fields)) {
            lines.push({
              type: 'heading',
              text: `Item ${idx + 1}`,
              depth: depth + (labelHint ? 1 : 0)
            });
          }
          walk(item, depth + (labelHint ? 1 : 0));
        } else {
          walk(item, depth + (labelHint ? 1 : 0));
        }
      });
      return;
    }

    if (typeof node === 'object') {
      if (isFieldDescriptorObject(node) && !Array.isArray((node as any).fields) && !Array.isArray((node as any).rows)) {
        const { question, answerVal, extraMeaningfulKeys } = pickFieldQuestionAndAnswer(node as Record<string, any>);
        const effectiveLabel = question || labelHint || 'Value';
        const parsedA = tryParseJson(answerVal);
        if (parsedA !== null && typeof parsedA === 'object') {
          walk(parsedA, depth, effectiveLabel);
        } else {
          const str = toVerbatimDisplay(parsedA);
          if (str.includes('\n') || str.length > 120) {
            lines.push({ type: 'heading', text: effectiveLabel, depth });
            lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
          } else {
            lines.push({ type: 'pair', label: effectiveLabel, text: str, depth });
          }
        }
        for (const ek of extraMeaningfulKeys) {
          walk((node as Record<string, any>)[ek], depth, `${effectiveLabel} (${ek})`);
        }
        return;
      }

      const entries = Object.entries(node);
      if (entries.length === 0) return;

      if (labelHint && depth > 0) {
        lines.push({ type: 'heading', text: labelHint, depth: depth - 1 });
      }
      for (const [k, rawV] of entries) {
        const nk = normKey(k);
        if (ENCRYPTED_KEY_RE.test(k) || SYSTEM_OR_CATALOG_KEYS.has(nk)) continue;
        if (nk === 'rawproof') continue;

        const v = tryParseJson(rawV);
        if (v !== null && typeof v === 'object') {
          walk(v, depth + 1, k);
        } else {
          if (SCHEMA_META_KEYS.has(nk)) continue;
          if (isEncryptedStringValue(v)) continue;
          const str = toVerbatimDisplay(v);
          if (str.includes('\n') || str.length > 120) {
            lines.push({ type: 'heading', text: k, depth });
            lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
          } else {
            lines.push({ type: 'pair', label: k, text: str, depth });
          }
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
