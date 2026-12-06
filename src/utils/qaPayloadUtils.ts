/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Payload-Driven Question & Answer (Q&A) & Direct Data Utilities
 * - Renders submitted Website 1 payloads cleanly Step-by-Step / Part-by-Part
 *   as exact Question -> Answer pairs with zero raw JSON, zero duplicates,
 *   and zero artificial "(Optional)" or "Not Filled" labels.
 * - Supports full bidirectional editing of BOTH Question titles and Answers.
 * - Preserves untouched original inbound payload for Profile -> Direct Data view.
 */

import { Order } from '../types';

export interface QaItem {
  id: string;
  key?: string;
  question: string;
  answer: string;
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

function normKey(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanHumanLabel(raw: string): string {
  const s = String(raw || '')
    .replace(/^block\d+_/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return 'Field';
  // Preserve casing if already contains spaces/mixed words; capitalize if plain camel/snake
  if (!raw.includes(' ') && /^[a-z0-9_]+$/i.test(raw)) {
    return s.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return s.replace(/^[a-z]/, (c) => c.toUpperCase());
}

function isBase64DataString(val: any): boolean {
  if (typeof val !== 'string') return false;
  const t = val.trim();
  if (t.startsWith('data:') && t.includes(';base64,')) return true;
  if (
    t.length > 260 &&
    /^[A-Za-z0-9+/=_\s]+$/.test(t.slice(0, 120)) &&
    /^(JVBERi0|\/9j\/|iVBORw0KGgo|UklGR|R0lGOD)/.test(t)
  ) {
    return true;
  }
  return false;
}

function isEmptyOrPlaceholder(val: any): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'boolean') return false;
  if (typeof val === 'number') return false;
  if (typeof val === 'string') {
    const t = val.trim();
    if (!t) return true;
    if (/^(not\s*filled|not\s*provided|n\/a|na|null|undefined|-+|_+)$/i.test(t)) {
      return true;
    }
    return false;
  }
  if (Array.isArray(val)) {
    return val.length === 0 || val.every((v) => isEmptyOrPlaceholder(v));
  }
  if (typeof val === 'object') {
    const vals = Object.values(val);
    return vals.length === 0 || vals.every((v) => isEmptyOrPlaceholder(v));
  }
  return false;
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

function isProofOrCatalogKey(key: string): boolean {
  const nk = normKey(key);
  if (!nk) return false;
  return (
    nk.includes('proofofdocument') ||
    nk.includes('proofsummary') ||
    nk.includes('consentproof') ||
    nk.includes('consentdata') ||
    nk.includes('consentlog') ||
    nk.includes('consentcheckbox') ||
    nk === 'proof' ||
    nk === 'part2' ||
    nk === 'availableoptions' ||
    nk === 'optionscatalog' ||
    nk === 'optiondefinitions' ||
    nk === 'optionsmetadata' ||
    nk === 'fieldschema' ||
    nk === 'fieldsmetadata' ||
    nk === 'uischema' ||
    nk === 'formschema' ||
    nk === 'optionalfields' ||
    nk === 'requiredfields' ||
    nk === 'mandatoryfields' ||
    nk === 'optionalkeys' ||
    nk === 'requiredkeys'
  );
}

const TECHNICAL_SYSTEM_KEYS = new Set(
  [
    'id',
    'orderid',
    'order_id',
    'docketid',
    'docket_id',
    'referencecode',
    'reference_code',
    'hmacverified',
    'isdecrypted',
    'receivedat',
    'createdat',
    'updatedat',
    'signature',
    'hmac',
    'hmacsignature',
    'signatureverified',
    'encryptedpayload',
    'payload',
    'rawpayload',
    'order_data',
    'orderdata',
    'source',
    'status',
    'category',
    'legalgroup',
    'subcategory',
    'formtype',
    'formname',
    'documenttitle',
    'documentname',
    'servicetitle',
    'servicename',
    'doctype',
    'aiformatted',
    'aimodel',
    'aiformattedat',
    'instrumentstyle',
    'preambletext',
    'recital',
    'operativeheading',
    'verificationclause',
    'closingstatement',
    'particularstable',
    'keyparticulars',
    'omittedsections',
    'formattingnotes',
    'includesecondparty',
    'includepropertyschedule',
    'includewitnesses',
    'rawtext',
    'fulltext',
    'photourl',
    'mediaurls',
    'uploadedfiles',
    'photo',
    'applicantphoto',
    'photos',
    'attachments',
    'files',
    'signatureimage',
    'qadocument',
    'originalreceivedpayload',
    'stepstatus',
    'completedsteps',
    'currentstep',
    'pagenumber',
    'sectiontitle',
    'sectionid',
    'blockid',
    'blockkey',
    'uistate',
    'validation',
    'metadata',
    'audit',
    'tracking',
    'consentid',
    'noticeversion',
    'actionevent',
    'clienttimestamp',
    'servertimestamputc',
    'servertimestampist',
    'draftreferenceid',
    'useragent',
    'ipaddress',
    'recordhash',
    'verifiedat',
    'ip',
    'hash',
    'allaccepted',
    'checkbox1',
    'checkbox2',
    'checkbox3',
    'checkbox4',
    'checkbox5',
    'stampdata',
    'esignstatus',
    'legaldata',
    'registrationdata',
    'sections',
    'steps',
    'blocks',
    'structuredblocks',
    'documentsections'
  ].map(normKey)
);

function parseTopicAnswerPairs(text: string): Array<{ question: string; answer: string }> {
  if (!text || !/topic\s*:/i.test(text)) return [];
  const chunks = text
    .split(/(?=(?:^|[;\n|])\s*(?:\d+[\.\)]\s*)?topic\s*:)/i)
    .map((c) => c.replace(/^[\s;|]+/, '').trim())
    .filter(Boolean);

  const pairs: Array<{ question: string; answer: string }> = [];
  for (const chunk of chunks) {
    const match = chunk.match(
      /^(?:\d+[\.\)]\s*)?topic\s*:\s*([\s\S]*?)(?:,\s*|\s*\|\s*|\s*;\s*|\n\s*)answer\s*:\s*([\s\S]*)$/i
    );
    if (match) {
      const q = match[1].trim().replace(/^["']|["']$/g, '');
      const a = match[2].trim().replace(/^["']|["']$/g, '');
      if (q && !isEmptyOrPlaceholder(a)) {
        pairs.push({ question: q, answer: a });
      }
    }
  }
  return pairs;
}

function formatScalarOrObjectAnswer(val: any): string {
  const parsed = tryParseJson(val);
  if (isEmptyOrPlaceholder(parsed)) return '';
  if (typeof parsed === 'boolean') return parsed ? 'Yes' : 'No';
  if (typeof parsed === 'number') return String(parsed);
  if (typeof parsed === 'string') {
    if (isBase64DataString(parsed)) return '[Attached File]';
    return parsed.trim();
  }
  if (Array.isArray(parsed)) {
    const lines: string[] = [];
    for (const item of parsed) {
      if (isEmptyOrPlaceholder(item)) continue;
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
        const s = formatScalarOrObjectAnswer(item);
        if (s) lines.push(s);
      } else if (item && typeof item === 'object') {
        const q = item.question || item.topic || item.label || item.title || item.name || item.key || '';
        const a = item.answer ?? item.value ?? item.response ?? item.selectedValue ?? item.text ?? item.content;
        const checked = item.checked ?? item.ticked ?? item.agreed ?? item.selected;
        if (q && a !== undefined && !isEmptyOrPlaceholder(a)) {
          lines.push(`${String(q).trim()}: ${formatScalarOrObjectAnswer(a)}`);
        } else if (q && typeof checked === 'boolean') {
          if (checked) lines.push(`${String(q).trim()}: Yes`);
        } else {
          const inner = Object.entries(item)
            .filter(([k, v]) => !TECHNICAL_SYSTEM_KEYS.has(normKey(k)) && !isEmptyOrPlaceholder(v))
            .map(([k, v]) => `${cleanHumanLabel(k)}: ${formatScalarOrObjectAnswer(v)}`)
            .filter(Boolean);
          if (inner.length > 0) lines.push(inner.join(', '));
        }
      }
    }
    return lines.join('\n');
  }
  if (typeof parsed === 'object') {
    if ('value' in parsed && Object.keys(parsed).length <= 4) {
      return formatScalarOrObjectAnswer((parsed as any).value);
    }
    if ('checked' in parsed || 'ticked' in parsed || 'isChecked' in parsed) {
      const c = Boolean((parsed as any).checked ?? (parsed as any).ticked ?? (parsed as any).isChecked);
      return c ? 'Yes' : 'No';
    }
    const parts = Object.entries(parsed)
      .filter(([k, v]) => !TECHNICAL_SYSTEM_KEYS.has(normKey(k)) && !isEmptyOrPlaceholder(v))
      .map(([k, v]) => {
        const fv = formatScalarOrObjectAnswer(v);
        return fv ? `${cleanHumanLabel(k)}: ${fv}` : '';
      })
      .filter(Boolean);
    return parts.join('\n');
  }
  return '';
}

const CANONICAL_QA_KEY_MAP: Record<string, string> = {
  fulllegalname: 'fullname',
  fullname: 'fullname',
  clientname: 'fullname',
  customername: 'fullname',
  applicantname: 'fullname',
  firstpartyname: 'fullname',
  deponentname: 'fullname',
  name: 'fullname',
  mobilenumber: 'phone',
  mobile: 'phone',
  phonenumber: 'phone',
  phone: 'phone',
  contactnumber: 'phone',
  registeredphone: 'phone',
  clientphone: 'phone',
  emailaddress: 'email',
  email: 'email',
  clientemail: 'email',
  stateut: 'state',
  stateorut: 'state',
  statename: 'state',
  state: 'state',
  stamppapervalue: 'stampvalue',
  stampdutyvalue: 'stampvalue',
  stampdutyamount: 'stampvalue',
  fulladdress: 'address',
  residentialaddress: 'address',
  permanentaddress: 'address',
  currentaddress: 'address',
  address: 'address'
};

function normalizeSectionHeading(rawHeading: string, index: number): string {
  const cleaned = String(rawHeading || '')
    .replace(/^block\d+_/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return `Part ${index + 1}`;
  if (!rawHeading.includes(' ') && /^[a-z0-9_]+$/i.test(rawHeading)) {
    return cleanHumanLabel(cleaned);
  }
  return cleaned;
}

/**
 * Extracts Question & Answer pairs from any single Website 1 section / block / step container.
 */
function extractItemsFromContainer(
  node: any,
  itemsOut: QaItem[],
  seenSet: Set<string>,
  sectionPrefix: string,
  depth = 0
): void {
  if (!node || depth > 5) return;

  const pushQa = (rawKey: string, rawQuestion: string, rawAnswer: any) => {
    const keyStr = String(rawKey || rawQuestion || '').trim();
    const nk = normKey(keyStr);
    if (isProofOrCatalogKey(keyStr) || TECHNICAL_SYSTEM_KEYS.has(nk)) return;

    const parsedVal = tryParseJson(rawAnswer);

    // Special handling for termsResponses / declarations array or Topic/Answer text
    if (
      typeof parsedVal === 'string' &&
      /topic\s*:/i.test(parsedVal) &&
      /answer\s*:/i.test(parsedVal)
    ) {
      const topicPairs = parseTopicAnswerPairs(parsedVal);
      if (topicPairs.length > 0) {
        topicPairs.forEach((p, idx) => pushQa(`${keyStr}_${idx}`, p.question, p.answer));
        return;
      }
    }

    if (
      Array.isArray(parsedVal) &&
      parsedVal.some(
        (el) =>
          el &&
          typeof el === 'object' &&
          ('topic' in el || 'question' in el || 'label' in el || 'title' in el)
      )
    ) {
      parsedVal.forEach((el: any, idx: number) => {
        if (!el || typeof el !== 'object') return;
        const q = String(
          el.fieldLabel || el.question || el.topic || el.label || el.title || el.name || ''
        ).trim();
        const rawA = el.fieldValue ?? el.answer ?? el.value ?? el.response ?? el.selectedValue ?? el.content;
        const checked = el.checked ?? el.ticked ?? el.agreed ?? el.isChecked ?? el.selected;
        if (!q || isProofOrCatalogKey(q)) return;
        if (rawA !== undefined && !isEmptyOrPlaceholder(rawA)) {
          pushQa(el.key || `${keyStr}_${idx}`, q, rawA);
        } else if (typeof checked === 'boolean' && checked) {
          pushQa(el.key || `${keyStr}_${idx}`, q, 'Yes');
        }
      });
      return;
    }

    // If rawAnswer is a checkbox map { termA: true, termB: { label, checked } }
    if (
      parsedVal &&
      typeof parsedVal === 'object' &&
      !Array.isArray(parsedVal) &&
      [
        'checkboxes',
        'declarations',
        'consents',
        'amenities',
        'fixtures',
        'selectedcheckboxes',
        'termsandconditions',
        'agreements'
      ].includes(nk)
    ) {
      for (const [ck, cv] of Object.entries(parsedVal)) {
        if (isProofOrCatalogKey(ck)) continue;
        if (typeof cv === 'boolean') {
          if (cv) pushQa(ck, cleanHumanLabel(ck), 'Yes');
        } else if (cv && typeof cv === 'object') {
          const obj = cv as any;
          const isChecked = Boolean(obj.checked ?? obj.ticked ?? obj.isChecked ?? obj.selected ?? obj.value);
          const lbl = String(obj.label || obj.text || obj.description || obj.title || cleanHumanLabel(ck)).trim();
          if (isChecked && lbl) pushQa(ck, lbl, 'Yes');
        }
      }
      return;
    }

    const answerText = formatScalarOrObjectAnswer(parsedVal);
    if (isEmptyOrPlaceholder(answerText)) return;

    const questionText = (String(rawQuestion || '').trim() || cleanHumanLabel(keyStr)).replace(/\s+/g, ' ');
    if (!questionText) return;

    const qNorm = normText(questionText);
    const qnk = normKey(questionText);
    const aNorm = normText(answerText);
    const canonQ = CANONICAL_QA_KEY_MAP[qnk] || CANONICAL_QA_KEY_MAP[nk] || '';
    const dedupeKey = `${qNorm}::${aNorm}`;
    const nkAnswerKey = nk ? `${nk}::${aNorm}` : dedupeKey;
    const canonAnswerKey = canonQ ? `canon_${canonQ}::${aNorm}` : '';

    if (
      seenSet.has(dedupeKey) ||
      (nk && seenSet.has(nkAnswerKey)) ||
      (canonAnswerKey && seenSet.has(canonAnswerKey))
    ) {
      return;
    }

    seenSet.add(dedupeKey);
    if (nk) seenSet.add(nkAnswerKey);
    if (canonAnswerKey) seenSet.add(canonAnswerKey);

    itemsOut.push({
      id: `${sectionPrefix}_item_${itemsOut.length + 1}`,
      key: keyStr || undefined,
      question: questionText,
      answer: answerText
    });
  };

  if (Array.isArray(node)) {
    node.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const hasNestedCollection =
        Array.isArray(item.fields) ||
        Array.isArray(item.rows) ||
        Array.isArray(item.items) ||
        Array.isArray(item.inputs) ||
        Array.isArray(item.qa);

      if (hasNestedCollection) {
        extractItemsFromContainer(
          item.fields || item.rows || item.items || item.inputs || item.qa,
          itemsOut,
          seenSet,
          sectionPrefix,
          depth + 1
        );
        return;
      }

      const rawQ =
        item.fieldLabel ||
        item.question ||
        item.label ||
        item.topic ||
        item.title ||
        item.name ||
        item.key ||
        '';
      const rawK = item.key || item.name || item.fieldName || item.id || rawQ;
      const hasValProp =
        'fieldValue' in item ||
        'value' in item ||
        'answer' in item ||
        'selectedValue' in item ||
        'content' in item ||
        'text' in item ||
        'response' in item;

      if (rawQ && hasValProp) {
        const val =
          item.fieldValue ??
          item.value ??
          item.answer ??
          item.selectedValue ??
          item.content ??
          item.text ??
          item.response;
        pushQa(String(rawK), String(rawQ), val);
      } else if (rawQ && ('checked' in item || 'ticked' in item || 'isChecked' in item)) {
        const isChecked = Boolean(item.checked ?? item.ticked ?? item.isChecked);
        if (isChecked) {
          pushQa(String(rawK || idx), String(rawQ), 'Yes');
        }
      } else {
        extractItemsFromContainer(item, itemsOut, seenSet, sectionPrefix, depth + 1);
      }
    });
    return;
  }

  if (typeof node === 'object') {
    for (const [k, rawV] of Object.entries(node)) {
      const nk = normKey(k);
      if (
        [
          'title',
          'heading',
          'sectiontitle',
          'sectionname',
          'subtitle',
          'stepname',
          'sectionid',
          'blockid',
          'blockkey',
          'pagenumber',
          'stepnumber',
          'order'
        ].includes(nk)
      ) {
        continue;
      }
      if (isProofOrCatalogKey(k) || TECHNICAL_SYSTEM_KEYS.has(nk)) continue;

      if (
        ['fields', 'data', 'values', 'inputs', 'rows', 'details', 'answers', 'items', 'entries', 'qa'].includes(nk)
      ) {
        extractItemsFromContainer(rawV, itemsOut, seenSet, sectionPrefix, depth + 1);
        continue;
      }

      const v = tryParseJson(rawV);
      if (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v && Object.keys(v).length <= 5) {
        const innerLabel = String((v as any).label || (v as any).title || (v as any).question || cleanHumanLabel(k));
        pushQa(k, innerLabel, (v as any).value);
        continue;
      }

      if (v && typeof v === 'object' && !Array.isArray(v) && !('checked' in v) && !('ticked' in v)) {
        const subKeys = Object.keys(v);
        if (subKeys.length > 0) {
          extractItemsFromContainer(v, itemsOut, seenSet, sectionPrefix, depth + 1);
          continue;
        }
      }

      pushQa(k, cleanHumanLabel(k), v);
    }
  }
}

/**
 * Extracts clean, ordered Part-by-Part Question & Answer structure for any Order.
 * Used identically by both Order View and Order Edit screens.
 */
export function extractOrderQaDocument(order: Order): QaDocument {
  if (!order) {
    return { title: 'Document Order', sections: [] };
  }

  const raw = (order.rawPayload && typeof order.rawPayload === 'object' ? order.rawPayload : {}) as Record<string, any>;

  // 1. If admin has already edited and saved canonical Q&A document, return it directly in exact order
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    return {
      title: String(raw.qaDocument.title || order.formName || 'Document Order'),
      sections: raw.qaDocument.sections.map((sec: any, sIdx: number) => ({
        id: String(sec.id || `part_${sIdx + 1}`),
        title: String(sec.title || `Part ${sIdx + 1}`),
        items: Array.isArray(sec.items)
          ? sec.items.map((it: any, iIdx: number) => ({
              id: String(it.id || `part_${sIdx + 1}_item_${iIdx + 1}`),
              key: it.key ? String(it.key) : undefined,
              question: String(it.question || ''),
              answer: String(it.answer ?? '')
            }))
          : []
      }))
    };
  }

  const resolvedTitle = String(
    order.formName ||
      raw.formName ||
      raw.documentTitle ||
      order.legalData?.documentTitle ||
      order.registrationData?.serviceTitle ||
      'Submitted Form Document'
  ).trim();

  const sections: QaSection[] = [];
  const seenQa = new Set<string>();

  const addSectionFromContainer = (rawHeading: string, container: any) => {
    if (!container || isProofOrCatalogKey(rawHeading)) return;
    const partIndex = sections.length;
    const items: QaItem[] = [];
    extractItemsFromContainer(container, items, seenQa, `part_${partIndex + 1}`, 0);
    if (items.length > 0) {
      sections.push({
        id: `part_${partIndex + 1}`,
        title: normalizeSectionHeading(rawHeading, partIndex),
        items
      });
    }
  };

  // Locate primary ordered sections/steps/blocks from Website 1 payload
  const mainDocObj =
    raw.documentSections?.['Main Document'] ||
    raw.documentSections?.mainDocument ||
    raw.documentSections?.main_document ||
    {};

  const orderedSectionSources = [
    raw.sections,
    raw.Sections,
    raw.sensitiveData?.sections,
    raw.sensitivePayload?.sections,
    mainDocObj.sections,
    mainDocObj.Sections,
    raw.Steps,
    raw.steps,
    raw.Blocks,
    raw.blocks,
    mainDocObj.Blocks,
    mainDocObj.blocks,
    raw.structuredBlocks,
    order.legalData?.structuredBlocks
  ];

  // Use the highest-priority ordered container that yields parts so duplicate representations (e.g. both sections[] and Blocks[]) aren't doubled
  for (const src of orderedSectionSources) {
    if (!src) continue;
    const beforeCount = sections.length;
    if (Array.isArray(src) && src.length > 0) {
      src.forEach((secObj: any, idx: number) => {
        if (!secObj || typeof secObj !== 'object') return;
        const heading = String(
          secObj.sectionTitle ||
            secObj.title ||
            secObj.heading ||
            secObj.sectionName ||
            secObj.stepName ||
            secObj.name ||
            `Part ${idx + 1}`
        );
        if (isProofOrCatalogKey(heading)) return;
        addSectionFromContainer(heading, secObj);
      });
    } else if (!Array.isArray(src) && typeof src === 'object' && Object.keys(src).length > 0) {
      for (const [k, v] of Object.entries(src)) {
        if (isProofOrCatalogKey(k)) continue;
        const heading =
          (v && typeof v === 'object' && ((v as any).sectionTitle || (v as any).title || (v as any).heading || (v as any).sectionName)) ||
          k;
        addSectionFromContainer(String(heading), v);
      }
    }
    if (sections.length > beforeCount) break;
  }

  // Fallback to named top-level block1_..., block2_... only if no primary container yielded parts
  if (sections.length === 0) {
    const namedTopBlocks = Object.entries(raw)
      .filter(([k, v]) => /^block\d+_/i.test(k) && v && typeof v === 'object')
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

    for (const [bKey, bVal] of namedTopBlocks) {
      const heading =
        (bVal && typeof bVal === 'object' && ((bVal as any).title || (bVal as any).sectionTitle || (bVal as any).heading)) ||
        bKey;
      addSectionFromContainer(String(heading), bVal);
    }
  }

  // Supplement with structured domain containers cleanly (without duplicating anything already extracted!)
  const legal = (order.legalData && typeof order.legalData === 'object' ? order.legalData : {}) as Record<string, any>;
  const reg = (order.registrationData && typeof order.registrationData === 'object' ? order.registrationData : {}) as Record<string, any>;

  if (sections.length === 0) {
    // Part 1: Document & Stamp Setup
    addSectionFromContainer('Document & Stamp Details', {
      documentTitle: order.formName || legal.documentTitle || reg.serviceTitle,
      state: order.state || legal.state || raw.state,
      stampDutyAmount: order.stampDutyValue || legal.stampDutyAmount || raw.stampDutyValue,
      stampDutyPaidBy: order.stampDutyPaidBy || raw.stampDutyPaidBy,
      executionDate: legal.executionDate || raw.executionDate,
      executionPlace: legal.executionPlace || raw.executionPlace
    });
  }

  if (legal.party1 || raw.party1) {
    addSectionFromContainer('First Party Details', legal.party1 || raw.party1);
  }
  if (legal.party2 || raw.party2) {
    addSectionFromContainer('Second Party Details', legal.party2 || raw.party2);
  }
  if (legal.propertyDetails || raw.propertyDetails) {
    addSectionFromContainer('Property & Terms Details', legal.propertyDetails || raw.propertyDetails);
  }
  if (legal.affidavitDetails || raw.affidavitDetails) {
    addSectionFromContainer('Affidavit / Declaration Particulars', legal.affidavitDetails || raw.affidavitDetails);
  }
  if (Array.isArray(legal.witnesses) && legal.witnesses.length > 0) {
    const witnessMap: Record<string, any> = {};
    legal.witnesses.forEach((w: any, idx: number) => {
      if (w?.name && !/^_+$/i.test(String(w.name).trim())) {
        witnessMap[`Witness ${idx + 1} Name`] = w.name;
      }
      if (w?.address && !/^_+$/i.test(String(w.address).trim())) {
        witnessMap[`Witness ${idx + 1} Address`] = w.address;
      }
      if (w?.phone && !/^_+$/i.test(String(w.phone).trim())) {
        witnessMap[`Witness ${idx + 1} Phone`] = w.phone;
      }
    });
    if (Object.keys(witnessMap).length > 0) {
      addSectionFromContainer('Witness Details', witnessMap);
    }
  }

  if (Object.keys(reg).length > 0) {
    addSectionFromContainer('Applicant & Compliance Details', reg);
  }

  // Catch any remaining top-level user submitted fields (formData / fields / answers / extraFields / raw root)
  const residualScope: Record<string, any> = {
    ...(raw.formData && typeof raw.formData === 'object' ? raw.formData : {}),
    ...(raw.fields && typeof raw.fields === 'object' ? raw.fields : {}),
    ...(raw.answers && typeof raw.answers === 'object' ? raw.answers : {}),
    ...(legal.extraFields && typeof legal.extraFields === 'object' ? legal.extraFields : {}),
    ...(reg.extraFields && typeof reg.extraFields === 'object' ? reg.extraFields : {})
  };
  for (const [k, v] of Object.entries(raw)) {
    const nk = normKey(k);
    if (
      TECHNICAL_SYSTEM_KEYS.has(nk) ||
      isProofOrCatalogKey(k) ||
      ['formdata', 'fields', 'answers', 'party1', 'party2', 'propertydetails', 'affidavitdetails', 'witnesses'].includes(nk) ||
      /^block\d+_/i.test(k)
    ) {
      continue;
    }
    residualScope[k] = v;
  }

  if (Object.keys(residualScope).length > 0) {
    addSectionFromContainer(
      sections.length === 0 ? 'Submitted Form Responses' : 'Additional Submitted Details',
      residualScope
    );
  }

  // Final safety fallback so even minimal orders show their core summary cleanly
  if (sections.length === 0) {
    addSectionFromContainer('Order Summary', {
      'Form / Document Name': resolvedTitle,
      'Applicant / Client Name': order.clientName,
      'Phone Number': order.clientPhone,
      'Email Address': order.clientEmail,
      State: order.state,
      'Stamp Paper Value': order.stampDutyValue ? `₹ ${order.stampDutyValue}` : ''
    });
  }

  return {
    title: resolvedTitle,
    sections
  };
}

/**
 * Applies admin edits (both Question labels and Answers, plus document title)
 * cleanly back into an Order while preserving untouched original payload for Direct Data.
 */
export function applyQaEditsToOrder(order: Order, qaDoc: QaDocument): Order {
  const existingRaw =
    order.rawPayload && typeof order.rawPayload === 'object' ? { ...order.rawPayload } : {};

  // Capture untouched Website 1 original snapshot before first admin edit so Direct Data stays verbatim
  if (!existingRaw.originalReceivedPayload) {
    const { qaDocument: _q, ...snapshotWithoutQa } = existingRaw;
    existingRaw.originalReceivedPayload =
      Object.keys(snapshotWithoutQa).length > 0
        ? snapshotWithoutQa
        : {
            formName: order.formName,
            clientName: order.clientName,
            clientPhone: order.clientPhone,
            clientEmail: order.clientEmail,
            state: order.state,
            stampDutyValue: order.stampDutyValue,
            legalData: order.legalData,
            registrationData: order.registrationData
          };
  }

  const sanitizedSections: QaSection[] = qaDoc.sections.map((sec, sIdx) => ({
    id: sec.id || `part_${sIdx + 1}`,
    title: String(sec.title || `Part ${sIdx + 1}`).trim() || `Part ${sIdx + 1}`,
    items: sec.items
      .filter((it) => it.question.trim() !== '' || it.answer.trim() !== '')
      .map((it, iIdx) => ({
        id: it.id || `part_${sIdx + 1}_item_${iIdx + 1}`,
        ...(it.key ? { key: it.key } : {}),
        question: it.question.trim(),
        answer: it.answer
      }))
  }));

  const normalizedDoc: QaDocument = {
    title: qaDoc.title.trim() || order.formName,
    sections: sanitizedSections
  };

  // Sync flat key hints back into top-level Order fields so Orders cards & Upload/Formats stay current
  let nextClientName = order.clientName;
  let nextClientPhone = order.clientPhone;
  let nextClientEmail = order.clientEmail;
  let nextState = order.state || order.legalData?.state || '';
  let nextStampDuty = order.stampDutyValue;

  const updatedParty1 = order.legalData?.party1 ? { ...order.legalData.party1 } : undefined;
  const updatedParty2 = order.legalData?.party2 ? { ...order.legalData.party2 } : undefined;

  sanitizedSections.forEach((sec, sIdx) => {
    const secNorm = normText(sec.title);
    const isParty2Sec =
      secNorm.includes('second party') ||
      secNorm.includes('party 2') ||
      secNorm.includes('tenant') ||
      secNorm.includes('lessee') ||
      secNorm.includes('buyer');
    const isParty1Sec =
      !isParty2Sec &&
      (secNorm.includes('first party') ||
        secNorm.includes('party 1') ||
        secNorm.includes('applicant') ||
        secNorm.includes('landlord') ||
        secNorm.includes('lessor') ||
        secNorm.includes('deponent') ||
        sIdx <= 1);

    sec.items.forEach((it) => {
      const qn = normKey(it.question);
      const kn = normKey(it.key || '');
      const val = it.answer.trim();
      if (!val) return;

      if (['state', 'stateut', 'stateorut', 'jurisdictionstate'].includes(qn) || kn === 'state') {
        nextState = val;
      }
      if (['stamppapervalue', 'stampdutyvalue', 'stampdutyamount'].includes(qn) || kn === 'stampdutyvalue') {
        const parsedNum = Number(val.replace(/[^0-9.]/g, ''));
        if (!Number.isNaN(parsedNum) && parsedNum > 0) nextStampDuty = parsedNum;
      }

      if (isParty1Sec) {
        if (
          ['fulllegalname', 'fullname', 'clientname', 'applicantname', 'name', 'firstpartyname'].includes(qn) ||
          ['fullname', 'clientname', 'applicantname'].includes(kn)
        ) {
          nextClientName = val;
          if (updatedParty1) updatedParty1.fullName = val;
        } else if (
          ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'contactnumber', 'registeredphone'].includes(qn) ||
          ['phone', 'mobile', 'clientphone'].includes(kn)
        ) {
          nextClientPhone = val;
          if (updatedParty1) updatedParty1.phone = val;
        } else if (
          ['email', 'emailaddress', 'clientemail'].includes(qn) ||
          ['email', 'clientemail'].includes(kn)
        ) {
          nextClientEmail = val;
          if (updatedParty1) updatedParty1.email = val;
        } else if (
          ['fulladdress', 'address', 'residentialaddress', 'permanentaddress'].includes(qn) ||
          kn === 'address'
        ) {
          if (updatedParty1) updatedParty1.address = val;
        }
      } else if (isParty2Sec && updatedParty2) {
        if (['fulllegalname', 'fullname', 'name', 'secondpartyname', 'tenantname'].includes(qn)) {
          updatedParty2.fullName = val;
        } else if (['phone', 'phonenumber', 'mobile', 'mobilenumber', 'contactnumber'].includes(qn)) {
          updatedParty2.phone = val;
        } else if (['email', 'emailaddress'].includes(qn)) {
          updatedParty2.email = val;
        } else if (['fulladdress', 'address', 'permanentaddress', 'currentaddress'].includes(qn)) {
          updatedParty2.address = val;
        }
      }
    });
  });

  existingRaw.qaDocument = normalizedDoc;
  existingRaw.sections = normalizedDoc.sections.map((sec, idx) => ({
    pageNumber: idx + 1,
    sectionTitle: sec.title,
    fields: sec.items.map((it) => ({
      key: it.key,
      fieldLabel: it.question,
      fieldValue: it.answer
    }))
  }));

  return {
    ...order,
    formName: normalizedDoc.title,
    clientName: nextClientName,
    clientPhone: nextClientPhone,
    clientEmail: nextClientEmail,
    state: nextState,
    stampDutyValue: nextStampDuty,
    legalData: order.legalData
      ? {
          ...order.legalData,
          documentTitle: normalizedDoc.title,
          state: nextState || order.legalData.state,
          stampDutyAmount: nextStampDuty,
          ...(updatedParty1 ? { party1: updatedParty1 } : {}),
          ...(updatedParty2 ? { party2: updatedParty2 } : {})
        }
      : order.legalData,
    registrationData: order.registrationData
      ? {
          ...order.registrationData,
          serviceTitle: normalizedDoc.title,
          applicantName: nextClientName || order.registrationData.applicantName,
          contactNumber: nextClientPhone || order.registrationData.contactNumber,
          email: nextClientEmail || order.registrationData.email
        }
      : order.registrationData,
    rawPayload: existingRaw,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Retrieves the complete verbatim Website 1 payload as received (never stripped or altered)
 * for display inside Profile -> Direct Data.
 */
export function getDirectDataSource(order: Order): any {
  const raw = order.rawPayload && typeof order.rawPayload === 'object' ? order.rawPayload : null;
  if (raw?.originalReceivedPayload) return raw.originalReceivedPayload;
  if (raw) {
    const { qaDocument: _ignored, ...rest } = raw;
    if (Object.keys(rest).length > 0) return rest;
  }
  return order.legalData || order.registrationData || order;
}

/**
 * Formats any Website 1 payload shape (paragraphs, raw strings, sections, blocks, nested objects)
 * into a clean line-by-line / paragraph-by-paragraph verbatim stream with zero dropped user data.
 */
export function buildDirectDataLines(source: any): DirectDataLine[] {
  const lines: DirectDataLine[] = [];

  const sanitizeForDisplay = (val: any): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'number') return String(val);
    if (typeof val === 'string') {
      if (isBase64DataString(val)) return '[Base64 Attachment Data Omitted]';
      return val;
    }
    return String(val);
  };

  const walk = (node: any, depth = 0, labelHint?: string) => {
    if (node === null || node === undefined) return;

    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
      const str = sanitizeForDisplay(node);
      if (!str.trim()) return;
      if (labelHint) {
        if (str.includes('\n') || str.length > 140) {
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
      if (node.length === 0) return;
      if (labelHint) {
        lines.push({ type: 'heading', text: labelHint, depth });
      }
      node.forEach((item, idx) => {
        if (item === null || item === undefined) return;
        if (typeof item === 'object' && !Array.isArray(item)) {
          const itemHeading =
            item.sectionTitle ||
            item.title ||
            item.heading ||
            item.sectionName ||
            item.name ||
            '';
          const q = item.fieldLabel || item.question || item.label || item.topic;
          const a = item.fieldValue ?? item.answer ?? item.value ?? item.response ?? item.selectedValue ?? item.content ?? item.text;

          if (q && a !== undefined && typeof a !== 'object') {
            lines.push({
              type: 'pair',
              label: String(q),
              text: sanitizeForDisplay(a),
              depth: depth + (labelHint ? 1 : 0)
            });
            return;
          }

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
      const entries = Object.entries(node);
      for (const [k, rawV] of entries) {
        if (
          ['sectionTitle', 'title', 'heading', 'sectionName', 'pageNumber'].includes(k) &&
          depth > 0 &&
          typeof rawV !== 'object'
        ) {
          continue;
        }
        const v = tryParseJson(rawV);
        if (v === null || v === undefined || v === '') continue;
        if (typeof v === 'object') {
          walk(v, depth + 1, k);
        } else {
          const str = sanitizeForDisplay(v);
          if (!str.trim()) continue;
          if (str.includes('\n') || str.length > 140) {
            lines.push({ type: 'heading', text: k, depth });
            lines.push({ type: 'paragraph', text: str, depth: depth + 1 });
          } else {
            lines.push({ type: 'pair', label: k, text: str, depth });
          }
        }
      }
    }
  };

  walk(source, 0);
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
