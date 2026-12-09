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
import {
  formatDateStandard,
  formatTime12Hour,
  formatTimestampIST
} from './dateTime';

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

const CURRENT_QA_EXTRACTOR_VERSION = 4;

const ACRONYM_MAP: Record<string, string> = {
  id: 'ID',
  uid: 'UID',
  uin: 'UIN',
  pan: 'PAN',
  tan: 'TAN',
  gst: 'GST',
  gstin: 'GSTIN',
  udyam: 'Udyam',
  msme: 'MSME',
  cin: 'CIN',
  llpin: 'LLPIN',
  din: 'DIN',
  ifsc: 'IFSC',
  upi: 'UPI',
  otp: 'OTP',
  dob: 'DOB',
  pin: 'PIN',
  ip: 'IP',
  url: 'URL',
  pdf: 'PDF',
  noc: 'NOC',
  nda: 'NDA',
  poa: 'POA',
  gpa: 'GPA',
  spa: 'SPA',
  fir: 'FIR',
  rc: 'RC',
  dl: 'DL',
  emi: 'EMI',
  tds: 'TDS',
  itr: 'ITR',
  utc: 'UTC',
  ist: 'IST',
  ua: 'UA',
  qa: 'Q&A',
  doc: 'Doc',
  e: 'e'
};

const LOWERCASE_CONNECTORS = new Set(['and', 'or', 'of', 'the', 'in', 'on', 'at', 'to', 'for', 'by', 'with', 'from', 'as']);

const SPECIAL_LABEL_OVERRIDES: Record<string, string> = {
  id: 'Order ID',
  orderid: 'Order ID',
  docketid: 'Docket ID',
  referencecode: 'Reference Code',
  formname: 'Form Name',
  formtype: 'Form Type',
  doctype: 'Document Type',
  documenttitle: 'Document Title',
  documenttype: 'Document Type',
  servicename: 'Service Name',
  servicetitle: 'Service Title',
  doclayer: 'Doc Layer',
  legalgroup: 'Legal Group',
  subcategory: 'Sub Category',
  clientname: 'Client Name',
  customername: 'Customer Name',
  clientphone: 'Client Phone',
  clientemail: 'Client Email',
  stampdutyvalue: 'Stamp Duty Value',
  stampdutyamount: 'Stamp Duty Amount',
  stampdutypaidby: 'Stamp Duty Paid By',
  executiondate: 'Execution Date',
  executionplace: 'Execution Place',
  propertydetails: 'Property Details',
  firstpartydetails: 'First Party Details',
  secondpartydetails: 'Second Party Details',
  party1: 'First Party Details',
  party2: 'Second Party Details',
  consentproof: 'Consent Proof',
  proofofdocument: 'Proof of Document',
  consentid: 'Consent ID',
  draftreferenceid: 'Draft Reference ID',
  ipaddress: 'IP Address',
  useragent: 'User Agent',
  createdat: 'Created At',
  updatedat: 'Updated At',
  dob: 'Date of Birth',
  pincode: 'PIN Code',
  pannumber: 'PAN Number',
  aadhaarnumber: 'Aadhaar Number',
  fatherorhusbandname: 'Father / Husband Name',
  fatherhusbandname: 'Father / Husband Name',
  submittedtimestampiso: 'Submitted Timestamp ISO',
  submittedtimestampist: 'Submitted Timestamp IST',
  submitteddate: 'Submitted Date',
  submittedtime: 'Submitted Time',
  totalprice: 'Total Price',
  sectionname: 'Section Name'
};

const CONTAINER_WRAPPER_KEYS = new Set([
  'documentsections',
  'maindocument',
  'sections',
  'steps',
  'blocks',
  'structuredblocks',
  'formdata',
  'legaldata',
  'registrationdata',
  'originalreceivedpayload'
]);

const INNER_LIST_WRAPPER_KEYS = new Set([
  'fields',
  'rows',
  'items',
  'inputs',
  'qa',
  'questions',
  'entries',
  'answers',
  'values',
  'data',
  'details',
  'extrafields',
  'customfields',
  'submittedinputs'
]);

/**
 * Formats code identifiers (camelCase, snake_case, block1_...) into clean readable
 * Question/Section labels while keeping already human-readable sentences verbatim.
 */
export function formatHumanQuestionLabel(rawLabel: string): string {
  const trimmed = String(rawLabel || '').trim().replace(/:+$/, '').trim();
  if (!trimmed) return '';

  const nk = normKey(trimmed);
  if (SPECIAL_LABEL_OVERRIDES[nk]) {
    return SPECIAL_LABEL_OVERRIDES[nk];
  }

  // Strip blockN_ prefix like block2_first_party_details
  const withoutBlockPrefix = trimmed.replace(/^block\d+[_\-\s]+/i, '');

  // If already looks like human-readable prose/question (has spaces and not pure snake_case), preserve cleanly
  if (/\s/.test(withoutBlockPrefix) && !/_/.test(withoutBlockPrefix)) {
    const firstChar = withoutBlockPrefix.charAt(0);
    if (firstChar >= 'a' && firstChar <= 'z') {
      return firstChar.toUpperCase() + withoutBlockPrefix.slice(1);
    }
    return withoutBlockPrefix;
  }

  // Split camelCase, snake_case, kebab-case, and attached digits (e.g. party1, checkbox2, witness1Name)
  const spaced = withoutBlockPrefix
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d+)/g, '$1 $2')
    .replace(/(\d+)([a-zA-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!spaced) return trimmed;

  const words = spaced.split(' ');
  return words
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
      if (idx > 0 && LOWERCASE_CONNECTORS.has(lower)) return lower;
      if (/^\d+$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

const ORDER_DETAILS_SKIP_KEYS = new Set([
  'state',
  'source',
  'category',
  'maincategory',
  'subcategory',
  'legalgroup',
  'requesttype',
  'docketid',
  'sectionnumber',
  'sectionnumber1',
  'sectionnumber2',
  'sectionno',
  'sectionnum',
  'secnumber',
  'partnumber',
  'pagenumber',
  'stepnumber',
  'timestamp',
  'createdat',
  'updatedat',
  'receivedat',
  'submittedat',
  'submittedtimestampiso',
  'submittedtimestampist',
  'clienttimestamp',
  'servertimestamputc',
  'servertimestampist',
  'receivedtimestamputc',
  'receivedtimestampist',
  'clientname',
  'customername',
  'clientemail',
  'customeremail',
  'clientphone',
  'customerphone',
  'documenttitle',
  'servicetitle',
  'referencecode',
  'refcode',
  'stampdutyamount',
  'stampdutyvalue',
  'stampduty',
  ...PROOF_SCALAR_KEYS
]);

function shouldSkipOrderDetailsField(rawKey?: string, humanQuestion?: string): boolean {
  const kNorm = normKey(rawKey || '');
  const qNorm = normKey(humanQuestion || '');
  if (ORDER_DETAILS_SKIP_KEYS.has(kNorm) || ORDER_DETAILS_SKIP_KEYS.has(qNorm)) return true;
  if (/^sectionnumber\d*$/.test(kNorm) || /^sectionnumber\d*$/.test(qNorm)) return true;
  return false;
}

function isProofSectionHeading(rawHeading: string): boolean {
  const nk = normKey(rawHeading);
  if (!nk) return false;
  if (nk === 'part2') return false;
  return (
    PROOF_CONTAINER_KEYS.has(nk) ||
    nk.includes('proofofdocument') ||
    nk === 'proofdocument' ||
    nk === 'proofofdocuments' ||
    nk.includes('consentproof') ||
    nk === 'consentdata' ||
    nk === 'consentlog' ||
    nk === 'consentmetadata' ||
    nk === 'consentcheckboxes' ||
    nk === 'proofdata' ||
    nk === 'proofsummary'
  );
}

function isSubmissionOverviewHeading(rawHeading: string): boolean {
  const nk = normKey(rawHeading);
  return nk === 'submissionoverview' || nk.includes('submissionoverview');
}

function isOrderDetailsHeading(rawHeading: string): boolean {
  const nk = normKey(rawHeading);
  return nk === 'orderandformdetails' || nk === 'orderformdetails' || nk === 'orderdetails';
}

function isValidIsoOrDate(val: any): string {
  if (typeof val !== 'string' || !val.trim()) return '';
  const d = new Date(val.trim());
  if (Number.isNaN(d.getTime())) return '';
  return val.trim();
}

function resolveCanonicalSubmissionTimestamps(
  order: Order,
  directSource: Record<string, any> | null,
  lines: DirectDataLine[]
): { iso: string; ist: string; dateStr: string; timeStr: string } {
  const cp =
    (directSource?.consentProof && typeof directSource.consentProof === 'object'
      ? directSource.consentProof
      : null) ||
    (directSource?.proof && typeof directSource.proof === 'object' ? directSource.proof : null) ||
    (directSource?.proofOfDocument && typeof directSource.proofOfDocument === 'object'
      ? directSource.proofOfDocument
      : null) ||
    {};

  let lineOverviewIso = '';
  let lineOverviewIst = '';
  for (const ln of lines) {
    if (ln.type !== 'pair') continue;
    const lk = normKey(ln.label || '');
    if (!lineOverviewIso && (lk === 'submittedtimestampiso' || lk === 'servertimestamputc')) {
      lineOverviewIso = isValidIsoOrDate(ln.text);
    }
    if (!lineOverviewIst && (lk === 'submittedtimestampist' || lk === 'servertimestampist')) {
      if (ln.text && ln.text.trim()) lineOverviewIst = ln.text.trim();
    }
  }

  const candidateIso =
    isValidIsoOrDate(cp.serverTimestampUTC) ||
    isValidIsoOrDate(cp.server_timestamp_utc) ||
    isValidIsoOrDate(directSource?.serverTimestampUTC) ||
    isValidIsoOrDate(directSource?.server_timestamp_utc) ||
    isValidIsoOrDate(directSource?.submittedTimestampIso) ||
    isValidIsoOrDate(directSource?.submittedTimestampISO) ||
    isValidIsoOrDate(directSource?.submissionOverview?.submittedTimestampIso) ||
    isValidIsoOrDate(directSource?.submissionOverview?.submittedTimestampISO) ||
    lineOverviewIso ||
    isValidIsoOrDate(cp.clientTimestamp) ||
    isValidIsoOrDate(directSource?.clientTimestamp) ||
    isValidIsoOrDate(directSource?.timestamp) ||
    isValidIsoOrDate(directSource?.submittedAt) ||
    isValidIsoOrDate(directSource?.createdAt) ||
    isValidIsoOrDate(order.createdAt);

  const ist =
    (cp.serverTimestampIST && String(cp.serverTimestampIST).trim()) ||
    (directSource?.serverTimestampIST && String(directSource.serverTimestampIST).trim()) ||
    lineOverviewIst ||
    (candidateIso ? formatTimestampIST(candidateIso) : '');

  const dateStr = candidateIso ? formatDateStandard(candidateIso) : '';
  const timeStr = candidateIso ? formatTime12Hour(candidateIso) : '';

  return { iso: candidateIso, ist, dateStr, timeStr };
}

function buildQaDocumentFromDirectData(order: Order): QaDocument {
  const directSource = getDirectDataSource(order);
  const lines = buildDirectDataLines(directSource);
  const canonicalTs = resolveCanonicalSubmissionTimestamps(order, directSource, lines);

  const resolvedTitle = String(
    directSource?.formName ||
      directSource?.documentTitle ||
      directSource?.serviceTitle ||
      directSource?.serviceName ||
      order.formName ||
      order.legalData?.documentTitle ||
      order.registrationData?.serviceTitle ||
      ''
  );

  const overviewItems: QaItem[] = [];
  const overviewSeen = new Set<string>();
  const sections: QaSection[] = [];
  const sectionsByNormTitle = new Map<string, QaSection>();
  const sectionItemSeen = new Map<string, Set<string>>();
  let seenSubmissionOverview = false;

  const addQaItemToList = (
    list: QaItem[],
    seenSet: Set<string>,
    secPrefix: string,
    rawKey: string | undefined,
    question: string,
    answer: string
  ) => {
    const cleanQ = question.trim() || 'Detail';
    const cleanA = String(answer ?? '');
    const sig = `${normKey(cleanQ)}::${cleanA.trim()}`;
    if (seenSet.has(sig)) return;
    seenSet.add(sig);
    list.push({
      id: `${secPrefix}_item_${list.length + 1}`,
      ...(rawKey ? { key: rawKey } : {}),
      question: cleanQ,
      answer: cleanA
    });
  };

  type StackEntry = {
    depth: number;
    rawTitle: string;
    label: string;
    isWrapper: boolean;
    isSkippedSubtree?: boolean;
    isOverviewSection?: boolean;
    section: QaSection | null;
  };

  const stack: StackEntry[] = [];

  const isInsideSkippedSubtree = (): boolean => stack.some((e) => Boolean(e.isSkippedSubtree));

  const getActiveSectionEntry = (): StackEntry | null => {
    for (let j = stack.length - 1; j >= 0; j--) {
      if (!stack[j].isWrapper && (stack[j].section || stack[j].isOverviewSection)) {
        return stack[j];
      }
    }
    return null;
  };

  const getSubPrefixParts = (sectionDepth: number): string[] => {
    const parts: string[] = [];
    for (const entry of stack) {
      if (entry.depth <= sectionDepth) continue;
      if (entry.isWrapper || entry.isSkippedSubtree || entry.isOverviewSection) continue;
      if (INNER_LIST_WRAPPER_KEYS.has(normKey(entry.rawTitle))) continue;
      parts.push(entry.label);
    }
    return parts;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineDepth = line.depth ?? 0;

    // Pop stack entries at or deeper than current line depth
    while (stack.length > 0 && stack[stack.length - 1].depth >= lineDepth) {
      stack.pop();
    }

    // Skip anything inside an ignored Proof of Document / duplicate Submission Overview subtree
    if (isInsideSkippedSubtree()) {
      continue;
    }

    if (line.type === 'heading') {
      const rawHeading = line.text;
      const nkHeading = normKey(rawHeading);
      const humanHeading = formatHumanQuestionLabel(rawHeading) || rawHeading;

      // 1. Completely exclude Proof of Document / Consent Proof from View & Edit Q&A
      if (isProofSectionHeading(rawHeading) || isProofSectionHeading(humanHeading)) {
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: humanHeading,
          isWrapper: false,
          isSkippedSubtree: true,
          section: null
        });
        continue;
      }

      // 2. Submission Overview: render ONCE with only Submitted Timestamp ISO & Submitted Timestamp IST
      if (isSubmissionOverviewHeading(rawHeading) || isSubmissionOverviewHeading(humanHeading)) {
        if (!seenSubmissionOverview) {
          seenSubmissionOverview = true;
          const secKey = normKey('Submission Overview');
          const secId = `section_${sections.length + 1}`;
          const overviewSec: QaSection = {
            id: secId,
            title: 'Submission Overview',
            items: []
          };
          sections.push(overviewSec);
          sectionsByNormTitle.set(secKey, overviewSec);
          const secSeen = new Set<string>();
          sectionItemSeen.set(secId, secSeen);

          if (canonicalTs.iso) {
            addQaItemToList(
              overviewSec.items,
              secSeen,
              secId,
              'submittedTimestampIso',
              'Submitted Timestamp ISO',
              canonicalTs.iso
            );
          }
          if (canonicalTs.ist) {
            addQaItemToList(
              overviewSec.items,
              secSeen,
              secId,
              'submittedTimestampIst',
              'Submitted Timestamp IST',
              canonicalTs.ist
            );
          }
        }
        // Skip raw items inside Submission Overview (and any duplicate Submission Overview blocks below)
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: humanHeading,
          isWrapper: false,
          isSkippedSubtree: true,
          section: null
        });
        continue;
      }

      const next = lines[i + 1];
      const afterNext = lines[i + 2];
      const nextDepth = next?.depth ?? -1;
      const afterNextDepth = afterNext?.depth ?? -1;

      // Single long field emitted as heading + single paragraph at depth + 1
      if (
        next &&
        next.type === 'paragraph' &&
        nextDepth === lineDepth + 1 &&
        (!afterNext || afterNext.type !== 'paragraph' || afterNextDepth <= lineDepth)
      ) {
        const qLabel = formatHumanQuestionLabel(line.text);
        const activeSecEntry = lineDepth === 0 ? null : getActiveSectionEntry();
        if (!activeSecEntry || activeSecEntry.isOverviewSection || !activeSecEntry.section) {
          if (!shouldSkipOrderDetailsField(line.text, qLabel)) {
            addQaItemToList(overviewItems, overviewSeen, 'overview', line.text, qLabel, next.text);
          }
        } else {
          const subParts = getSubPrefixParts(activeSecEntry.depth);
          const fullQ = subParts.length > 0 ? `${subParts.join(' — ')} — ${qLabel}` : qLabel;
          let secSeen = sectionItemSeen.get(activeSecEntry.section.id);
          if (!secSeen) {
            secSeen = new Set<string>();
            sectionItemSeen.set(activeSecEntry.section.id, secSeen);
          }
          addQaItemToList(activeSecEntry.section.items, secSeen, activeSecEntry.section.id, line.text, fullQ, next.text);
        }
        i += 1;
        continue;
      }

      // Check if this heading is a pure wrapper container (followed immediately by deeper headings, or an inner list wrapper like 'fields')
      const nextIsDeeperHeading = Boolean(next && next.type === 'heading' && nextDepth > lineDepth);
      const isContainerWrapper =
        INNER_LIST_WRAPPER_KEYS.has(nkHeading) ||
        (CONTAINER_WRAPPER_KEYS.has(nkHeading) && nextIsDeeperHeading);

      if (isContainerWrapper) {
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: humanHeading,
          isWrapper: true,
          section: null
        });
        continue;
      }

      // Route explicit Order & Form Details blocks into overviewItems with the exact field filter
      if (isOrderDetailsHeading(rawHeading) || isOrderDetailsHeading(humanHeading)) {
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: humanHeading,
          isWrapper: false,
          isOverviewSection: true,
          section: null
        });
        continue;
      }

      const existingSectionEntry = getActiveSectionEntry();
      if (!existingSectionEntry) {
        // Reuse existing top-level section with the same normalized title so copied/duplicated blocks never create duplicate cards
        const secNorm = normKey(humanHeading);
        let targetSection = sectionsByNormTitle.get(secNorm);
        if (!targetSection) {
          const secId = `section_${sections.length + 1}`;
          targetSection = {
            id: secId,
            title: humanHeading,
            items: []
          };
          sections.push(targetSection);
          sectionsByNormTitle.set(secNorm, targetSection);
          sectionItemSeen.set(secId, new Set<string>());
        }
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: humanHeading,
          isWrapper: false,
          section: targetSection
        });
      } else {
        // Nested sub-heading inside the active section (e.g. Boundaries inside Property Details, Address inside First Party Details)
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: humanHeading,
          isWrapper: false,
          section: null
        });
      }
      continue;
    }

    if (line.type === 'pair') {
      const rawKey = line.label || 'Detail';
      const qLabel = formatHumanQuestionLabel(rawKey) || rawKey;
      const activeSecEntry = lineDepth === 0 ? null : getActiveSectionEntry();

      if (!activeSecEntry || activeSecEntry.isOverviewSection || !activeSecEntry.section) {
        if (!shouldSkipOrderDetailsField(rawKey, qLabel)) {
          let valToUse = line.text;
          const qNorm = normKey(qLabel);
          if (qNorm === 'submitteddate' && canonicalTs.dateStr) {
            valToUse = canonicalTs.dateStr;
          } else if (qNorm === 'submittedtime' && canonicalTs.timeStr) {
            valToUse = canonicalTs.timeStr;
          }
          addQaItemToList(overviewItems, overviewSeen, 'overview', rawKey, qLabel, valToUse);
        }
      } else {
        const subParts = getSubPrefixParts(activeSecEntry.depth);
        const fullQ = subParts.length > 0 ? `${subParts.join(' — ')} — ${qLabel}` : qLabel;
        let secSeen = sectionItemSeen.get(activeSecEntry.section.id);
        if (!secSeen) {
          secSeen = new Set<string>();
          sectionItemSeen.set(activeSecEntry.section.id, secSeen);
        }
        addQaItemToList(activeSecEntry.section.items, secSeen, activeSecEntry.section.id, rawKey, fullQ, line.text);
      }
      continue;
    }

    if (line.type === 'paragraph') {
      const activeSecEntry = lineDepth === 0 ? null : getActiveSectionEntry();
      if (!activeSecEntry || activeSecEntry.isOverviewSection || !activeSecEntry.section) {
        const qLabel = `Detail ${overviewItems.length + 1}`;
        addQaItemToList(overviewItems, overviewSeen, 'overview', undefined, qLabel, line.text);
      } else {
        const subParts = getSubPrefixParts(activeSecEntry.depth);
        const itemNum = activeSecEntry.section.items.length + 1;
        const fullQ = subParts.length > 0 ? `${subParts.join(' — ')} — Item ${itemNum}` : `Item ${itemNum}`;
        let secSeen = sectionItemSeen.get(activeSecEntry.section.id);
        if (!secSeen) {
          secSeen = new Set<string>();
          sectionItemSeen.set(activeSecEntry.section.id, secSeen);
        }
        addQaItemToList(activeSecEntry.section.items, secSeen, activeSecEntry.section.id, undefined, fullQ, line.text);
      }
    }
  }

  // Ensure kept Order & Form Details fields (Order ID, Form Name, Submitted Date, Submitted Time) are present if omitted
  const ensureOverviewField = (rawKey: string, question: string, value: any) => {
    if (value === undefined || value === null || String(value).trim() === '') return;
    const nk = normKey(rawKey);
    const qnk = normKey(question);
    const alreadyPresent = overviewItems.some(
      (it) => normKey(it.key || '') === nk || normKey(it.question) === qnk
    );
    if (!alreadyPresent) {
      addQaItemToList(overviewItems, overviewSeen, 'overview', rawKey, question, String(value));
    }
  };

  ensureOverviewField('id', 'Order ID', order.id);
  ensureOverviewField('formName', 'Form Name', order.formName);
  if (canonicalTs.dateStr) ensureOverviewField('submittedDate', 'Submitted Date', canonicalTs.dateStr);
  if (canonicalTs.timeStr) ensureOverviewField('submittedTime', 'Submitted Time', canonicalTs.timeStr);

  const nonEmptySections = sections.filter((s) => s.items.length > 0);
  const finalSections: QaSection[] = [];

  if (overviewItems.length > 0) {
    finalSections.push({
      id: 'section_1',
      title: 'Order & Form Details',
      items: overviewItems
    });
  }

  nonEmptySections.forEach((sec) => {
    const newId = `section_${finalSections.length + 1}`;
    finalSections.push({
      ...sec,
      id: newId,
      items: sec.items.map((it, idx) => ({
        ...it,
        id: `${newId}_item_${idx + 1}`
      }))
    });
  });

  return {
    title: resolvedTitle,
    sections: finalSections,
    extractorVersion: CURRENT_QA_EXTRACTOR_VERSION
  };
}

/**
 * Extracts clean, deduplicated Form Questions & Answers matching Direct Data,
 * formatted cleanly into Question -> Answer sections for View and Edit.
 */
export function extractOrderQaDocument(order: Order): QaDocument {
  if (!order) {
    return { title: '', sections: [] };
  }

  const raw =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient(order.rawPayload as Record<string, any>)
      : {};

  // Honor saved admin edits created with the current v4 extractor
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    const savedVersion = Number(raw.qaDocument.extractorVersion || 0);
    if (savedVersion >= CURRENT_QA_EXTRACTOR_VERSION) {
      return {
        title: String(raw.qaDocument.title ?? order.formName ?? ''),
        extractorVersion: savedVersion,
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
  }

  return buildQaDocumentFromDirectData(order);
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
    extractorVersion: CURRENT_QA_EXTRACTOR_VERSION,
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
