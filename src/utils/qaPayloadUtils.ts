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
import { isInternalTechLeakKey } from './documentQualityGuard';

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
  'stepstatus',
  'showstatus',
  'showstatusbox',
  'datahash',
  'forhash',
  'payloadhash',
  'formatstatus',
  'formaterror',
  'formatattempts',
  'formatnextretryat',
  'formatteddoc',
  'formattedat',
  'proofreadmeta',
  'autocorrectedcount',
  'autocorrecteditems',
  'remainingmistakes',
  'aivalue',
  'originalvalue',
  'fallbackused',
  'model',
  'provider',
  'source',
  'sourceproofofidentity',
  'canonicalattachments',
  'canonicalesign',
  'esignstatus',
  'edithistory',
  'editreport',
  'auditlog',
  'partyblocks',
  'partyblock',
  'clausesproof',
  'scheduleitems',
  'executionblocks'
]);

function isInternalShowStatusToken(val: unknown): boolean {
  const s = String(val ?? '').trim();
  if (!s) return false;
  const nk = normKey(s);
  if (nk === 'showstatus' || nk === 'showstatusbox') return true;
  if (/^show\s*status(?:\s*box)?$/i.test(s)) return true;
  return isInternalTechLeakKey(s);
}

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
  'aimodel',
  'aiformattedat',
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
  'stepstatus',
  'showstatus',
  'showstatusbox',
  'datahash',
  'forhash',
  'payloadhash',
  'recordhash',
  'formatstatus',
  'formaterror',
  'formatattempts',
  'formatnextretryat',
  'formatteddoc',
  'formattedat',
  'proofreadmeta',
  'autocorrectedcount',
  'autocorrecteditems',
  'remainingmistakes',
  'aivalue',
  'originalvalue',
  'fallbackused',
  'model',
  'provider',
  'source',
  'sourceproofofidentity',
  'canonicalattachments',
  'canonicalesign',
  'esignstatus',
  'edithistory',
  'editreport',
  'auditlog',
  'partyblocks',
  'partyblock',
  'clausesproof',
  'scheduleitems',
  'executionblocks'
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
  'pages',
  'formpages',
  'wizardpages',
  'pagegroups',
  'steps',
  'formsteps',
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
    const origHasStructuredForm = Boolean(
      orig.pages ||
        orig.formPages ||
        orig.wizardPages ||
        orig.pageGroups ||
        orig.steps ||
        orig.formSteps ||
        orig.blocks ||
        orig.structuredBlocks ||
        orig.documentSections ||
        orig.sections ||
        orig.party1 ||
        orig.legalData ||
        orig.registrationData
    );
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
            ['documentsections', 'structuredblocks', 'pages', 'steps', 'formpages', 'formdata', 'answers', 'extrafields', 'customfields', 'submittedinputs'].includes(nk) ||
            (!origHasStructuredForm && (nk === 'legaldata' || nk === 'registrationdata'));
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

const CURRENT_QA_EXTRACTOR_VERSION = 5;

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
  'pages',
  'formpages',
  'wizardpages',
  'pagegroups',
  'sections',
  'steps',
  'formsteps',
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
      const isSectionLikeHeading =
        nkHeading === 'clauses' ||
        nkHeading === 'mainterms' ||
        nkHeading === 'terms' ||
        nkHeading === 'termsandconditions' ||
        nkHeading === 'declarations' ||
        nkHeading === 'checkboxes' ||
        nkHeading === 'witnesses' ||
        nkHeading === 'witnessdetails';
      if (
        !(isSectionLikeHeading && !getActiveSectionEntry()) &&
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

      // Detect explicit page prefix on raw section headings (Page 1, step_2, block3_..., First Page, etc.)
      let sectionHeadingText = humanHeading;
      const blockHeadingMatch = rawHeading.trim().match(/^block[_\-\s]*(\d+)(?:[_\-\s:—]+(.*))?$/i);
      const pageHeadingMatch = rawHeading.trim().match(/^page[_\-\s]*(\d+)(?:[_\-\s:—]+(.*))?$/i);
      const stepHeadingMatch = rawHeading.trim().match(/^step[_\-\s]*(\d+)(?:[_\-\s:—]+(.*))?$/i);
      if (pageHeadingMatch) {
        const pSub = pageHeadingMatch[2] ? formatHumanQuestionLabel(pageHeadingMatch[2]) : '';
        sectionHeadingText = pSub ? `Page ${pageHeadingMatch[1]} — ${pSub}` : `Page ${pageHeadingMatch[1]}`;
      } else if (stepHeadingMatch) {
        const sSub = stepHeadingMatch[2] ? formatHumanQuestionLabel(stepHeadingMatch[2]) : '';
        sectionHeadingText = sSub ? `Page ${stepHeadingMatch[1]} — ${sSub}` : `Page ${stepHeadingMatch[1]}`;
      } else if (blockHeadingMatch) {
        const bSub = blockHeadingMatch[2] ? formatHumanQuestionLabel(blockHeadingMatch[2]) : '';
        sectionHeadingText = bSub ? `Page ${blockHeadingMatch[1]} — ${bSub}` : `Page ${blockHeadingMatch[1]}`;
      }

      // Check if this heading is a pure wrapper container (followed immediately by deeper headings, contains nested headings, or an inner list wrapper like 'fields')
      const existingBeforeContainer = getActiveSectionEntry();
      const nextIsDeeperHeading = Boolean(next && next.type === 'heading' && nextDepth > lineDepth);
      let hasDescendantHeading = nextIsDeeperHeading;
      if (!hasDescendantHeading && CONTAINER_WRAPPER_KEYS.has(nkHeading)) {
        for (let k = i + 1; k < lines.length; k++) {
          const kd = lines[k].depth ?? 0;
          if (kd <= lineDepth) break;
          if (lines[k].type === 'heading' && kd > lineDepth) {
            hasDescendantHeading = true;
            break;
          }
        }
      }
      const isNestedSectionsWrapper =
        Boolean(existingBeforeContainer) &&
        (nkHeading === 'sections' || nkHeading === 'subsections' || nkHeading === 'blocks' || nkHeading === 'pages') &&
        nextIsDeeperHeading;
      const isContainerWrapper =
        INNER_LIST_WRAPPER_KEYS.has(nkHeading) ||
        isNestedSectionsWrapper ||
        (CONTAINER_WRAPPER_KEYS.has(nkHeading) && hasDescendantHeading);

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

      const existingSectionEntry = existingBeforeContainer;
      if (!existingSectionEntry) {
        // Reuse existing top-level section with the same normalized title so copied/duplicated blocks never create duplicate cards
        const secNorm = normKey(sectionHeadingText);
        let targetSection = sectionsByNormTitle.get(secNorm);
        if (!targetSection) {
          const secId = `section_${sections.length + 1}`;
          targetSection = {
            id: secId,
            title: sectionHeadingText,
            items: []
          };
          sections.push(targetSection);
          sectionsByNormTitle.set(secNorm, targetSection);
          sectionItemSeen.set(secId, new Set<string>());
        }
        stack.push({
          depth: lineDepth,
          rawTitle: rawHeading,
          label: sectionHeadingText,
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

const QA_ORDER_DETAILS_VIEW_REMOVE_KEYS = new Set([
  'orderid',
  'id',
  'docketid',
  'formname',
  'formtype',
  'documenttitle',
  'documenttype',
  'doctype',
  'servicetitle',
  'servicename',
  'sectionname',
  'sectiontitle',
  'sectionnumber',
  'partname',
  'referencecode',
  'refcode',
  'legalgroup',
  'subcategory',
  'maincategory',
  'source',
  'requesttype',
  'showstatus',
  'showstatusbox'
]);

const QA_RAW_FLAG_KEYS = new Set([
  'tickstatus',
  'checkboxstatus',
  'acceptstatus',
  'agreestatus',
  'isticked',
  'ticked',
  'ischecked',
  'checked',
  'isaccepted',
  'isagreed',
  'isconfirmed',
  'stepcompleted',
  'iscompleted',
  'completed',
  'isvalid',
  'valid',
  'touched',
  'dirty',
  'filled',
  'isfilled',
  'rawlabel',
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
  'stepstatus',
  'status',
  'orderindex',
  'stepindex',
  'pagenumber',
  'stepnumber',
  'sectionnumber',
  'actionevent',
  'noticeversion',
  'draftreferenceid',
  'consentid',
  'ipaddress',
  'useragent',
  'allaccepted',
  'signatureverified',
  'hmacverified',
  'hmac',
  'hmacsignature',
  'isdecrypted',
  'aiformatted',
  'aimodel',
  'aiformattedat',
  'statutoryarticle',
  'datahash',
  'forhash',
  'payloadhash',
  'formatstatus',
  'formaterror',
  'formatattempts',
  'formatnextretryat',
  'formatteddoc',
  'formattedat',
  'proofreadmeta',
  'autocorrectedcount',
  'autocorrecteditems',
  'remainingmistakes',
  'aivalue',
  'originalvalue',
  'fallbackused',
  'model',
  'provider',
  'source',
  'sourceproofofidentity',
  'canonicalattachments',
  'canonicalesign',
  'esignstatus',
  'edithistory',
  'editreport',
  'auditlog',
  'partyblocks',
  'partyblock',
  'clausesproof',
  'scheduleitems',
  'executionblocks'
]);

const QA_EXTRA_CLUTTER_TIME_KEYS = new Set([
  'createdat',
  'updatedat',
  'receivedat',
  'submittedat',
  'timestamp',
  'clienttimestamp',
  'servertimestamputc',
  'servertimestampist',
  'receivedtimestamputc',
  'receivedtimestampist',
  'ordertime',
  'orderdate',
  'submittedon',
  'submissiondate',
  'submissiontime',
  'datetime',
  'dateandtime',
  'time',
  'generatedat',
  'formattedat',
  'createddate',
  'createdtime',
  'modifiedat',
  'verifiedat',
  'decryptiontime',
  'processingtime',
  'executiontimestamp',
  'consenttimestamp',
  'submitteddateandtime',
  'submitteddatetime'
]);

const QA_SINGLETON_ALIAS_MAP: Record<string, string> = {
  totalprice: 'total_price',
  totalamount: 'total_price',
  payableamount: 'total_price',
  ordertotal: 'total_price',
  grandtotal: 'total_price',
  finalamount: 'total_price',
  amountpaid: 'total_price',
  date: 'exec_date',
  executiondate: 'exec_date',
  submitteddate: 'submitted_date',
  submittedtime: 'submitted_time',
  documentcategory: 'doc_category',
  category: 'doc_category',
  categoryname: 'doc_category',
  rentcategory: 'doc_category',
  leasecategory: 'doc_category',
  affidavitcategory: 'doc_category',
  noccategory: 'doc_category',
  agreementcategory: 'doc_category',
  state: 'state_ut',
  stateut: 'state_ut',
  stateunionterritory: 'state_ut',
  stateorut: 'state_ut',
  stateorunionterritory: 'state_ut',
  statename: 'state_ut',
  jurisdictionstate: 'state_ut',
  stampstate: 'state_ut',
  stamppapervalue: 'stamp_value',
  stampdutyvalue: 'stamp_value',
  stampdutyamount: 'stamp_value',
  stampvalue: 'stamp_value',
  stampamount: 'stamp_value',
  estampvalue: 'stamp_value',
  stampduty: 'stamp_value',
  stampdutypaidby: 'stamp_paid_by',
  whopaysstampduty: 'stamp_paid_by',
  stamppaidby: 'stamp_paid_by',
  stampdutybearer: 'stamp_paid_by',
  dutypaidby: 'stamp_paid_by',
  stampdutywhichwaspaid: 'stamp_paid_by',
  paidby: 'stamp_paid_by',
  submittedtimestampiso: 'submitted_ts_iso',
  submittedtimestampist: 'submitted_ts_ist'
};

function parsePageTitleParts(rawTitle: string): { pageNum: number | null; subtitle: string } {
  const clean = String(rawTitle || '').trim();
  const wordNumMap: Record<string, number> = {
    first: 1, one: 1,
    second: 2, two: 2,
    third: 3, three: 3,
    fourth: 4, four: 4,
    fifth: 5, five: 5,
    sixth: 6, six: 6,
    seventh: 7, seven: 7,
    eighth: 8, eight: 8,
    ninth: 9, nine: 9,
    tenth: 10, ten: 10
  };

  let m = clean.match(/^(?:page|step|part)\s*(\d+)\b(?:\s*[—:\-]\s*(.*))?$/i);
  if (m) {
    return { pageNum: Number(m[1]), subtitle: String(m[2] || '').trim() };
  }
  m = clean.match(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s*page\b(?:\s*[—:\-]\s*(.*))?$/i);
  if (m) {
    return { pageNum: wordNumMap[m[1].toLowerCase()] || null, subtitle: String(m[2] || '').trim() };
  }
  return { pageNum: null, subtitle: clean };
}

function normalizePageSubtitle(rawSubtitle: string): string {
  const clean = String(rawSubtitle || '').trim();
  const nk = normKey(clean);
  if (!nk) return '';
  if (
    nk === 'orderformdetails' ||
    nk === 'orderandformdetails' ||
    nk === 'orderdetails'
  ) {
    return 'Order & Form Details';
  }
  if (
    nk === 'documentcategorystateandstampsection' ||
    nk === 'documentcategorystatestampsection' ||
    nk === 'documentcategoryandstampsection' ||
    nk === 'documentcategorystampsection' ||
    nk === 'documentcategory' ||
    nk === 'stampandstatedetails' ||
    nk === 'stamppaperdetails' ||
    (nk.startsWith('documentcategory') && (nk.includes('stamp') || nk.includes('state')))
  ) {
    return 'Document Category';
  }
  if (nk === 'party1' || nk === 'firstparty' || nk === 'firstpartydetails' || nk === 'legaldataparty1') {
    return 'First Party Details';
  }
  if (nk === 'party2' || nk === 'secondparty' || nk === 'secondpartydetails' || nk === 'legaldataparty2') {
    return 'Second Party Details';
  }
  if (nk === 'witnesses' || nk === 'witnessdetails' || nk === 'witnessexecutionmode' || nk === 'witnessandexecutionmode') {
    return 'Witness & Execution Mode';
  }
  if (
    nk !== 'submissionoverview' &&
    (nk === 'termsandconditions' ||
      nk === 'termsconditions' ||
      nk === 'termsinputs' ||
      nk === 'termsandinputs' ||
      nk === 'documenttermsandconditions' ||
      nk === 'generaltermsandconditions' ||
      nk === 'leaseterms' ||
      nk === 'leasetermsandconditions' ||
      nk === 'commercialleaseterms' ||
      nk === 'commercialterms' ||
      nk === 'commercialtermsandconditions' ||
      nk === 'rentalterms' ||
      nk === 'rentaltermsandconditions' ||
      (nk.includes('terms') && !nk.includes('paymentterms') && !nk.includes('overview')))
  ) {
    return 'Lease Terms & Conditions';
  }
  if (nk === 'submissionoverview' || nk.includes('submissionoverview')) {
    return 'Submission Overview';
  }
  return clean;
}

function isQaRawFlagQuestion(rawKey: string, question: string): boolean {
  const kNorm = normKey(rawKey);
  const qNorm = normKey(question);
  if (QA_RAW_FLAG_KEYS.has(kNorm) || QA_RAW_FLAG_KEYS.has(qNorm)) return true;
  if (/^checkbox\d+$/.test(kNorm) || /^checkbox\d+$/.test(qNorm)) return true;
  if (/^tickstatus\d*$/.test(kNorm) || /^tickstatus\d*$/.test(qNorm)) return true;
  if (/^sectionname\d*$/.test(kNorm) || /^sectionname\d*$/.test(qNorm)) return true;

  const parenMatch = question.match(/\(([^)]+)\)\s*$/);
  if (parenMatch) {
    const insideNorm = normKey(parenMatch[1]);
    if (
      QA_RAW_FLAG_KEYS.has(insideNorm) ||
      insideNorm === 'accepted' ||
      insideNorm === 'agreed' ||
      insideNorm === 'confirmed'
    ) {
      return true;
    }
  }
  return false;
}

function cleanQaQuestionLabel(rawQ: string): string {
  return String(rawQ || '')
    .trim()
    .replace(/^(?:legal\s*data|form\s*data|registration\s*data|raw\s*payload|direct\s*data)\s*[—\-:]\s*/i, '')
    .trim() || String(rawQ || '').trim();
}

function cleanQaAnswerValue(rawAnswer: string, isTermsSection: boolean): string {
  const trimmed = String(rawAnswer ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower === 'ticked (checked)' ||
    lower === 'ticked' ||
    lower === 'checked' ||
    lower === 'checkbox checked' ||
    lower === '[x]' ||
    lower === 'true'
  ) {
    return isTermsSection ? 'Confirmed' : 'Yes';
  }
  if (lower === 'unticked (unchecked)' || lower === 'unchecked' || lower === 'unticked' || lower === 'false') {
    return isTermsSection ? 'Not Confirmed' : 'No';
  }
  return trimmed
    .replace(/\s*\(?(?:ticked\s*\(checked\)|tick\s*status\s*:\s*checked)\)?/gi, '')
    .trim();
}

function normValSig(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[₹,\s]+/g, ' ')
    .trim();
}

function getLeafQuestionNorm(question: string): string {
  const parts = String(question || '')
    .split(/\s*[—\-:]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const last = parts.length > 0 ? parts[parts.length - 1] : question;
  return normKey(last);
}

export function normalizeQaDocumentSystematic(
  baseDoc: QaDocument,
  order: Order,
  mode: 'view' | 'edit' = 'edit'
): QaDocument {
  const directSource = getDirectDataSource(order);
  const canonicalTs = resolveCanonicalSubmissionTimestamps(
    order,
    directSource,
    buildDirectDataLines(directSource)
  );
  const raw = directSource || {};

  const usedSingletons = new Map<string, string>();
  const globalSeenClauseTexts = new Set<string>();
  const explicitLeafPairs = new Set<string>();
  const bucketSeenPairs = new Map<string, Set<string>>();

  type BucketEntry = {
    bucketKey: string;
    pageNum: number | null;
    subtitle: string;
    items: QaItem[];
  };
  const bucketMap = new Map<string, BucketEntry>();
  const bucketOrder: string[] = [];

  const getOrCreateBucket = (bucketKey: string, pageNum: number | null, subtitle: string): BucketEntry => {
    let b = bucketMap.get(bucketKey);
    if (!b) {
      b = { bucketKey, pageNum, subtitle, items: [] };
      bucketMap.set(bucketKey, b);
      bucketOrder.push(bucketKey);
    } else if (pageNum !== null && b.pageNum === null) {
      b.pageNum = pageNum;
    }
    return b;
  };

  const getBucketSeenSet = (bucketKey: string): Set<string> => {
    let s = bucketSeenPairs.get(bucketKey);
    if (!s) {
      s = new Set<string>();
      bucketSeenPairs.set(bucketKey, s);
    }
    return s;
  };

  const orderDetailsBucket = getOrCreateBucket('__order_details__', null, 'Order & Form Details');

  const hasExplicitPages = baseDoc.sections.some((sec) => {
    const { pageNum, subtitle } = parsePageTitleParts(sec.title);
    const nk = normKey(normalizePageSubtitle(subtitle));
    return pageNum !== null && nk !== 'orderformdetails' && nk !== 'submissionoverview';
  });

  // Identify existing Document Category page (if Direct Data already placed it on e.g. Page 1)
  let existingDocCatBucketKey: string | null = null;
  let existingDocCatPageNum: number | null = null;
  let existingDocCatSub: string = 'Document Category';
  for (const sec of baseDoc.sections) {
    const { pageNum, subtitle } = parsePageTitleParts(sec.title);
    const normSub = normalizePageSubtitle(subtitle);
    const hasDocCatField = sec.items.some((it) => {
      const sId = QA_SINGLETON_ALIAS_MAP[normKey(it.key || '')] || QA_SINGLETON_ALIAS_MAP[normKey(it.question || '')];
      return sId === 'doc_category' || sId === 'state_ut' || sId === 'stamp_value' || sId === 'stamp_paid_by';
    });
    if (normKey(normSub) === 'documentcategory' || (pageNum !== null && hasDocCatField)) {
      existingDocCatPageNum = pageNum;
      existingDocCatSub = normSub || 'Document Category';
      existingDocCatBucketKey = pageNum !== null ? `page_${pageNum}_${normKey(existingDocCatSub)}` : 'sub_documentcategory';
      break;
    }
  }
  const getDocCategoryBucket = (): BucketEntry => {
    if (existingDocCatBucketKey) {
      const matchExisting = bucketOrder.find((bk) => {
        const b = bucketMap.get(bk);
        return b && ((existingDocCatPageNum !== null && b.pageNum === existingDocCatPageNum) || bk === existingDocCatBucketKey);
      });
      if (matchExisting) return bucketMap.get(matchExisting)!;
    }
    return getOrCreateBucket(existingDocCatBucketKey || 'sub_documentcategory', existingDocCatPageNum, existingDocCatSub);
  };

  const trySetSingleton = (
    singletonId: string,
    targetBucket: BucketEntry,
    rawKey: string,
    canonicalQuestion: string,
    answer: string
  ): boolean => {
    const cleanA = String(answer ?? '').trim();
    if (!cleanA) return false;
    if (usedSingletons.has(singletonId)) return false;
    usedSingletons.set(singletonId, cleanA);
    const valSig = normValSig(cleanA);
    getBucketSeenSet(targetBucket.bucketKey).add(`${normKey(canonicalQuestion)}::${valSig}`);
    explicitLeafPairs.add(`${normKey(canonicalQuestion)}::${valSig}`);
    targetBucket.items.push({
      id: `item_${targetBucket.items.length + 1}`,
      key: rawKey,
      question: canonicalQuestion,
      answer: cleanA
    });
    return true;
  };

  // Process Order & Form Details and explicit numbered pages FIRST, then unnumbered/mirror sections SECOND
  const orderedInputSections = [...baseDoc.sections].sort((a, b) => {
    const pa = parsePageTitleParts(a.title);
    const pb = parsePageTitleParts(b.title);
    const aOv = pa.pageNum === null && normKey(normalizePageSubtitle(pa.subtitle)) === 'orderformdetails';
    const bOv = pb.pageNum === null && normKey(normalizePageSubtitle(pb.subtitle)) === 'orderformdetails';
    if (aOv && !bOv) return -1;
    if (!aOv && bOv) return 1;
    if (pa.pageNum !== null && pb.pageNum === null) return -1;
    if (pa.pageNum === null && pb.pageNum !== null) return 1;
    if (pa.pageNum !== null && pb.pageNum !== null) return pa.pageNum - pb.pageNum;
    return 0;
  });

  const MIRROR_WRAPPER_SUB_KEYS = new Set(['legaldata', 'registrationdata', 'formdata', 'clauses']);

  for (const sec of orderedInputSections) {
    const { pageNum, subtitle: rawSub } = parsePageTitleParts(sec.title);
    const normSub = normalizePageSubtitle(rawSub);
    const subNormKey = normKey(normSub);
    const isOrderDetails = pageNum === null && subNormKey === 'orderformdetails';
    const isSubmissionOverview = pageNum === null && subNormKey === 'submissionoverview';
    const isTermsSection = subNormKey === 'leasetermsconditions';
    const isSyntheticMirrorSec = hasExplicitPages && pageNum === null && MIRROR_WRAPPER_SUB_KEYS.has(subNormKey);
    if (isInternalShowStatusToken(sec.title) || isInternalShowStatusToken(normSub)) continue;

    let effectiveBucketKey = '__order_details__';
    let effectivePageNum: number | null = pageNum;
    let effectiveSubtitle = normSub || sec.title;

    if (isOrderDetails) {
      effectiveBucketKey = '__order_details__';
    } else if (isSubmissionOverview) {
      effectiveBucketKey = '__submission_overview__';
    } else if (pageNum !== null) {
      const existingSamePage = bucketOrder.find((bk) => bucketMap.get(bk)?.pageNum === pageNum);
      effectiveBucketKey = existingSamePage || `page_${pageNum}_${subNormKey || 'page'}`;
    } else if (hasExplicitPages && (isSyntheticMirrorSec || subNormKey === 'documentcategory')) {
      if (subNormKey === 'documentcategory') {
        const docB = getDocCategoryBucket();
        effectiveBucketKey = docB.bucketKey;
        effectivePageNum = docB.pageNum;
        effectiveSubtitle = docB.subtitle;
      } else {
        effectiveBucketKey = '__order_details__';
      }
    } else {
      // If an unnumbered section matches an explicit numbered page's subtitle, merge into that Page N
      const matchingNumbered = hasExplicitPages
        ? bucketOrder.find((bk) => {
            const b = bucketMap.get(bk);
            return b && b.pageNum !== null && subNormKey && normKey(b.subtitle) === subNormKey;
          })
        : undefined;
      if (matchingNumbered) {
        const mb = bucketMap.get(matchingNumbered)!;
        effectiveBucketKey = mb.bucketKey;
        effectivePageNum = mb.pageNum;
        effectiveSubtitle = mb.subtitle;
      } else {
        effectiveBucketKey = `sub_${subNormKey || sec.id}`;
        if (subNormKey === 'legaldata' || subNormKey === 'registrationdata' || subNormKey === 'formdata') {
          effectiveSubtitle = 'Document Details';
        }
      }
    }

    for (const item of sec.items) {
      const rawKey = item.key || '';
      const cleanedQ = cleanQaQuestionLabel(item.question || '');
      const kNorm = normKey(rawKey);
      const qNorm = normKey(cleanedQ);
      if (!cleanedQ) continue;

      if (isInternalShowStatusToken(rawKey) || isInternalShowStatusToken(cleanedQ)) continue;
      if (isQaRawFlagQuestion(rawKey, cleanedQ)) continue;

      if ((isOrderDetails || isSyntheticMirrorSec) && mode === 'view') {
        if (QA_ORDER_DETAILS_VIEW_REMOVE_KEYS.has(kNorm) || QA_ORDER_DETAILS_VIEW_REMOVE_KEYS.has(qNorm)) {
          continue;
        }
      } else if ((isOrderDetails || isSyntheticMirrorSec) && mode === 'edit') {
        if (kNorm === 'sectionname' || qNorm === 'sectionname' || /^sectionname\d*$/.test(kNorm)) {
          continue;
        }
      }

      const singletonId = QA_SINGLETON_ALIAS_MAP[kNorm] || QA_SINGLETON_ALIAS_MAP[qNorm];
      if (singletonId) {
        const cleanedA = cleanQaAnswerValue(item.answer, false);
        if (singletonId === 'total_price') {
          trySetSingleton('total_price', orderDetailsBucket, 'totalPrice', 'Total Price', cleanedA);
        } else if (singletonId === 'exec_date') {
          trySetSingleton('exec_date', orderDetailsBucket, 'date', 'Date', cleanedA);
        } else if (singletonId === 'submitted_date') {
          trySetSingleton('submitted_date', orderDetailsBucket, 'submittedDate', 'Submitted Date', canonicalTs.dateStr || cleanedA);
        } else if (singletonId === 'submitted_time') {
          trySetSingleton('submitted_time', orderDetailsBucket, 'submittedTime', 'Submitted Time', canonicalTs.timeStr || cleanedA);
        } else if (singletonId === 'doc_category') {
          const docCatBucket = effectiveBucketKey.startsWith('page_')
            ? getOrCreateBucket(effectiveBucketKey, effectivePageNum, effectiveSubtitle || 'Document Category')
            : getDocCategoryBucket();
          if (effectiveBucketKey.startsWith('page_')) existingDocCatBucketKey = effectiveBucketKey;
          trySetSingleton('doc_category', docCatBucket, 'documentCategory', 'Document Category', cleanedA);
        } else if (singletonId === 'state_ut') {
          const docCatBucket = effectiveBucketKey.startsWith('page_')
            ? getOrCreateBucket(effectiveBucketKey, effectivePageNum, effectiveSubtitle || 'Document Category')
            : getDocCategoryBucket();
          if (effectiveBucketKey.startsWith('page_')) existingDocCatBucketKey = effectiveBucketKey;
          trySetSingleton('state_ut', docCatBucket, 'state', 'State / Union Territory', cleanedA);
        } else if (singletonId === 'stamp_value') {
          const docCatBucket = effectiveBucketKey.startsWith('page_')
            ? getOrCreateBucket(effectiveBucketKey, effectivePageNum, effectiveSubtitle || 'Document Category')
            : getDocCategoryBucket();
          if (effectiveBucketKey.startsWith('page_')) existingDocCatBucketKey = effectiveBucketKey;
          trySetSingleton('stamp_value', docCatBucket, 'stampPaperValue', 'Stamp Paper Value', cleanedA);
        } else if (singletonId === 'stamp_paid_by') {
          const docCatBucket = effectiveBucketKey.startsWith('page_')
            ? getOrCreateBucket(effectiveBucketKey, effectivePageNum, effectiveSubtitle || 'Document Category')
            : getDocCategoryBucket();
          if (effectiveBucketKey.startsWith('page_')) existingDocCatBucketKey = effectiveBucketKey;
          trySetSingleton('stamp_paid_by', docCatBucket, 'stampDutyPaidBy', 'Stamp Duty Paid By', cleanedA);
        } else if (singletonId === 'submitted_ts_iso') {
          const ovBucket = getOrCreateBucket('__submission_overview__', null, 'Submission Overview');
          trySetSingleton('submitted_ts_iso', ovBucket, 'submittedTimestampIso', 'Submitted Timestamp ISO', canonicalTs.iso || cleanedA);
        } else if (singletonId === 'submitted_ts_ist') {
          const ovBucket = getOrCreateBucket('__submission_overview__', null, 'Submission Overview');
          trySetSingleton('submitted_ts_ist', ovBucket, 'submittedTimestampIst', 'Submitted Timestamp IST', canonicalTs.ist || cleanedA);
        }
        continue;
      }

      if (QA_EXTRA_CLUTTER_TIME_KEYS.has(kNorm) || QA_EXTRA_CLUTTER_TIME_KEYS.has(qNorm)) {
        continue;
      }
      if (isSubmissionOverview) {
        continue;
      }

      const cleanedA = cleanQaAnswerValue(item.answer, isTermsSection || subNormKey === 'clauses');

      if (
        qNorm === 'tickstatus' ||
        qNorm === 'checkboxstatus' ||
        qNorm === 'acceptstatus' ||
        (qNorm.startsWith('detail') && (cleanedA === 'Yes' || cleanedA === 'Confirmed'))
      ) {
        continue;
      }

      const valSig = normValSig(cleanedA);
      const leafQNorm = getLeafQuestionNorm(cleanedQ);
      const pairSig = `${qNorm}::${valSig}`;
      const leafPairSig = `${leafQNorm}::${valSig}`;

      if (isTermsSection || subNormKey === 'clauses') {
        const clauseSig = normValSig(cleanedQ.length > cleanedA.length ? cleanedQ : cleanedA);
        if (clauseSig.length > 24 && (cleanedA === 'Confirmed' || cleanedA === 'Yes' || subNormKey === 'clauses')) {
          if (globalSeenClauseTexts.has(clauseSig)) continue;
          globalSeenClauseTexts.add(clauseSig);
        } else if (valSig.length > 24) {
          if (hasExplicitPages && pageNum === null && globalSeenClauseTexts.has(valSig)) continue;
          globalSeenClauseTexts.add(valSig);
        }
        // When explicit pages exist and a synthetic legalData.clauses section has clauses after Page 1..N already included terms/clauses, skip synthetic clauses
        if (isSyntheticMirrorSec && subNormKey === 'clauses') {
          continue;
        }
      }

      // If explicit numbered pages exist, suppress any unnumbered mirror duplicates already captured on Page 1..N
      if (hasExplicitPages && pageNum === null && !isOrderDetails && cleanedA) {
        if (explicitLeafPairs.has(pairSig) || explicitLeafPairs.has(leafPairSig)) {
          continue;
        }
      }

      const targetBucket = getOrCreateBucket(effectiveBucketKey, effectivePageNum, effectiveSubtitle);
      const bSeen = getBucketSeenSet(effectiveBucketKey);
      if (cleanedA && bSeen.has(pairSig)) {
        continue;
      }
      if (cleanedA && targetBucket.items.some((ex) => `${getLeafQuestionNorm(ex.question)}::${normValSig(ex.answer)}` === leafPairSig)) {
        continue;
      }
      if (!cleanedA && targetBucket.items.some((ex) => normKey(ex.question) === qNorm)) {
        continue;
      }

      if (cleanedA) {
        bSeen.add(pairSig);
        if (pageNum !== null) {
          explicitLeafPairs.add(pairSig);
          explicitLeafPairs.add(leafPairSig);
        }
      }

      targetBucket.items.push({
        ...item,
        question: cleanedQ,
        answer: cleanedA
      });
    }
  }

  // Guarantee core fields across every form type once only
  const ordAny = order as Record<string, any>;
  if (mode === 'edit') {
    if (!orderDetailsBucket.items.some((i) => normKey(i.question) === 'orderid') && order.id) {
      orderDetailsBucket.items.unshift({ id: 'oid', key: 'id', question: 'Order ID', answer: String(order.id) });
    }
    if (!orderDetailsBucket.items.some((i) => normKey(i.question) === 'formname') && order.formName) {
      orderDetailsBucket.items.splice(1, 0, { id: 'fname', key: 'formName', question: 'Form Name', answer: String(order.formName) });
    }
  }

  const rawTotal = ordAny.totalAmount ?? raw.totalAmount ?? raw.totalPrice ?? raw.payableAmount;
  if (!usedSingletons.has('total_price') && rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== '') {
    const numTotal = Number(rawTotal);
    const totalDisplay = Number.isFinite(numTotal) && numTotal > 0 ? `₹${numTotal}` : String(rawTotal).trim();
    trySetSingleton('total_price', orderDetailsBucket, 'totalPrice', 'Total Price', totalDisplay);
  }

  const rawExecDate = order.legalData?.executionDate || raw.executionDate || raw.date;
  if (!usedSingletons.has('exec_date') && rawExecDate && String(rawExecDate).trim()) {
    trySetSingleton('exec_date', orderDetailsBucket, 'date', 'Date', String(rawExecDate).trim());
  }
  if (!usedSingletons.has('submitted_date') && canonicalTs.dateStr) {
    trySetSingleton('submitted_date', orderDetailsBucket, 'submittedDate', 'Submitted Date', canonicalTs.dateStr);
  }
  if (!usedSingletons.has('submitted_time') && canonicalTs.timeStr) {
    trySetSingleton('submitted_time', orderDetailsBucket, 'submittedTime', 'Submitted Time', canonicalTs.timeStr);
  }

  const rawDocCategory = order.legalData?.documentCategory || raw.documentCategory || order.category;
  if (!usedSingletons.has('doc_category') && rawDocCategory && String(rawDocCategory).trim()) {
    const catStr = String(rawDocCategory).trim();
    const displayCat = catStr === 'legal' ? 'Legal Document' : catStr === 'registration' ? 'Registration & Filing' : catStr;
    trySetSingleton('doc_category', getDocCategoryBucket(), 'documentCategory', 'Document Category', displayCat);
  }

  const rawState = order.state || order.legalData?.state || raw.state;
  if (!usedSingletons.has('state_ut') && rawState && String(rawState).trim()) {
    trySetSingleton('state_ut', getDocCategoryBucket(), 'state', 'State / Union Territory', String(rawState).trim());
  }

  const rawStampVal = order.stampDutyValue ?? order.legalData?.stampDutyAmount ?? raw.stampDutyValue ?? raw.stampPaperValue;
  if (!usedSingletons.has('stamp_value') && rawStampVal !== undefined && rawStampVal !== null && String(rawStampVal).trim() !== '') {
    const numStamp = Number(rawStampVal);
    if (Number.isFinite(numStamp) ? numStamp > 0 : Boolean(String(rawStampVal).trim())) {
      const stampDisplay = Number.isFinite(numStamp) && numStamp > 0 ? `₹${numStamp}` : String(rawStampVal).trim();
      trySetSingleton('stamp_value', getDocCategoryBucket(), 'stampPaperValue', 'Stamp Paper Value', stampDisplay);
    }
  }

  const rawStampPaidBy = order.stampDutyPaidBy || order.stampData?.stampDutyPaidBy || raw.stampDutyPaidBy;
  if (!usedSingletons.has('stamp_paid_by') && rawStampPaidBy && String(rawStampPaidBy).trim()) {
    trySetSingleton('stamp_paid_by', getDocCategoryBucket(), 'stampDutyPaidBy', 'Stamp Duty Paid By', String(rawStampPaidBy).trim());
  }

  if (canonicalTs.iso || canonicalTs.ist) {
    const ovBucket = getOrCreateBucket('__submission_overview__', null, 'Submission Overview');
    if (canonicalTs.iso) {
      trySetSingleton('submitted_ts_iso', ovBucket, 'submittedTimestampIso', 'Submitted Timestamp ISO', canonicalTs.iso);
    }
    if (canonicalTs.ist) {
      trySetSingleton('submitted_ts_ist', ovBucket, 'submittedTimestampIst', 'Submitted Timestamp IST', canonicalTs.ist);
    }
  }

  // Separate Order & Form Details, Submission Overview, and Form Content Pages
  const contentEntries: BucketEntry[] = [];
  for (const bk of bucketOrder) {
    if (bk === '__order_details__' || bk === '__submission_overview__') continue;
    const b = bucketMap.get(bk);
    if (b && b.items.length > 0) {
      contentEntries.push(b);
    }
  }

  // Systematic Page 1, Page 2, Page 3, ... numbering across all content pages
  const usedPageNums = new Set<number>();
  for (const entry of contentEntries) {
    if (entry.pageNum !== null && entry.pageNum > 0) {
      usedPageNums.add(entry.pageNum);
    }
  }
  const hasAnyExplicitPages = usedPageNums.size > 0;

  let nextAutoPage = 1;
  const assignNextPage = () => {
    while (usedPageNums.has(nextAutoPage)) nextAutoPage += 1;
    usedPageNums.add(nextAutoPage);
    return nextAutoPage;
  };

  for (const entry of contentEntries) {
    if (entry.pageNum === null) {
      if (!hasAnyExplicitPages) {
        entry.pageNum = assignNextPage();
      } else if (normKey(entry.subtitle) !== 'documentcategory') {
        entry.pageNum = assignNextPage();
      }
    }
  }

  // Order content entries: unnumbered Document Category (if explicit pages existed without it on Page 1), then Page 1, Page 2, Page 3...
  const docCatUnnumbered = contentEntries.filter((e) => e.pageNum === null);
  const numberedPages = contentEntries
    .filter((e) => e.pageNum !== null)
    .sort((a, b) => (a.pageNum || 0) - (b.pageNum || 0));

  const finalSections: QaSection[] = [];
  const pushSec = (title: string, items: QaItem[]) => {
    if (items.length === 0) return;
    const newId = `section_${finalSections.length + 1}`;
    finalSections.push({
      id: newId,
      title,
      items: items.map((it, idx) => ({
        ...it,
        id: `${newId}_item_${idx + 1}`
      }))
    });
  };

  pushSec('Order & Form Details', orderDetailsBucket.items);
  for (const entry of docCatUnnumbered) {
    pushSec(entry.subtitle || 'Document Category', entry.items);
  }
  for (const entry of numberedPages) {
    const cleanSub = entry.subtitle && !/^page\s*\d+$/i.test(entry.subtitle) ? entry.subtitle : '';
    const title = cleanSub ? `Page ${entry.pageNum} — ${cleanSub}` : `Page ${entry.pageNum}`;
    pushSec(title, entry.items);
  }
  const ovEntry = bucketMap.get('__submission_overview__');
  if (ovEntry) {
    pushSec('Submission Overview', ovEntry.items);
  }

  return {
    ...baseDoc,
    extractorVersion: CURRENT_QA_EXTRACTOR_VERSION,
    sections: finalSections
  };
}

/**
 * Extracts clean, deduplicated Form Questions & Answers matching Direct Data,
 * systematically organized into Page 1, Page 2, Page 3... for View and Edit.
 */
export function extractOrderQaDocument(
  order: Order,
  mode: 'view' | 'edit' = 'edit'
): QaDocument {
  if (!order) {
    return { title: '', sections: [] };
  }

  const raw =
    order.rawPayload && typeof order.rawPayload === 'object'
      ? stripEncryptedGarbageClient(order.rawPayload as Record<string, any>)
      : {};

  // Honor admin-edited saved qaDocument while still applying View-only summary filters when in 'view' mode
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    const savedVersion = Number(raw.qaDocument.extractorVersion || 0);
    if (savedVersion >= CURRENT_QA_EXTRACTOR_VERSION) {
      const savedDoc: QaDocument = {
        title: String(raw.qaDocument.title ?? order.formName ?? ''),
        extractorVersion: savedVersion,
        sections: raw.qaDocument.sections
          .filter((sec: any) => !isInternalShowStatusToken(sec?.title))
          .map((sec: any, sIdx: number) => ({
            id: String(sec.id || `section_${sIdx + 1}`),
            title: String(sec.title ?? ''),
            items: Array.isArray(sec.items)
              ? sec.items
                  .filter(
                    (it: any) =>
                      !isEncryptedStringValue(it?.answer) &&
                      !isInternalShowStatusToken(it?.key) &&
                      !isInternalShowStatusToken(it?.question)
                  )
                  .map((it: any, iIdx: number) => ({
                    id: String(it.id || `section_${sIdx + 1}_item_${iIdx + 1}`),
                    key: it.key !== undefined ? String(it.key) : undefined,
                    question: String(it.question ?? ''),
                    answer: String(it.answer ?? ''),
                    ...(typeof it.isOptional === 'boolean' ? { isOptional: it.isOptional } : {})
                  }))
              : []
          }))
          .filter((sec: QaSection) => sec.items.length > 0)
      };
      if (mode === 'view') {
        return {
          ...savedDoc,
          sections: savedDoc.sections
            .map((sec) => {
              const nk = normKey(sec.title);
              if (nk === 'orderformdetails' || nk === 'orderandformdetails' || nk === 'orderdetails') {
                return {
                  ...sec,
                  items: sec.items.filter((it) => {
                    const kn = normKey(it.key || '');
                    const qn = normKey(it.question || '');
                    return !QA_ORDER_DETAILS_VIEW_REMOVE_KEYS.has(kn) && !QA_ORDER_DETAILS_VIEW_REMOVE_KEYS.has(qn);
                  })
                };
              }
              return sec;
            })
            .filter((sec) => sec.items.length > 0)
        };
      }
      return savedDoc;
    }
  }

  const rawBuilt = buildQaDocumentFromDirectData(order);
  return normalizeQaDocumentSystematic(rawBuilt, order, mode);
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
    if (isInternalShowStatusToken(label)) return;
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
      const hasOuterLabel = Boolean(labelHint);
      const arrayHeadingDepth = hasOuterLabel && depth > 0 ? depth - 1 : depth;
      const itemDepth = hasOuterLabel && depth > 0 ? depth : depth + (hasOuterLabel ? 1 : 0);
      if (labelHint) {
        lines.push({ type: 'heading', text: labelHint, depth: arrayHeadingDepth });
      }
      if (parsedNode.length === 0) return;

      parsedNode.forEach((rawItem, idx) => {
        const item = tryParseJson(rawItem);
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          if (isFieldDescriptorObject(item) || isPureFieldValueWrapper(item)) {
            const { question, answerVal, extraMeaningfulKeys } = pickFieldQuestionAndAnswer(item);
            if (isInternalShowStatusToken(question) || isInternalShowStatusToken(item.key) || isInternalShowStatusToken(item.name)) {
              return;
            }
            const effQ = question || `Item ${idx + 1}`;
            const parsedAns = tryParseJson(answerVal);
            if (parsedAns === null || typeof parsedAns !== 'object') {
              emitPairOrParagraph(effQ, parsedAns, itemDepth);
            } else {
              walk(parsedAns, itemDepth + 1, effQ);
            }
            for (const ek of extraMeaningfulKeys) {
              walk(item[ek], itemDepth + 1, `${effQ} (${ek})`);
            }
            return;
          }

          const rawPageNum =
            item.pageNumber ?? item.pageNo ?? item.page ?? item.stepNumber ?? item.stepNo ?? item.partNumber;
          const rawItemTitle =
            item.pageTitle ??
            item.pageName ??
            item.sectionTitle ??
            item.title ??
            item.heading ??
            item.sectionName ??
            item.stepName ??
            item.name ??
            '';
          const numMatch =
            rawPageNum !== undefined && rawPageNum !== null ? String(rawPageNum).match(/\d+/) : null;
          let itemHeading = String(rawItemTitle || '').trim();
          if (numMatch) {
            const pNum = numMatch[0];
            if (!/^page\s*\d+\b/i.test(itemHeading)) {
              const cleanedSub = itemHeading.replace(/^(?:step|part|block)\s*\d+\s*[—:\-]?\s*/i, '').trim();
              itemHeading = cleanedSub ? `Page ${pNum} — ${cleanedSub}` : `Page ${pNum}`;
            }
          }
          if (itemHeading) {
            if (isInternalShowStatusToken(itemHeading)) return;
            lines.push({
              type: 'heading',
              text: String(itemHeading),
              depth: itemDepth
            });
            walk(item, itemDepth + 1, undefined);
          } else if (!hasNestedContentContainer(item)) {
            lines.push({
              type: 'heading',
              text: `Item ${idx + 1}`,
              depth: itemDepth
            });
            walk(item, itemDepth + 1, undefined);
          } else {
            walk(item, itemDepth, undefined);
          }
        } else {
          walk(item, itemDepth);
        }
      });
      return;
    }

    if (typeof parsedNode === 'object') {
      if (isFieldDescriptorObject(parsedNode) || isPureFieldValueWrapper(parsedNode)) {
        const { question, answerVal, extraMeaningfulKeys } = pickFieldQuestionAndAnswer(parsedNode as Record<string, any>);
        if (
          isInternalShowStatusToken(question) ||
          isInternalShowStatusToken((parsedNode as Record<string, any>).key) ||
          isInternalShowStatusToken((parsedNode as Record<string, any>).name) ||
          isInternalShowStatusToken(labelHint)
        ) {
          return;
        }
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
        if (isInternalShowStatusToken(k)) continue;
        if (nk === 'rawproof') continue;

        const v = tryParseJson(rawV);
        if (v !== null && typeof v === 'object') {
          let nextHint = k;
          if (!Array.isArray(v) && !isFieldDescriptorObject(v) && !isPureFieldValueWrapper(v)) {
            const vp = (v as Record<string, any>).pageNumber ?? (v as Record<string, any>).pageNo ?? (v as Record<string, any>).page ?? (v as Record<string, any>).stepNumber;
            const vt = (v as Record<string, any>).pageTitle ?? (v as Record<string, any>).sectionTitle ?? (v as Record<string, any>).title ?? (v as Record<string, any>).heading;
            const vpNum = vp !== undefined && vp !== null ? String(vp).match(/\d+/) : null;
            if (vpNum && !/^page\s*\d+\b/i.test(k)) {
              const subTxt = vt ? String(vt).trim() : k;
              nextHint = /^page\s*\d+\b/i.test(subTxt) ? subTxt : `Page ${vpNum[0]} — ${subTxt}`;
            } else if (vt && typeof vt === 'string' && /^page\s*\d+/i.test(vt.trim())) {
              nextHint = vt.trim();
            }
          }
          walk(v, depth + 1, nextHint);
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
