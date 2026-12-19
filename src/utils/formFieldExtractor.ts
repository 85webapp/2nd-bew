/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Comprehensive Form & Payload Field Extractor
 * - Unwraps nested Website A containers (`Blocks`, `Sections`, `Steps`, `documentSections['Main Document']`,
 *   `structuredBlocks`, `formData`, `fields`, `answers`, `extraFields`) cleanly into flat scopes & labeled fields.
 * - Strictly excludes `Proof of Document` / `Proof Summary` / `consentProof` / IP / User-Agent / raw indemnity
 *   checkboxes from Main Document extraction so Proof remains isolated.
 * - Eliminates duplicate raw JSON dumps of `Sections`, `Steps`, `Blocks`, `Structured Blocks`, and
 *   `Available Options` in "Additional & Custom Submitted Form Fields".
 * - Extracts genuine submitted checkboxes/declarations with full descriptive text & deterministic witness/party2 flags.
 */

import { Order } from '../types';
import {
  cleanLegalProseText,
  isBannedNoiseKey,
  isBannedNoiseText,
  isMissingPlaceholderValue,
  isPlatformIndemnityText
} from './legalDocumentHelpers';

export interface ExtractedFieldItem {
  key: string;
  label: string;
  value: any;
  isOptional: boolean;
  isEmpty: boolean;
  fullWidth?: boolean;
  sourcePath?: string;
}

export interface ExtractedCheckboxItem {
  key: string;
  label: string;
  checked: boolean;
  isOptional: boolean;
  group?: string;
}

export interface ExtractedFormSection {
  id: string;
  title: string;
  subtitle?: string;
  fields: ExtractedFieldItem[];
}

export interface ExtractedOrderInspection {
  isRentAgreement: boolean;
  sections: ExtractedFormSection[];
  checkboxes: ExtractedCheckboxItem[];
  totalFieldsCount: number;
  filledFieldsCount: number;
  optionalEmptyCount: number;
  tickedCount: number;
  untickedCount: number;
}

export interface ResolvedPartyDetails {
  entityType: string;
  fullName: string;
  relationshipType: string;
  relativeName: string;
  age: string;
  dob: string;
  ageOrDob: string;
  pan: string;
  aadhaar: string;
  phone: string;
  email: string;
  address: string;
  pincode: string;
  signedByPoa: boolean;
  poaHolderName: string;
  propertyOwnershipProofType: string;
  occupantDetails: string;
  authorizedSignatory?: string;
  designation?: string;
  gstin?: string;
  cin?: string;
}

export interface ResolvedWitnessItem {
  name: string;
  fatherName?: string;
  address: string;
  phone: string;
  email?: string;
  profession?: string;
}

export interface NestedOrderContext {
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  state: string;
  stampDutyValue: number;
  stampDutyPaidBy: string;
  stampPaperMode: string;
  executionDate: string;
  executionPlace: string;
  verificationDate: string;
  verificationPlace: string;
  documentCategory: string;
  purpose: string;
  party1: ResolvedPartyDetails;
  party2?: ResolvedPartyDetails;
  hasRealParty2: boolean;
  witnesses: ResolvedWitnessItem[];
  hasWitnesses: boolean;
  block4Entries: Array<{ key: string; label: string; value: any }>;
  allCleanFields: Array<{ key: string; label: string; value: any }>;
}

export function normalizeKey(key: string): string {
  return String(key || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function humanizeFieldName(key: string): string {
  const cleaned = String(key || '')
    .replace(/^block\d+_/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Field';
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isValueEmpty(val: any): boolean {
  return isMissingPlaceholderValue(val);
}

function isPlaceholderWitnessText(val: any): boolean {
  const s = String(val ?? '').trim();
  if (!s || isMissingPlaceholderValue(s)) return true;
  if (/^(witness\s*\d*\s*:?\s*_+|address\s*:?\s*_+|no)$/i.test(s)) {
    return true;
  }
  return false;
}

function safeObj(val: any): Record<string, any> {
  if (!val) return {};
  if (typeof val === 'string') {
    const t = val.trim();
    if (t.startsWith('{')) {
      try {
        const parsed = JSON.parse(t);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return {};
  }
  if (typeof val === 'object' && !Array.isArray(val)) return val;
  return {};
}

function safeArr<T = any>(val: any): T[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const t = val.trim();
    if (t.startsWith('[')) {
      try {
        const parsed = JSON.parse(t);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
  }
  return [];
}

function safeLabelStr(val: any, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (typeof val === 'object') {
    if (typeof val.text === 'string' && val.text.trim()) return val.text;
    if (typeof val.description === 'string' && val.description.trim()) return val.description;
    if (typeof val.label === 'string' && val.label.trim()) return val.label;
    if (typeof val.title === 'string' && val.title.trim()) return val.title;
    if (typeof val.name === 'string' && val.name.trim()) return val.name;
    if (typeof val.value === 'string' || typeof val.value === 'number') return String(val.value);
    try { return JSON.stringify(val); } catch { return fallback; }
  }
  return fallback;
}

function isProofOrMetaContainerName(name: string): boolean {
  const nk = normalizeKey(name);
  if (!nk) return false;
  return (
    nk.includes('proofofdocument') ||
    nk.includes('proofsummary') ||
    nk.includes('consentproof') ||
    nk.includes('consentdata') ||
    nk.includes('consentlog') ||
    nk.includes('consentcheckboxes') ||
    nk === 'proof' ||
    nk === 'part2' ||
    nk === 'availableoptions' ||
    nk === 'optionscatalog' ||
    nk === 'optiondefinitions' ||
    nk === 'fieldschema' ||
    nk === 'fieldsmetadata' ||
    nk === 'uischema'
  );
}

function isRawBase64Blob(val: any): boolean {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (s.startsWith('data:') && s.includes(';base64,')) return true;
  if (s.length > 240 && /^[A-Za-z0-9+/=_\s]+$/.test(s.slice(0, 120)) && /^(JVBERi0|\/9j\/|iVBORw0KGgo|UklGR|R0lGOD)/.test(s)) {
    return true;
  }
  return false;
}

const SKIP_SYSTEM_KEYS = new Set([
  'id', 'orderid', 'order_id', 'docketid', 'docket_id', 'referencecode', 'reference_code',
  'hmacverified', 'isdecrypted', 'receivedat', 'createdat', 'updatedat', 'signature',
  'hmac', 'hmacsignature', 'signatureverified', 'encryptedpayload', 'payload', 'rawpayload',
  'order_data', 'orderdata', 'data', 'form', 'optionalfields', 'optional_fields', 'optionalkeys',
  'requiredfields', 'required_fields', 'mandatoryfields', 'requiredkeys', 'fieldschema',
  'fieldsmetadata', 'schema', 'uischema', 'formschema', 'ui', 'uistate', 'validation',
  'stepstatus', 'completedsteps', 'currentstep', 'pagenumber', 'sectiontitle',
  'totalamountpayablepostdelivery', 'order', 'covenants', 'submitteddata', 'customdata',
  'metadata', 'audit', 'tracking', 'instrumentstyle', 'preambletext', 'recital',
  'operativeheading', 'verificationclause', 'closingstatement', 'includesecondparty',
  'includepropertyschedule', 'includewitnesses', 'aiformatted', 'statutoryarticle',
  'particularstable', 'rawtext', 'fulltext',
  'photourl', 'mediaurls', 'uploadedfiles', 'photo', 'applicantphoto', 'photos',
  'attachments', 'files', 'documents', 'signatureimage', 'source', 'status', 'category',
  'legalgroup', 'subcategory', 'formtype', 'documenttype', 'formname', 'documenttitle',
  'legaldata', 'registrationdata', 'stampdata', 'extrafields', 'formdata', 'fields', 'answers',
  'sections', 'steps', 'blocks', 'structuredblocks', 'documentsections', 'maindocument',
  'availableoptions', 'available_options', 'optiondefinitions', 'optionscatalog', 'optionsmetadata',
  'checkboxes', 'declarations', 'consents', 'amenities', 'selectedcheckboxes', 'formcheckboxes',
  'selectedoptions', 'checkeditems', 'tickedboxes', 'termsandconditions', 'agreements',
  'termsresponses', 'checkboxresponses', 'declarationresponses', 'acceptedterms', 'termsanddeclarations',
  'party1', 'party2', 'propertydetails', 'affidavitdetails', 'witnesses', 'clauses',
  'bankdetails', 'vehicledetails', 'documentchecklist', 'firstparty', 'secondparty',
  'clientname', 'clientphone', 'clientemail', 'customername', 'customerphone', 'customeremail',
  'servicecategory', 'statename', 'isrentagreement', 'part1', 'part2',
  'consentproof', 'consent_proof', 'consentdata', 'consentlog', 'consentmetadata',
  'consentcheckboxes', 'consentid', 'noticeversion', 'actionevent', 'clienttimestamp',
  'servertimestamputc', 'servertimestampist', 'draftreferenceid', 'useragent', 'ipaddress',
  'recordhash', 'verifiedat', 'timestamp', 'proofdata', 'proof_data', 'proof', 'ip', 'hash',
  'checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5', 'allaccepted',
  'proofofdocument', 'proof_of_document', 'proofsummary', 'proof_summary'
].map(normalizeKey));

const PROOF_LEAF_KEYS = new Set([
  'consentproof', 'consentid', 'noticeversion', 'actionevent', 'clienttimestamp',
  'servertimestamputc', 'servertimestampist', 'draftreferenceid', 'useragent', 'ipaddress',
  'recordhash', 'allaccepted', 'checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5',
  'proofsummary', 'proofofdocument', 'legalindemnity', 'indemnityaccepted', 'ip', 'hash'
].map(normalizeKey));

const BUSINESS_ONLY_KEYS = new Set([
  'businessname', 'tradename', 'companyname', 'firmname', 'entityconstitution',
  'constitutiontype', 'businessconstitution', 'annualturnover', 'turnover',
  'gstin', 'gstnumber', 'gst', 'tan', 'tannumber', 'cin', 'cinnumber',
  'llpin', 'llpnumber', 'udyamnumber', 'udyam', 'msmenumber', 'msme', 'shopact',
  'businesstype', 'companytype', 'firmtype', 'organizationtype', 'organisationtype',
  'incorporationdate', 'dateofincorporation', 'directorname', 'directordetails',
  'partnername', 'partnerdetails', 'shareholding',
  'businessaddress', 'registeredofficeaddress', 'principalplaceofbusiness',
  'taxyearorassessmentyear', 'assessmentyear', 'financialyear',
  'companyregistrationnumber', 'registrationtype', 'tradeorbusinessname'
].map(normalizeKey));

const RENT_ONLY_KEYS = new Set([
  'purposeoftenancy', 'tenancypurpose', 'rentpurpose', 'leasepurpose',
  'occupantdetails', 'familymemberdetails', 'occupants', 'familymembers', 'cotenants',
  'additionaloccupants', 'occupantfamilydetails',
  'leasetenure', 'leaseduration', 'leasetenureduration', 'agreementdurationmonths', 'durationmonths',
  'leasecommencementdate', 'commencementdate', 'leasestartdate', 'tenancystartdate',
  'leaseenddate', 'leaseexpirydate', 'monthlyrent', 'monthlyrentorconsideration',
  'rentamount', 'securitydeposit', 'depositamount', 'maintenancecharges', 'monthlymaintenance',
  'societymaintenance', 'lockinperiodmonths', 'lockinperiod', 'noticeperioddays', 'noticeperiod',
  'utilitychargesborneby', 'electricitywatercharges', 'utilitiespaidby',
  'landlordentitytype', 'lesseeentitytype', 'tenantentitytype',
  'propertyownershipprooftype', 'proofofpropertyownertype', 'proofofpropertyownership',
  'ownershipprooftype', 'propertyprooftype', 'landlordprooftype',
  'rentedpropertyaddress', 'premisestype'
].map(normalizeKey));

const AFFIRMATIVE_ONLY_REGEX = /^(yes|true|confirmed|ticked|checked|filled|agreed|accepted|acknowledged|selected|is\s*above\s*18|above\s*18)$/i;
const NEGATIVE_ONLY_REGEX = /^(no|false|unchecked|not\s*ticked|not\s*filled|not\s*provided|not\s*applicable|none|n\/a|na)$/i;

function cleanDisplayLabel(rawLabel: string): string {
  return cleanLegalProseText(String(rawLabel || ''))
    .replace(/^(?:checkbox|option|declaration|term|point|item)\s*#?\s*\d+\s*[:.\-–—]\s*/i, '')
    .replace(/\s*\(\s*(?:Mandatory|Optional)\s*\)\s*/gi, '')
    .trim();
}

function cleanCheckboxStatement(rawText: string, group?: string): string {
  let s = cleanLegalProseText(String(rawText || ''))
    .replace(/^(?:checkbox|option|declaration|term|point|item)\s*#?\s*\d+\s*[:.\-–—]\s*/i, '')
    .replace(/^(?:checkboxes|declarations|consents|terms\s*(?:&|and)\s*conditions|terms\s*responses|form\s*data|legal\s*data|raw\s*payload|extra\s*fields|answers|fields|block\s*\d+[^:]*)\s*:\s*/i, '')
    .trim();
  if (group) {
    const cleanGroup = cleanDisplayLabel(group);
    if (cleanGroup && s.toLowerCase().startsWith(`${cleanGroup.toLowerCase()}:`)) {
      s = s.slice(cleanGroup.length + 1).trim();
    }
  }
  return s;
}

function tryParseJsonStructured(val: any): any {
  if (typeof val !== 'string') return val;
  const t = val.trim();
  if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
    try {
      return JSON.parse(t);
    } catch {
      return val;
    }
  }
  return val;
}

function parseTopicAnswerText(text: string): Array<{ topic: string; answer: string }> {
  const entries: Array<{ topic: string; answer: string }> = [];
  if (!text || !/topic\s*:/i.test(text)) return entries;

  const chunks = text
    .split(/(?=(?:^|[;\n|])\s*(?:\d+[\.\)]\s*)?topic\s*:)/i)
    .map((c) => c.replace(/^[\s;|]+/, '').trim())
    .filter(Boolean);

  for (const chunk of chunks) {
    const match = chunk.match(/^(?:\d+[\.\)]\s*)?topic\s*:\s*([\s\S]*?)(?:,\s*|\s*\|\s*|\s*;\s*|\n\s*)answer\s*:\s*([\s\S]*)$/i);
    if (match) {
      entries.push({
        topic: match[1].trim().replace(/^["']|["']$/g, ''),
        answer: match[2].trim().replace(/^["']|["']$/g, '')
      });
    } else {
      const topicOnly = chunk.match(/^(?:\d+[\.\)]\s*)?topic\s*:\s*([\s\S]+)$/i);
      if (topicOnly) {
        entries.push({
          topic: topicOnly[1].trim().replace(/^["']|["']$/g, ''),
          answer: 'Yes'
        });
      }
    }
  }
  return entries;
}

function unwrapTermsResponseArray(rawArr: any): {
  fieldPairs: Array<{ key: string; label: string; value: string }>;
  acceptedStatements: Array<{ key: string; label: string; checked: boolean }>;
} {
  const fieldPairs: Array<{ key: string; label: string; value: string }> = [];
  const acceptedStatements: Array<{ key: string; label: string; checked: boolean }> = [];
  const parsed = tryParseJsonStructured(rawArr);

  let items: any[] = [];
  if (typeof parsed === 'string') {
    const parsedFromText = parseTopicAnswerText(parsed);
    if (parsedFromText.length > 0) {
      items = parsedFromText;
    }
  } else if (Array.isArray(parsed)) {
    items = parsed.flatMap((entry: any) => {
      if (typeof entry === 'string' && /topic\s*:/i.test(entry)) {
        const parsedFromText = parseTopicAnswerText(entry);
        return parsedFromText.length > 0 ? parsedFromText : [entry];
      }
      return [entry];
    });
  } else if (parsed && typeof parsed === 'object') {
    items = [parsed];
  }

  items.forEach((item: any, idx: number) => {
    if (typeof item === 'string') {
      const cleanLine = cleanCheckboxStatement(item);
      if (!cleanLine || isPlatformIndemnityText(cleanLine) || isBannedNoiseKey(cleanLine)) return;
      acceptedStatements.push({ key: `term_${idx}_${normalizeKey(cleanLine)}`, label: cleanLine, checked: true });
      return;
    }
    if (!item || typeof item !== 'object') return;
    const rawTopic = safeLabelStr(item.topic || item.title || item.label || item.question || item.name || item.key, '');
    const rawAns = item.answer ?? item.value ?? item.response ?? item.selectedValue ?? item.content;
    const checkedBool = typeof item.checked === 'boolean'
      ? item.checked
      : typeof item.ticked === 'boolean'
        ? item.ticked
        : typeof item.agreed === 'boolean'
          ? item.agreed
          : undefined;

    const cleanTopic = cleanCheckboxStatement(rawTopic);
    if (!cleanTopic || isPlatformIndemnityText(cleanTopic) || isBannedNoiseKey(cleanTopic)) return;

    const ansStr = typeof rawAns === 'boolean'
      ? (rawAns ? 'Yes' : 'No')
      : cleanLegalProseText(safeLabelStr(rawAns, ''));

    if (isPlatformIndemnityText(ansStr)) return;

    if (checkedBool !== undefined && (!ansStr || AFFIRMATIVE_ONLY_REGEX.test(ansStr) || NEGATIVE_ONLY_REGEX.test(ansStr))) {
      if (checkedBool) {
        acceptedStatements.push({ key: `term_${idx}_${normalizeKey(cleanTopic)}`, label: cleanTopic, checked: true });
      }
      return;
    }

    if (!ansStr || AFFIRMATIVE_ONLY_REGEX.test(ansStr)) {
      acceptedStatements.push({ key: `term_${idx}_${normalizeKey(cleanTopic)}`, label: cleanTopic, checked: true });
      return;
    }

    if (NEGATIVE_ONLY_REGEX.test(ansStr)) {
      return;
    }

    // Genuine user-entered value (e.g., Newspaper Choice -> Times of India)
    fieldPairs.push({
      key: normalizeKey(cleanTopic) || `term_field_${idx}`,
      label: cleanTopic,
      value: ansStr
    });
  });

  return { fieldPairs, acceptedStatements };
}

interface UnwrappedContainers {
  scopes: Record<string, any>[];
  block1DocStampScopes: Record<string, any>[];
  block2FirstPartyScopes: Record<string, any>[];
  block3SecondPartyScopes: Record<string, any>[];
  block4TermsInputsScopes: Record<string, any>[];
  block5WitnessMetaScopes: Record<string, any>[];
  labeledEntries: Array<{ key: string; label: string; value: any; group: string; isOptional?: boolean }>;
}

/**
 * Unwraps any Website A block/section/step/field structure into clean key-value scopes and labeled entries
 * while strictly ignoring Proof of Document / Proof Summary / Available Options schema dumps.
 */
function unwrapWebsiteAContainers(order: Order): UnwrappedContainers {
  const result: UnwrappedContainers = {
    scopes: [],
    block1DocStampScopes: [],
    block2FirstPartyScopes: [],
    block3SecondPartyScopes: [],
    block4TermsInputsScopes: [],
    block5WitnessMetaScopes: [],
    labeledEntries: []
  };
  if (!order) return result;

  const raw = safeObj(order.rawPayload);
  const legalObj = safeObj(order.legalData);
  const regObj = safeObj(order.registrationData);
  const stampObj = safeObj(order.stampData);

  const pushScope = (target: Record<string, any>[], obj: any) => {
    const parsed = safeObj(obj);
    if (Object.keys(parsed).length > 0) {
      target.push(parsed);
    }
  };

  const extractLeafFields = (
    node: any,
    bucket: Record<string, any>,
    groupLabel: string,
    depth = 0
  ) => {
    if (!node || depth > 5) return;

    if (Array.isArray(node)) {
      for (const item of node) {
        if (!item || typeof item !== 'object') continue;
        const itemTitle = String(item.sectionName || item.title || item.name || item.heading || item.key || item.id || '');
        if (isProofOrMetaContainerName(itemTitle)) continue;

        // Pattern: { key/name/id/label, value/answer/text/content/selectedValue }
        const rawKey = item.key || item.name || item.fieldName || item.id || item.label || item.title;
        if (
          rawKey &&
          ('value' in item || 'answer' in item || 'selectedValue' in item || 'content' in item || 'text' in item) &&
          !Array.isArray(item.fields) &&
          !Array.isArray(item.rows) &&
          !Array.isArray(item.items)
        ) {
          const val = tryParseJsonStructured(item.value ?? item.answer ?? item.selectedValue ?? item.content ?? item.text);
          const rawKeyStr = String(rawKey).trim();
          const cleanedKeyStr = cleanDisplayLabel(rawKeyStr) || rawKeyStr;
          const kStr = cleanedKeyStr;
          const nk = normalizeKey(kStr);
          if (['termsresponses', 'checkboxresponses', 'declarationresponses', 'acceptedterms', 'termsanddeclarations'].includes(nk)) {
            bucket[kStr] = val;
            const { fieldPairs } = unwrapTermsResponseArray(val);
            for (const pair of fieldPairs) {
              if (bucket[pair.key] === undefined || isValueEmpty(bucket[pair.key])) {
                bucket[pair.key] = pair.value;
              }
              result.labeledEntries.push({
                key: pair.key,
                label: pair.label,
                value: pair.value,
                group: groupLabel
              });
            }
            continue;
          }

          const labelStr = cleanDisplayLabel(String(item.label || item.title || humanizeFieldName(kStr)).trim()) || humanizeFieldName(kStr);
          if (
            !PROOF_LEAF_KEYS.has(nk) &&
            !isProofOrMetaContainerName(kStr) &&
            !isBannedNoiseKey(kStr) &&
            !isPlatformIndemnityText(labelStr) &&
            !isRawBase64Blob(val)
          ) {
            if (typeof val !== 'boolean') {
              if (val && typeof val === 'object' && !Array.isArray(val) && !('value' in val)) {
                extractLeafFields(val, bucket, `${groupLabel} — ${labelStr}`, depth + 1);
              } else {
                if (bucket[kStr] === undefined || isValueEmpty(bucket[kStr])) {
                  bucket[kStr] = val;
                }
                result.labeledEntries.push({
                  key: kStr,
                  label: labelStr,
                  value: val,
                  group: groupLabel,
                  isOptional: typeof item.optional === 'boolean' ? item.optional : (item.required === false ? true : undefined)
                });
              }
            }
          }
          continue;
        }

        // Pattern: section/step container holding nested fields/rows/items/data
        extractLeafFields(item, bucket, itemTitle || groupLabel, depth + 1);
      }
      return;
    }

    if (typeof node !== 'object') return;

    for (const [k, rawV] of Object.entries(node)) {
      const nk = normalizeKey(k);
      const v = tryParseJsonStructured(rawV);
      if (['termsresponses', 'checkboxresponses', 'declarationresponses', 'acceptedterms', 'termsanddeclarations'].includes(nk)) {
        bucket[k] = v;
        const { fieldPairs } = unwrapTermsResponseArray(v);
        for (const pair of fieldPairs) {
          if (bucket[pair.key] === undefined || isValueEmpty(bucket[pair.key])) {
            bucket[pair.key] = pair.value;
          }
          result.labeledEntries.push({
            key: pair.key,
            label: pair.label,
            value: pair.value,
            group: groupLabel
          });
        }
        continue;
      }

      if (['title', 'heading', 'sectionname', 'blockkey', 'subtitle', 'stepname', 'sectionid', 'blockid'].includes(nk)) continue;
      if (isProofOrMetaContainerName(k) || PROOF_LEAF_KEYS.has(nk) || isBannedNoiseKey(k)) continue;
      if (isRawBase64Blob(v)) continue;

      if (['fields', 'data', 'values', 'inputs', 'rows', 'details', 'answers', 'items', 'entries', 'formdata', 'extrafields', 'customfields', 'submittedinputs'].includes(nk)) {
        extractLeafFields(v, bucket, groupLabel, depth + 1);
        continue;
      }

      if ([
        'checkboxes', 'declarations', 'consents', 'amenities', 'fixtures',
        'selectedcheckboxes', 'formcheckboxes', 'checkeditems', 'tickedboxes',
        'termsandconditions', 'agreements', 'selectedoptions'
      ].includes(nk)) {
        if (v && typeof v === 'object') {
          bucket[k] = v;
        }
        continue;
      }

      if (
        ['sections', 'steps', 'blocks', 'pages', 'formpages', 'wizardpages', 'pagegroups', 'structuredblocks', 'documentsections', 'availableoptions', 'proofsummary', 'proofofdocument'].includes(nk)
      ) {
        continue;
      }

      if (typeof v === 'boolean') continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && ('checked' in v || 'isChecked' in v || 'ticked' in v)) continue;

      // Descriptor { value: ..., optional: ... }
      if (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v && Object.keys(v).length <= 5) {
        const innerVal = (v as any).value;
        if (!isRawBase64Blob(innerVal)) {
          if (bucket[k] === undefined || isValueEmpty(bucket[k])) {
            bucket[k] = innerVal;
          }
          result.labeledEntries.push({
            key: k,
            label: cleanDisplayLabel(String((v as any).label || (v as any).title || humanizeFieldName(k))) || humanizeFieldName(k),
            value: innerVal,
            group: groupLabel,
            isOptional: typeof (v as any).optional === 'boolean' ? (v as any).optional : undefined
          });
        }
        continue;
      }

      // If nested sub-object (e.g. nameChangeDetails: { newName, adoptedName, reason }), unwrap its leaves cleanly
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const subKeys = Object.keys(v);
        if (subKeys.length > 0 && !['party1', 'party2', 'propertydetails', 'affidavitdetails', 'stampdata'].includes(nk)) {
          extractLeafFields(v, bucket, `${groupLabel} — ${humanizeFieldName(k)}`, depth + 1);
          continue;
        }
      }

      if (bucket[k] === undefined || isValueEmpty(bucket[k])) {
        bucket[k] = v;
      }
      result.labeledEntries.push({
        key: k,
        label: cleanDisplayLabel(humanizeFieldName(k)) || humanizeFieldName(k),
        value: v,
        group: groupLabel
      });
    }
  };

  const classifyBlock = (blockKey: string, blockVal: any) => {
    if (!blockVal || isProofOrMetaContainerName(blockKey)) return;
    const nk = normalizeKey(blockKey);
    const flatBucket: Record<string, any> = {};
    extractLeafFields(blockVal, flatBucket, humanizeFieldName(blockKey), 0);

    if (Object.keys(flatBucket).length === 0) return;

    if (
      nk.includes('block1') ||
      nk.includes('documentandstamp') ||
      nk.includes('documentstampsetup') ||
      nk.includes('stampsetup') ||
      nk.includes('documentsetup') ||
      nk.includes('documentcategory') ||
      nk.includes('jurisdiction')
    ) {
      result.block1DocStampScopes.push(flatBucket);
    } else if (
      nk.includes('block2') ||
      nk.includes('firstparty') ||
      nk.includes('party1') ||
      nk.includes('deponent') ||
      nk.includes('applicant') ||
      nk.includes('declarant') ||
      nk.includes('issuer') ||
      nk.includes('landlord') ||
      nk.includes('lessor') ||
      nk.includes('seller') ||
      nk.includes('vendor') ||
      nk.includes('client') ||
      nk.includes('disclosing')
    ) {
      result.block2FirstPartyScopes.push(flatBucket);
    } else if (
      nk.includes('block3') ||
      nk.includes('secondparty') ||
      nk.includes('party2') ||
      nk.includes('tenant') ||
      nk.includes('lessee') ||
      nk.includes('licensee') ||
      nk.includes('buyer') ||
      nk.includes('purchaser') ||
      nk.includes('vendee') ||
      nk.includes('transferee') ||
      nk.includes('receiving') ||
      nk.includes('serviceprovider') ||
      nk.includes('freelancer') ||
      nk.includes('contractor') ||
      nk.includes('counterparty') ||
      nk.includes('borrower')
    ) {
      result.block3SecondPartyScopes.push(flatBucket);
    } else if (
      nk.includes('block4') ||
      nk.includes('terms') ||
      nk.includes('authority') ||
      nk.includes('inputs') ||
      nk.includes('namechange') ||
      nk.includes('affidavit') ||
      nk.includes('noc') ||
      nk.includes('property') ||
      nk.includes('particulars') ||
      nk.includes('gadget') ||
      nk.includes('vehicle')
    ) {
      result.block4TermsInputsScopes.push(flatBucket);
    } else if (nk.includes('block5') || nk.includes('witness') || nk.includes('verification') || nk.includes('meta')) {
      result.block5WitnessMetaScopes.push(flatBucket);
    }
    result.scopes.push(flatBucket);
  };

  const inspectBlocksContainer = (container: any) => {
    if (!container) return;
    if (Array.isArray(container)) {
      container.forEach((blk, idx) => {
        if (!blk || typeof blk !== 'object') return;
        const bName = String(blk.blockKey || blk.key || blk.id || blk.title || blk.heading || blk.name || blk.sectionName || `block_${idx}`);
        classifyBlock(bName, blk);
      });
    } else if (typeof container === 'object') {
      for (const [bKey, bVal] of Object.entries(container)) {
        classifyBlock(bKey, bVal);
      }
    }
  };

  const rawSections = raw.documentSections || legalObj.documentSections;
  const mainDocSection = (() => {
    if (Array.isArray(rawSections)) {
      const found = rawSections.find((s: any) =>
        String(s?.sectionName || s?.title || s?.name || s?.key || '').toLowerCase().includes('main')
      );
      return safeObj(found);
    }
    const secObj = safeObj(rawSections);
    return safeObj(secObj['Main Document'] || secObj.mainDocument || secObj.main_document);
  })();

  const rootAny = order as Record<string, any>;
  const rootSections = rootAny.documentSections;
  const rootMainDoc = (() => {
    if (Array.isArray(rootSections)) {
      const found = rootSections.find((s: any) =>
        String(s?.sectionName || s?.title || s?.name || s?.key || '').toLowerCase().includes('main')
      );
      return safeObj(found);
    }
    const secObj = safeObj(rootSections);
    return safeObj(secObj['Main Document'] || secObj.mainDocument || secObj.main_document);
  })();

  const origRaw = safeObj(raw.originalReceivedPayload);

  // If admin edited Q&A via EditView (`raw.qaDocument.sections`), feed edited Page values FIRST so View edits flow into Formats & PDF!
  if (raw.qaDocument && Array.isArray(raw.qaDocument.sections)) {
    for (const qaSec of raw.qaDocument.sections) {
      if (!qaSec || typeof qaSec !== 'object') continue;
      const secTitle = String(qaSec.title || '').trim();
      const secNorm = normalizeKey(secTitle);
      if (
        secNorm === 'orderandformdetails' ||
        secNorm === 'orderformdetails' ||
        secNorm === 'orderdetails' ||
        secNorm === 'submissionoverview'
      ) {
        continue;
      }
      if (!Array.isArray(qaSec.items)) continue;
      const syntheticItems = qaSec.items
        .filter((it: any) => it && typeof it === 'object' && !isValueEmpty(it.answer))
        .map((it: any) => ({
          key: it.key || it.question,
          label: it.question,
          value: it.answer,
          optional: it.isOptional
        }));
      if (syntheticItems.length > 0) {
        classifyBlock(secTitle || 'qa_section', { items: syntheticItems });
      }
    }
  }

  // Unwrap Blocks / Sections / Steps / Pages / structuredBlocks across raw, originalReceivedPayload, order root, mainDocSection, legalData, and registrationData
  const unwrapPagesAndBlocks = (obj: Record<string, any>) => {
    if (!obj || Object.keys(obj).length === 0) return;
    inspectBlocksContainer(obj.pages || obj.Pages || obj.formPages || obj.wizardPages || obj.pageGroups);
    inspectBlocksContainer(obj.Blocks || obj.blocks);
    inspectBlocksContainer(obj.Sections || obj.sections);
    inspectBlocksContainer(obj.Steps || obj.steps || obj.formSteps);
    inspectBlocksContainer(obj.structuredBlocks || obj['Structured Blocks']);
  };

  unwrapPagesAndBlocks(raw);
  unwrapPagesAndBlocks(origRaw);
  unwrapPagesAndBlocks(rootAny);
  unwrapPagesAndBlocks(mainDocSection);
  unwrapPagesAndBlocks(rootMainDoc);
  unwrapPagesAndBlocks(legalObj);
  unwrapPagesAndBlocks(regObj);

  // Also unwrap named top-level block keys if placed directly at root, raw, or legalData
  for (const [k, v] of Object.entries(raw)) {
    if (/^block\d+_/i.test(k) && v && typeof v === 'object') {
      classifyBlock(k, v);
    }
  }
  for (const [k, v] of Object.entries(rootAny)) {
    if (/^block\d+_/i.test(k) && v && typeof v === 'object') {
      classifyBlock(k, v);
    }
  }
  for (const [k, v] of Object.entries(legalObj)) {
    if (/^block\d+_/i.test(k) && v && typeof v === 'object') {
      classifyBlock(k, v);
    }
  }

  // Standard flat scopes
  pushScope(result.scopes, raw);
  pushScope(result.scopes, mainDocSection);
  pushScope(result.scopes, mainDocSection.formData);
  pushScope(result.scopes, mainDocSection.fields);
  pushScope(result.scopes, raw.formData);
  pushScope(result.scopes, raw.fields);
  pushScope(result.scopes, raw.answers);
  pushScope(result.scopes, raw.data);
  pushScope(result.scopes, raw.form);
  pushScope(result.scopes, legalObj);
  pushScope(result.scopes, legalObj.extraFields);
  pushScope(result.scopes, regObj);
  pushScope(result.scopes, regObj.extraFields);
  pushScope(result.scopes, stampObj);
  pushScope(result.scopes, order as any);

  return result;
}

/**
 * Builds requirement hints (optionalFields / requiredFields / fieldSchema).
 */
function buildFieldRequirementHints(scopes: Record<string, any>[]): {
  optionalKeys: Set<string>;
  requiredKeys: Set<string>;
} {
  const optionalKeys = new Set<string>();
  const requiredKeys = new Set<string>();

  for (const scope of scopes) {
    const optList = scope.optionalFields || scope.optional_fields || scope.optionalKeys;
    if (Array.isArray(optList)) {
      optList.forEach((k: any) => {
        if (typeof k === 'string') optionalKeys.add(normalizeKey(k));
      });
    }
    const reqList = scope.requiredFields || scope.required_fields || scope.mandatoryFields || scope.requiredKeys;
    if (Array.isArray(reqList)) {
      reqList.forEach((k: any) => {
        if (typeof k === 'string') requiredKeys.add(normalizeKey(k));
      });
    }
    const schema = scope.fieldSchema || scope.fieldsMetadata || scope.schema;
    if (Array.isArray(schema)) {
      schema.forEach((item: any) => {
        if (item && typeof item === 'object' && item.name) {
          const nk = normalizeKey(String(item.name));
          if (item.optional === true || item.required === false) optionalKeys.add(nk);
          if (item.required === true || item.optional === false) requiredKeys.add(nk);
        }
      });
    }
  }

  return { optionalKeys, requiredKeys };
}

function lookupInScopes(
  scopes: Record<string, any>[],
  candidateKeys: string[],
  consumed: Set<string>,
  prefixGroup?: string
): { found: boolean; value: any; matchedKey?: string } {
  const normalizedCandidates = candidateKeys.map(normalizeKey);

  // First pass: look for a non-empty value across scopes
  for (const scope of scopes) {
    for (const [k, v] of Object.entries(scope)) {
      const nk = normalizeKey(k);
      if (normalizedCandidates.includes(nk)) {
        consumed.add(prefixGroup ? `${prefixGroup}.${nk}` : nk);
        consumed.add(nk);
        const actualVal = (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v && Object.keys(v).length <= 5)
          ? v.value
          : v;
        if (!isValueEmpty(actualVal) || typeof actualVal === 'boolean') {
          return { found: true, value: actualVal, matchedKey: k };
        }
      }
    }
  }

  // Second pass: see if key exists even if empty
  for (const scope of scopes) {
    for (const [k, v] of Object.entries(scope)) {
      const nk = normalizeKey(k);
      if (normalizedCandidates.includes(nk)) {
        const actualVal = (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v) ? v.value : v;
        return { found: true, value: actualVal, matchedKey: k };
      }
    }
  }

  return { found: false, value: null };
}

function resolveOptionalFlag(
  candidateKeys: string[],
  defaultOptional: boolean,
  hints: { optionalKeys: Set<string>; requiredKeys: Set<string> },
  rawScopedObj?: any
): boolean {
  for (const ck of candidateKeys) {
    const nk = normalizeKey(ck);
    if (hints.requiredKeys.has(nk)) return false;
    if (hints.optionalKeys.has(nk)) return true;
  }
  if (rawScopedObj && typeof rawScopedObj === 'object') {
    for (const ck of candidateKeys) {
      const val = rawScopedObj[ck];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        if (val.optional === true || val.required === false) return true;
        if (val.required === true || val.optional === false) return false;
      }
    }
  }
  return defaultOptional;
}

/**
 * Extracts all submitted checkboxes / declarations / amenities / selected options cleanly.
 * Strictly ignores `Available Options` catalogs and `Proof Summary` / `consentProof` indemnity checkboxes.
 */
function extractAllCheckboxes(order: Order, scopes: Record<string, any>[]): ExtractedCheckboxItem[] {
  const map = new Map<string, ExtractedCheckboxItem>();

  const addCheckbox = (rawKey: any, rawLabel: any, checked: boolean, isOptional = false, group?: string) => {
    const keyStr = safeLabelStr(rawKey, 'option');
    const cleanedLabel = cleanCheckboxStatement(safeLabelStr(rawLabel, keyStr), group);
    if (!cleanedLabel || isBannedNoiseText(cleanedLabel) || isPlatformIndemnityText(cleanedLabel)) return;
    if (/^(?:checkbox|option|declaration|term|point|item)\s*#?\s*\d*$/i.test(cleanedLabel)) return;
    if (/^(?:agreed|accepted|confirmed|yes|no|true|false|ticked|checked|unchecked)$/i.test(cleanedLabel)) return;

    const nkKey = normalizeKey(keyStr);
    const nkLabel = normalizeKey(cleanedLabel);
    if (isProofOrMetaContainerName(keyStr) || isProofOrMetaContainerName(group || '') || isBannedNoiseKey(keyStr)) {
      return;
    }
    if (group && isPlatformIndemnityText(group)) return;
    const isGenericConsentBox = /^checkbox\d+$/i.test(nkKey) && /^checkbox\s*\d+$/i.test(cleanedLabel);
    if ((PROOF_LEAF_KEYS.has(nkKey) && (!group || isProofOrMetaContainerName(group) || isGenericConsentBox)) || isGenericConsentBox) {
      return;
    }
    const dedupeKey = nkLabel || nkKey;
    if (!dedupeKey) return;
    if (!map.has(dedupeKey)) {
      map.set(dedupeKey, {
        key: keyStr || dedupeKey,
        label: cleanedLabel,
        checked: Boolean(checked),
        isOptional,
        group: group ? cleanDisplayLabel(group) : undefined
      });
    }
  };

  const checkboxContainerKeys = [
    'checkboxes', 'declarations', 'consents', 'amenities', 'fixtures',
    'selectedCheckboxes', 'formCheckboxes', 'checkedItems', 'tickedBoxes',
    'termsAndConditions', 'agreements', 'selectedOptions'
  ];

  const termsResponseKeys = [
    'termsResponses', 'checkboxResponses', 'declarationResponses', 'acceptedTerms', 'termsAndDeclarations'
  ];

  // 1. Explicit checkbox containers & termsResponses across all scopes
  for (const scope of scopes) {
    for (const tKey of termsResponseKeys) {
      if (scope[tKey]) {
        const { acceptedStatements } = unwrapTermsResponseArray(scope[tKey]);
        for (const stmt of acceptedStatements) {
          addCheckbox(stmt.key, stmt.label, stmt.checked, false, 'Accepted Declarations & Terms');
        }
      }
    }

    for (const containerKey of checkboxContainerKeys) {
      const container = scope[containerKey];
      if (!container) continue;

      if (Array.isArray(container)) {
        container.forEach((item, idx) => {
          if (typeof item === 'string') {
            addCheckbox(`${containerKey}_${idx}_${item}`, item.includes(' ') ? item : humanizeFieldName(item), true, false, humanizeFieldName(containerKey));
          } else if (item && typeof item === 'object') {
            const label = item.text || item.description || item.label || item.title || item.topic || item.name || item.key || '';
            const checked = Boolean(item.checked ?? item.value ?? item.selected ?? item.ticked ?? item.isChecked ?? true);
            const optional = Boolean(item.optional ?? (item.required === false));
            if (label) addCheckbox(item.key || item.name || label, String(label), checked, optional, humanizeFieldName(containerKey));
          }
        });
      } else if (typeof container === 'object') {
        Object.entries(container).forEach(([k, v]) => {
          if (typeof v === 'boolean') {
            addCheckbox(k, humanizeFieldName(k), v, false, humanizeFieldName(containerKey));
          } else if (v && typeof v === 'object' && ('checked' in v || 'value' in v || 'selected' in v || 'ticked' in v)) {
            const obj = v as any;
            const checked = Boolean(obj.checked ?? obj.value ?? obj.selected ?? obj.ticked);
            const label = obj.text || obj.description || obj.label || obj.title || obj.topic || humanizeFieldName(k);
            addCheckbox(k, String(label), checked, Boolean(obj.optional ?? (obj.required === false)), humanizeFieldName(containerKey));
          } else if (typeof v === 'string' && ['true', 'false', 'yes', 'no', 'checked', 'unchecked', 'on', 'off'].includes(v.toLowerCase())) {
            const checked = ['true', 'yes', 'checked', 'on'].includes(v.toLowerCase());
            addCheckbox(k, humanizeFieldName(k), checked, false, humanizeFieldName(containerKey));
          }
        });
      }
    }
  }

  // 2. Scan boolean fields inside valid form containers (explicitly skipping Proof, Available Options, and raw metadata/UI flags)
  const ignoredBooleanKeys = new Set([
    'hmacverified', 'isdecrypted', 'signatureverified', 'verified', 'party1signed', 'party2signed',
    'aiformatted', 'includesecondparty', 'includepropertyschedule', 'includewitnesses',
    'checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5', 'allaccepted',
    'isabove18', 'above18', 'filled', 'confirmed', 'answer', 'ticked', 'checked', 'selected',
    'optional', 'required', 'mandatory', 'signedbypoa',
    'haswitness', 'haswitnesses', 'hasparty2', 'includeparty2', 'isvalid', 'valid',
    'iscomplete', 'completed', 'submitted', 'encrypted', 'decrypted', 'agreed', 'accepted',
    'consentgiven', 'termsaccepted', 'privacyaccepted', 'disclaimeraccepted', 'indemnityaccepted',
    'isindividual', 'showpreview', 'draft', 'isdraft', 'checkbox', 'agree'
  ]);

  const walkForBooleans = (obj: any, groupName?: string, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 4) return;
    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => {
        if (!item || typeof item !== 'object') return;
        const itemName = String(item.title || item.name || item.key || '');
        if (isProofOrMetaContainerName(itemName)) return;
        if ('checked' in item || 'isChecked' in item || 'ticked' in item || 'selected' in item) {
          const label = item.text || item.description || item.label || item.title || item.topic || item.name || '';
          const checked = Boolean(item.checked ?? item.isChecked ?? item.ticked ?? item.selected ?? item.value);
          if (label) addCheckbox(item.key || item.name || label, String(label), checked, Boolean(item.optional), groupName);
        } else if ('topic' in item && 'answer' in item) {
          const { acceptedStatements } = unwrapTermsResponseArray([item]);
          for (const stmt of acceptedStatements) {
            addCheckbox(stmt.key, stmt.label, stmt.checked, false, 'Accepted Declarations & Terms');
          }
        } else {
          walkForBooleans(item, itemName || groupName, depth + 1);
        }
      });
      return;
    }

    for (const [k, v] of Object.entries(obj)) {
      const nk = normalizeKey(k);
      if (termsResponseKeys.map(normalizeKey).includes(nk)) {
        const { acceptedStatements } = unwrapTermsResponseArray(v);
        for (const stmt of acceptedStatements) {
          addCheckbox(stmt.key, stmt.label, stmt.checked, false, 'Accepted Declarations & Terms');
        }
        continue;
      }
      if (ignoredBooleanKeys.has(nk) || PROOF_LEAF_KEYS.has(nk) || isProofOrMetaContainerName(k) || isBannedNoiseKey(k)) continue;
      if (checkboxContainerKeys.map(normalizeKey).includes(nk)) continue;

      if (typeof v === 'boolean') {
        if (!v && !['amenities', 'fixtures'].includes(normalizeKey(groupName || ''))) continue;
        addCheckbox(`${groupName || 'root'}_${k}`, humanizeFieldName(k), v, false, groupName);
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        const subObj = v as Record<string, any>;
        if ('checked' in subObj || 'isChecked' in subObj || 'ticked' in subObj) {
          const label = subObj.text || subObj.description || subObj.label || subObj.title || subObj.topic || humanizeFieldName(k);
          const checked = Boolean(subObj.checked ?? subObj.isChecked ?? subObj.ticked ?? subObj.value);
          addCheckbox(k, String(label), checked, Boolean(subObj.optional), groupName);
        } else if (!['stampdata', 'esignstatus', 'uploadedfiles', 'documentsections', 'availableoptions'].includes(nk)) {
          const nextGroup = ['party1', 'party2', 'propertydetails', 'affidavitdetails', 'extrafields', 'legaldata', 'registrationdata', 'formdata', 'fields', 'answers'].includes(nk)
            ? humanizeFieldName(k)
            : groupName;
          walkForBooleans(subObj, nextGroup, depth + 1);
        }
      } else if (Array.isArray(v)) {
        walkForBooleans(v, humanizeFieldName(k), depth + 1);
      }
    }
  };

  if (order.rawPayload && typeof order.rawPayload === 'object') {
    walkForBooleans(order.rawPayload);
  }
  if (order.legalData) {
    walkForBooleans(order.legalData);
  }
  if (order.registrationData) {
    walkForBooleans(order.registrationData);
  }

  // 3. Check documentChecklist items for registration leads
  const regObj = safeObj(order.registrationData);
  if (Array.isArray(regObj.documentChecklist) && regObj.documentChecklist.length > 0) {
    regObj.documentChecklist.forEach((doc: any, idx: number) => {
      if (!doc || typeof doc !== 'object') return;
      addCheckbox(
        `doc_${safeLabelStr(doc.id, String(idx))}`,
        `${safeLabelStr(doc.label, 'Document')} (Uploaded / Submitted)`,
        Boolean(doc.uploaded || doc.verified),
        !doc.required,
        'Checklist Verification'
      );
    });
  }

  return Array.from(map.values());
}

/**
 * Extracts resolved summary fields, Party 1, optional Party 2, genuine witnesses, and Block 4 inputs
 * across top-level fields, `Blocks`, `Sections`, `Steps`, `legalData`, and `registrationData`.
 */
export function extractNestedOrderContext(order: Order): NestedOrderContext {
  const unwrapped = unwrapWebsiteAContainers(order);
  const { scopes, block1DocStampScopes, block2FirstPartyScopes, block3SecondPartyScopes, block4TermsInputsScopes, block5WitnessMetaScopes } = unwrapped;
  const dummyConsumed = new Set<string>();

  const pickFrom = (scopeList: Record<string, any>[], keys: string[], fallback = ''): string => {
    const res = lookupInScopes(scopeList, keys, dummyConsumed);
    if (res.found && !isValueEmpty(res.value)) {
      return typeof res.value === 'object' ? safeLabelStr(res.value) : String(res.value).trim();
    }
    return fallback;
  };

  const legalObj = safeObj(order?.legalData);
  const rawObj = safeObj(order?.rawPayload);
  const regObj = safeObj(order?.registrationData);
  const p1Raw = safeObj(legalObj.party1 || rawObj.party1);
  const p2Raw = safeObj(legalObj.party2 || rawObj.party2);

  const docSetupScopes = [...block1DocStampScopes, ...block5WitnessMetaScopes, ...scopes];
  const p1Scopes = [p1Raw, ...block2FirstPartyScopes, ...scopes];
  const p2Scopes = [p2Raw, ...block3SecondPartyScopes, ...scopes];

  const p1NameRaw = pickFrom(p1Scopes, [
    'fullName', 'name', 'deponentName', 'applicantName', 'firstPartyName', 'firstParty',
    'sellerName', 'sellerFullName', 'seller', 'landlordName', 'lessorName',
    'disclosingPartyName', 'employerName', 'firstPartnerName', 'founderName',
    'companyName', 'firmName', 'businessName', 'clientName', 'customerName'
  ], '');
  const orderFallbackName = order?.clientName || (order as any)?.customerName || '';
  const GENERIC_ROLE_NAME_RE = /^(?:client|customer|first\s*party|second\s*party|seller|buyer|purchaser|landlord|lessor|tenant|lessee|deponent|authorized\s*signatory)$/i;
  const p1CleanName = p1NameRaw && !GENERIC_ROLE_NAME_RE.test(p1NameRaw.trim())
    ? p1NameRaw
    : (orderFallbackName && !GENERIC_ROLE_NAME_RE.test(orderFallbackName.trim()) ? orderFallbackName : '');

  const p1Phone = pickFrom(p1Scopes, ['phone', 'mobile', 'mobileNumber', 'contactNumber', 'registeredPhone', 'whatsapp', 'sellerPhone', 'sellerMobile', 'sellerContact', 'landlordPhone', 'landlordMobile', 'clientPhone', 'customerPhone'], '');
  const p1Email = pickFrom(p1Scopes, ['email', 'emailAddress', 'sellerEmail', 'landlordEmail', 'lessorEmail', 'clientEmail', 'customerEmail'], '');
  const p1Age = pickFrom(p1Scopes, ['age', 'sellerAge', 'landlordAge', 'lessorAge', 'party1Age', 'deponentAge'], '');
  const p1Dob = pickFrom(p1Scopes, ['dob', 'dateOfBirth', 'birthDate', 'deponentDob', 'sellerDob'], '');
  const p1AgeOrDob = pickFrom(p1Scopes, ['ageDob', 'ageOrDob', 'ageAndDob'], '') ||
    (p1Age && p1Dob ? `${p1Age} Years (DOB: ${p1Dob})` : (p1Age || p1Dob));

  const resolvedStateHint = pickFrom(docSetupScopes, ['state', 'stateUt', 'stateOrUt', 'unionTerritory', 'jurisdictionState', 'stateName'], '') ||
    order?.state ||
    (order as any)?.stateName ||
    legalObj.state ||
    '';

  const pickBestAddress = (
    scopeList: Record<string, any>[],
    fallback = '',
    role: 'party1' | 'party2' = 'party1'
  ): string => {
    const party1AddrKeys = new Set([
      'address', 'fulladdress', 'residentialaddress', 'permanentaddress',
      'currentaddress', 'registeredaddress', 'landlordaddress', 'lessoraddress',
      'selleraddress', 'sellerfulladdress', 'sellerresidentialaddress',
      'party1address', 'firstpartyaddress', 'firstpartyfulladdress',
      'deponentaddress', 'applicantaddress', 'owneraddress'
    ]);
    const party2AddrKeys = new Set([
      'address', 'fulladdress', 'residentialaddress', 'permanentaddress',
      'currentaddress', 'registeredaddress',
      'buyeraddress', 'buyerfulladdress', 'buyerresidentialaddress',
      'purchaseraddress', 'purchaserfulladdress', 'secondpartyaddress', 'secondpartyfulladdress',
      'tenantaddress', 'lesseeaddress', 'party2address', 'receivingpartyaddress', 'serviceprovideraddress'
    ]);
    const addrKeys = role === 'party2' ? party2AddrKeys : party1AddrKeys;
    const rolePreferredKeys = role === 'party2'
      ? new Set(['buyeraddress', 'buyerfulladdress', 'purchaseraddress', 'secondpartyaddress', 'tenantaddress', 'lesseeaddress', 'party2address'])
      : new Set(['selleraddress', 'sellerfulladdress', 'landlordaddress', 'lessoraddress', 'party1address', 'firstpartyaddress', 'deponentaddress']);

    const stateNorm = normalizeKey(resolvedStateHint);
    const preferredCandidates: string[] = [];
    const candidates: string[] = [];
    for (const scope of scopeList) {
      for (const [k, v] of Object.entries(scope)) {
        const nk = normalizeKey(k);
        if (!addrKeys.has(nk)) continue;
        const actual = (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v) ? v.value : v;
        if (isValueEmpty(actual)) continue;
        let s = (typeof actual === 'object' ? safeLabelStr(actual) : String(actual)).trim();
        if (!s) continue;
        s = s.replace(/^(?:(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?\s*[,;:\-–—]+\s*)+/i, '').trim();
        if (!s || /^₹|^(?:rs\.?|inr)\s*\d/i.test(s) || /^[\d,./\-\s]+$/.test(s)) continue;
        if (rolePreferredKeys.has(nk) && !preferredCandidates.some((c) => normalizeKey(c) === normalizeKey(s))) {
          preferredCandidates.push(s);
        }
        if (!candidates.some((c) => normalizeKey(c) === normalizeKey(s))) {
          candidates.push(s);
        }
      }
    }
    if (preferredCandidates.length > 0) {
      preferredCandidates.sort((a, b) => b.length - a.length);
      return preferredCandidates[0];
    }
    if (fallback && !isValueEmpty(fallback) && !candidates.some((c) => normalizeKey(c) === normalizeKey(fallback))) {
      candidates.push(fallback.trim());
    }
    // Also assemble from split address parts if present in scopeList
    const house = pickFrom(scopeList, ['houseNo', 'houseFlatNo', 'flatNo', 'doorNo', 'plotNo', 'buildingName', 'apartment'], '');
    const street = pickFrom(scopeList, ['street', 'streetName', 'road', 'roadName', 'lane', 'landmark'], '');
    const locality = pickFrom(scopeList, ['colony', 'locality', 'area', 'sector', 'village', 'tehsil'], '');
    const city = pickFrom(scopeList, ['city', 'town', 'district', 'cityDistrict'], '');
    const st = pickFrom(scopeList, ['state', 'stateName', 'stateUt', 'stateOrUt'], '');
    const pin = pickFrom(scopeList, ['pincode', 'pinCode', 'postalCode', 'zip'], '');
    const splitParts = [house, street, locality, city, st].filter(Boolean);
    if (splitParts.length >= 2) {
      const assembled = splitParts.join(', ') + (pin && !splitParts.join(', ').includes(pin) ? ` - ${pin}` : '');
      candidates.push(assembled);
    }

    const detailed = candidates.filter((c) => {
      const nc = normalizeKey(c);
      if (!nc) return false;
      if (stateNorm && nc === stateNorm) return false;
      return /[0-9,]/.test(c) || c.trim().split(/\s+/).length >= 3;
    });
    if (detailed.length > 0) {
      detailed.sort((a, b) => b.length - a.length);
      return detailed[0];
    }
    const nonState = candidates.filter((c) => !stateNorm || normalizeKey(c) !== stateNorm);
    if (nonState.length > 0) {
      nonState.sort((a, b) => b.length - a.length);
      return nonState[0];
    }
    return candidates[0] || '';
  };

  const party1: ResolvedPartyDetails = {
    entityType: pickFrom(p1Scopes, ['entityType', 'firstPartyEntityType', 'party1EntityType', 'sellerEntityType', 'landlordEntityType', 'lessorEntityType', 'deponentEntityType', 'applicantEntityType', 'constitutionType', 'partyType'], ''),
    fullName: p1CleanName || orderFallbackName || 'Client',
    relationshipType: pickFrom(p1Scopes, ['relationshipType', 'party1RelationshipType', 'sellerRelationshipType', 'relationType'], 'S/o'),
    relativeName: pickFrom(p1Scopes, ['fatherHusbandName', 'fatherOrHusbandName', 'fatherHusbandSpouseName', 'relativeName', 'fatherName', 'husbandName', 'spouseName', 'sellerFatherName', 'sellerFatherHusbandName', 'landlordFatherName', 'lessorFatherName', 'party1FatherName', 'deponentFatherName'], ''),
    age: p1Age,
    dob: p1Dob,
    ageOrDob: p1AgeOrDob,
    pan: pickFrom(p1Scopes, ['pan', 'panNumber', 'panCard', 'incomeTaxPan', 'sellerPan', 'sellerPanNumber', 'landlordPan', 'lessorPan', 'party1Pan'], regObj.panNumber || ''),
    aadhaar: pickFrom(p1Scopes, ['aadhaar', 'aadhaarNumber', 'aadhaarCard', 'aadhar', 'aadharNumber', 'aadhaarLast4', 'sellerAadhaar', 'sellerAadhaarNumber', 'landlordAadhaar', 'lessorAadhaar'], regObj.aadhaarNumber || ''),
    phone: p1Phone || (order?.clientPhone && !/^(not provided|n\/a)$/i.test(order.clientPhone) ? order.clientPhone : '') || (order as any)?.customerPhone || regObj.contactNumber || '',
    email: p1Email || order?.clientEmail || (order as any)?.customerEmail || regObj.email || '',
    address: pickBestAddress(p1Scopes, regObj.businessAddress || '', 'party1'),
    pincode: pickFrom(p1Scopes, ['sellerPincode', 'landlordPincode', 'pincode', 'pinCode', 'postalCode', 'zip'], ''),
    signedByPoa: Boolean(p1Raw.signedByPoa ?? rawObj.signedByPoa),
    poaHolderName: pickFrom(p1Scopes, ['poaHolderName', 'poaDetails', 'poaHolder'], ''),
    propertyOwnershipProofType: pickFrom(p1Scopes, ['propertyOwnershipProofType', 'proofOfPropertyOwnerType', 'proofOfPropertyOwnership', 'ownershipProofType', 'propertyProofType', 'landlordProofType'], ''),
    occupantDetails: '',
    authorizedSignatory: pickFrom(p1Scopes, ['authorizedSignatory', 'signatoryName', 'partnerName', 'directorName', 'proprietorName', 'representedBy', 'firstPartySignatory'], ''),
    designation: pickFrom(p1Scopes, ['designation', 'signatoryDesignation', 'capacity', 'firstPartyDesignation'], ''),
    gstin: pickFrom(p1Scopes, ['gstin', 'gstNumber', 'gstNo', 'sellerGstin', 'firstPartyGstin'], ''),
    cin: pickFrom(p1Scopes, ['cin', 'llpin', 'registrationNumber', 'regNumber', 'firstPartyCin'], '')
  };

  // Second party if block3 / party2 / tenant / buyer / purchaser / service provider genuinely has details
  const p2StrictScopes = [p2Raw, ...block3SecondPartyScopes];
  const p2FullNameCandidate = pickFrom(
    p2StrictScopes,
    [
      'fullName', 'name', 'secondPartyName', 'secondPartyFullName', 'secondParty',
      'tenantName', 'lesseeName', 'buyerName', 'buyerFullName', 'buyer',
      'purchaserName', 'purchaserFullName', 'purchaser', 'vendeeName',
      'transfereeName', 'receivingPartyName', 'receivingParty',
      'serviceProviderName', 'freelancerName', 'contractorName',
      'vendorName', 'supplierName', 'counterpartyName', 'sponsorName', 'borrowerName',
      'coFounderName', 'partner2Name', 'secondPartnerName', 'employeeName',
      'licenseeName', 'franchiseeName', 'influencerName', 'creatorName', 'party2Name',
      'companyName', 'firmName'
    ],
    ''
  );
  const p2FullName = (p2FullNameCandidate && !GENERIC_ROLE_NAME_RE.test(p2FullNameCandidate.trim()) ? p2FullNameCandidate : '') ||
    pickFrom(
      scopes,
      [
        'secondPartyName', 'secondPartyFullName', 'secondParty', 'tenantName',
        'lesseeName', 'party2Name', 'buyerName', 'buyerFullName', 'buyer',
        'purchaserName', 'purchaserFullName', 'purchaser', 'vendeeName',
        'transfereeName', 'receivingPartyName', 'receivingParty',
        'serviceProviderName', 'freelancerName', 'contractorName',
        'supplierName', 'counterpartyName', 'borrowerName',
        'coFounderName', 'partner2Name', 'secondPartnerName', 'employeeName',
        'licenseeName', 'franchiseeName', 'influencerName', 'creatorName'
      ],
      ''
    );
  const p2Phone = pickFrom(p2StrictScopes, ['phone', 'mobile', 'mobileNumber', 'contactNumber', 'whatsapp'], '') ||
    pickFrom(
      scopes,
      [
        'secondPartyPhone', 'secondPartyMobile', 'secondPartyContact',
        'tenantPhone', 'tenantMobile', 'lesseePhone', 'lesseeMobile',
        'buyerPhone', 'buyerMobile', 'buyerContact', 'purchaserPhone', 'purchaserMobile',
        'receivingPartyPhone', 'serviceProviderPhone', 'party2Phone', 'party2Mobile'
      ],
      ''
    );
  const p2Email = pickFrom(p2StrictScopes, ['email', 'emailAddress', 'emailId'], '') ||
    pickFrom(
      scopes,
      [
        'secondPartyEmail', 'tenantEmail', 'lesseeEmail',
        'buyerEmail', 'purchaserEmail', 'receivingPartyEmail',
        'serviceProviderEmail', 'party2Email'
      ],
      ''
    );
  const p2Address =
    pickFrom(p2StrictScopes, ['address', 'fullAddress', 'permanentAddress', 'currentAddress', 'residentialAddress'], '') ||
    pickFrom(
      scopes,
      [
        'secondPartyAddress', 'secondPartyFullAddress', 'tenantAddress', 'lesseeAddress',
        'buyerAddress', 'buyerFullAddress', 'buyerResidentialAddress',
        'purchaserAddress', 'purchaserFullAddress', 'receivingPartyAddress',
        'serviceProviderAddress', 'party2Address'
      ],
      ''
    ) ||
    pickBestAddress(p2StrictScopes, '', 'party2');
  const p2Relative = pickFrom(p2StrictScopes, ['fatherHusbandName', 'fatherOrHusbandName', 'relativeName', 'fatherName', 'husbandName'], '') ||
    pickFrom(scopes, ['secondPartyFatherName', 'buyerFatherName', 'buyerFatherHusbandName', 'purchaserFatherName', 'tenantFatherName', 'party2FatherName'], '');
  const p2Age = pickFrom(p2StrictScopes, ['age', 'dob', 'dateOfBirth', 'ageDob', 'ageOrDob'], '') ||
    pickFrom(scopes, ['buyerAge', 'buyerDob', 'secondPartyAge', 'secondPartyDob', 'tenantAge', 'party2Age'], '');
  const p2Entity = pickFrom(p2StrictScopes, ['entityType', 'secondPartyEntityType', 'party2EntityType', 'lesseeEntityType', 'tenantEntityType', 'buyerEntityType'], '') ||
    pickFrom(scopes, ['secondPartyEntityType', 'party2EntityType', 'buyerEntityType', 'lesseeEntityType', 'tenantEntityType'], '');
  const p2Pan = pickFrom(p2StrictScopes, ['pan', 'panNumber', 'panCard'], '') ||
    pickFrom(scopes, ['secondPartyPan', 'buyerPan', 'buyerPanNumber', 'purchaserPan', 'tenantPan', 'party2Pan'], '');
  const p2Aadhaar = pickFrom(p2StrictScopes, ['aadhaar', 'aadhaarNumber', 'aadhaarLast4', 'aadhar', 'aadharNumber'], '') ||
    pickFrom(scopes, ['secondPartyAadhaar', 'buyerAadhaar', 'buyerAadhaarNumber', 'purchaserAadhaar', 'tenantAadhaar', 'party2Aadhaar'], '');
  const hasRealParty2 = Boolean(
    (p2FullName && !/^(second party|buyer|tenant|none|na|n\/a|not provided)$/i.test(p2FullName.trim())) ||
    p2Phone ||
    p2Email ||
    p2Address ||
    p2Relative
  );

  const party2: ResolvedPartyDetails | undefined = hasRealParty2
    ? {
        entityType: p2Entity,
        fullName: p2FullName || 'Second Party',
        relationshipType: pickFrom(p2StrictScopes, ['relationshipType', 'party2RelationshipType', 'buyerRelationshipType'], 'S/o'),
        relativeName: p2Relative,
        age: p2Age,
        dob: pickFrom(p2StrictScopes, ['dob', 'dateOfBirth'], '') || pickFrom(scopes, ['buyerDob', 'secondPartyDob', 'party2Dob'], ''),
        ageOrDob: p2Age,
        pan: p2Pan,
        aadhaar: p2Aadhaar,
        phone: p2Phone,
        email: p2Email,
        address: p2Address,
        pincode: pickFrom(p2StrictScopes, ['pincode', 'pinCode'], '') || pickFrom(scopes, ['buyerPincode', 'secondPartyPincode', 'party2Pincode'], ''),
        signedByPoa: false,
        poaHolderName: '',
        propertyOwnershipProofType: '',
        occupantDetails: pickFrom([...p2StrictScopes, ...scopes], ['occupantDetails', 'familyMemberDetails', 'occupants'], ''),
        authorizedSignatory: pickFrom(p2StrictScopes, ['authorizedSignatory', 'signatoryName', 'partnerName', 'directorName', 'representedBy'], '') ||
          pickFrom(scopes, ['secondPartySignatory', 'buyerSignatory', 'tenantSignatory'], ''),
        designation: pickFrom(p2StrictScopes, ['designation', 'signatoryDesignation', 'capacity'], '') ||
          pickFrom(scopes, ['secondPartyDesignation', 'buyerDesignation'], ''),
        gstin: pickFrom(p2StrictScopes, ['gstin', 'gstNumber', 'gstNo'], '') || pickFrom(scopes, ['secondPartyGstin', 'buyerGstin', 'vendorGstin'], ''),
        cin: pickFrom(p2StrictScopes, ['cin', 'llpin', 'registrationNumber'], '') || pickFrom(scopes, ['secondPartyCin', 'vendorCin'], '')
      }
    : undefined;

  // Witnesses: capture full details (Name, Father/Husband Name, Address, Phone, Email, Profession)
  // and MERGE array entries with flat witness1/2/3 fields so Witness 1 Full Name is never lost.
  const witnesses: ResolvedWitnessItem[] = [];
  const rawWitnessCandidates = [
    legalObj.witnesses,
    rawObj.witnesses,
    ...block5WitnessMetaScopes.map((s) => s.witnesses || s.witnessDetails)
  ].filter(Boolean);

  for (const cand of rawWitnessCandidates) {
    const arr = safeArr(cand);
    if (arr.length > 0) {
      for (let i = 0; i < arr.length; i++) {
        const w = arr[i];
        if (typeof w === 'string') {
          if (!isPlaceholderWitnessText(w)) {
            witnesses.push({ name: w.trim(), address: '', phone: '' });
          }
        } else if (w && typeof w === 'object') {
          const wName = String(w.fullName || w.name || w.fullLegalName || w.witnessFullName || w.witnessName || '').trim();
          const wFather = String(w.fatherName || w.fatherHusbandName || w.fatherOrHusbandName || w.relativeName || '').trim();
          const wAddr = String(w.address || w.fullAddress || w.residentialAddress || '').trim();
          const wPhone = String(w.phone || w.mobile || w.mobileNumber || w.contactNumber || '').trim();
          const wEmail = String(w.email || w.emailAddress || '').trim();
          const wProf = String(w.profession || w.occupation || '').trim();
          const hasReal =
            !isPlaceholderWitnessText(wName) ||
            !isPlaceholderWitnessText(wFather) ||
            (!isPlaceholderWitnessText(wAddr) && wAddr.length > 3) ||
            !isPlaceholderWitnessText(wPhone) ||
            !isPlaceholderWitnessText(wEmail) ||
            !isPlaceholderWitnessText(wProf);
          if (hasReal) {
            witnesses.push({
              name: isPlaceholderWitnessText(wName) ? `Witness ${i + 1}` : wName,
              ...(isPlaceholderWitnessText(wFather) ? {} : { fatherName: wFather }),
              address: isPlaceholderWitnessText(wAddr) ? '' : wAddr,
              phone: isPlaceholderWitnessText(wPhone) ? '' : wPhone,
              ...(isPlaceholderWitnessText(wEmail) ? {} : { email: wEmail }),
              ...(isPlaceholderWitnessText(wProf) ? {} : { profession: wProf })
            });
          }
        }
      }
      if (witnesses.length > 0) break;
    } else if (typeof cand === 'string' && !isPlaceholderWitnessText(cand)) {
      const split = cand.split(/[\n;]+/).map((s) => s.trim()).filter((s) => !isPlaceholderWitnessText(s));
      split.forEach((name) => witnesses.push({ name, address: '', phone: '' }));
      if (witnesses.length > 0) break;
    }
  }

  // Merge/backfill explicit witness1/witness2/witness3 flat fields (even when array entries lacked a name!)
  const witnessScopes = [...block5WitnessMetaScopes, ...scopes];
  const ordinalNames = ['first', 'second', 'third'];
  for (const idx of [1, 2, 3]) {
    const ord = ordinalNames[idx - 1];
    const wn = pickFrom(
      witnessScopes,
      [
        `witness${idx}FullName`,
        `witness${idx}FullLegalName`,
        `witness${idx}Name`,
        `witnessFullName${idx}`,
        `witnessName${idx}`,
        `${ord}WitnessFullName`,
        `${ord}WitnessName`,
        `witness${idx}`,
        idx === 1 ? 'witnessFullName' : '',
        idx === 1 ? 'witnessName' : ''
      ].filter(Boolean),
      ''
    );
    const wf = pickFrom(
      witnessScopes,
      [
        `witness${idx}FatherName`,
        `witness${idx}FatherHusbandName`,
        `witness${idx}FatherOrHusbandName`,
        `witness${idx}RelativeName`,
        `${ord}WitnessFatherName`,
        idx === 1 ? 'witnessFatherName' : ''
      ].filter(Boolean),
      ''
    );
    const wa = pickFrom(
      witnessScopes,
      [
        `witness${idx}Address`,
        `witness${idx}FullAddress`,
        `witnessAddress${idx}`,
        `${ord}WitnessAddress`,
        idx === 1 ? 'witnessAddress' : ''
      ].filter(Boolean),
      ''
    );
    const wp = pickFrom(
      witnessScopes,
      [
        `witness${idx}Phone`,
        `witness${idx}Mobile`,
        `witness${idx}MobileNumber`,
        `witnessPhone${idx}`,
        `${ord}WitnessPhone`,
        idx === 1 ? 'witnessPhone' : '',
        idx === 1 ? 'witnessMobile' : ''
      ].filter(Boolean),
      ''
    );
    const we = pickFrom(
      witnessScopes,
      [
        `witness${idx}Email`,
        `witness${idx}EmailAddress`,
        `witnessEmail${idx}`,
        `${ord}WitnessEmail`,
        idx === 1 ? 'witnessEmail' : ''
      ].filter(Boolean),
      ''
    );
    const wprof = pickFrom(
      witnessScopes,
      [
        `witness${idx}Profession`,
        `witness${idx}Occupation`,
        `witnessProfession${idx}`,
        `${ord}WitnessProfession`,
        idx === 1 ? 'witnessProfession' : ''
      ].filter(Boolean),
      ''
    );
    const hasFlat =
      !isPlaceholderWitnessText(wn) ||
      !isPlaceholderWitnessText(wf) ||
      !isPlaceholderWitnessText(wa) ||
      !isPlaceholderWitnessText(wp) ||
      !isPlaceholderWitnessText(we) ||
      !isPlaceholderWitnessText(wprof);

    if (!hasFlat) continue;
    const existing = witnesses[idx - 1];
    if (existing) {
      if ((!existing.name || /^Witness(?:\s*\d+)?$/i.test(existing.name)) && !isPlaceholderWitnessText(wn)) {
        existing.name = wn;
      }
      if (!existing.fatherName && !isPlaceholderWitnessText(wf)) existing.fatherName = wf;
      if (!existing.address && !isPlaceholderWitnessText(wa)) existing.address = wa;
      if (!existing.phone && !isPlaceholderWitnessText(wp)) existing.phone = wp;
      if (!existing.email && !isPlaceholderWitnessText(we)) existing.email = we;
      if (!existing.profession && !isPlaceholderWitnessText(wprof)) existing.profession = wprof;
    } else if (witnesses.length === idx - 1) {
      witnesses.push({
        name: isPlaceholderWitnessText(wn) ? `Witness ${idx}` : wn,
        ...(isPlaceholderWitnessText(wf) ? {} : { fatherName: wf }),
        address: isPlaceholderWitnessText(wa) ? '' : wa,
        phone: isPlaceholderWitnessText(wp) ? '' : wp,
        ...(isPlaceholderWitnessText(we) ? {} : { email: we }),
        ...(isPlaceholderWitnessText(wprof) ? {} : { profession: wprof })
      });
    }
  }

  const verificationDate = pickFrom(docSetupScopes, ['verificationDate', 'verifiedDate', 'dateOfVerification', 'swornDate'], '');
  const executionDate = pickFrom(docSetupScopes, ['executionDate', 'agreementDate', 'dateOfExecution'], '') || verificationDate;
  const resolvedState = resolvedStateHint || 'Delhi';
  const rawVerificationPlace = pickFrom(docSetupScopes, ['verificationPlace', 'placeOfVerification', 'verifiedAt', 'swornPlace', 'verificationCity'], '');
  const rawExecutionPlace = pickFrom(docSetupScopes, ['executionPlace', 'placeOfExecution', 'executionCity', 'city'], '');
  const verificationPlace = rawVerificationPlace && normalizeKey(rawVerificationPlace) !== normalizeKey(resolvedState) ? rawVerificationPlace : '';
  const executionPlace =
    rawExecutionPlace && normalizeKey(rawExecutionPlace) !== normalizeKey(resolvedState)
      ? rawExecutionPlace
      : verificationPlace;

  const dutyKeyList = [
    'stampDutyValue', 'stampDutyAmount', 'stampPaperValue', 'stampValue',
    'stampDuty', 'stampAmount', 'eStampValue', 'stampPaperAmount', 'stampDutyRs'
  ].map(normalizeKey);
  const dutyCandidates: any[] = [];
  for (const scope of docSetupScopes) {
    for (const [k, v] of Object.entries(scope)) {
      if (dutyKeyList.includes(normalizeKey(k))) {
        const actual = (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v) ? (v as any).value : v;
        dutyCandidates.push(actual);
      }
    }
  }
  const stampObj = safeObj(order?.stampData);
  dutyCandidates.push(
    order?.stampDutyValue,
    (order as any)?.stampDutyAmount,
    legalObj.stampDutyAmount,
    legalObj.stampDutyValue,
    stampObj.stampDutyAmount
  );
  let stampDutyValue = 0;
  for (const cand of dutyCandidates) {
    if (cand === undefined || cand === null || cand === '') continue;
    const n = Number(String(cand).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n) && n > 0) {
      stampDutyValue = n;
      break;
    }
  }

  const stampDutyPaidBy = pickFrom(docSetupScopes, ['stampDutyPaidBy', 'stampPaidBy', 'costPaidBy', 'stampCostPaidBy', 'dutyPaidBy', 'borneBy'], order?.stampDutyPaidBy || '');
  const stampPaperMode = pickFrom(docSetupScopes, ['stampPaperOverride', 'stampPaperMode', 'stampProcurementMode', 'procurementMode', 'stampMode', 'eStampMode', 'stampPaperOption', 'stampOverride'], '');
  const documentCategory = pickFrom(docSetupScopes, ['documentCategory', 'rentCategory', 'leaseCategory', 'agreementCategory', 'tenancyCategory', 'premisesCategory', 'categoryType', 'subCategory', 'premisesType'], '');
  const purpose = pickFrom([...block4TermsInputsScopes, ...docSetupScopes], ['purposeOfTenancy', 'specificPurpose', 'tenancyPurpose', 'purpose', 'reason', 'reasonForAffidavit', 'reasonForNameChange'], '');

  // Clean block4 entries (skip internal UI metadata, page numbers, order IDs, raw clickwrap immunity, and unwrap termsResponses)
  const block4Entries: Array<{ key: string; label: string; value: any }> = [];
  const seenB4 = new Set<string>();
  const pushB4 = (k: string, label: string, val: any) => {
    const cleanLbl = cleanDisplayLabel(label) || humanizeFieldName(k);
    const nk = normalizeKey(k);
    const nl = normalizeKey(cleanLbl);
    if (!nk || !nl || seenB4.has(nk) || seenB4.has(nl) || SKIP_SYSTEM_KEYS.has(nk) || PROOF_LEAF_KEYS.has(nk) || isBannedNoiseKey(k) || isBannedNoiseKey(cleanLbl)) {
      return;
    }
    if (isValueEmpty(val) || typeof val === 'boolean' || isRawBase64Blob(val)) return;
    if (typeof val === 'string' && (isPlatformIndemnityText(val) || isBannedNoiseText(val))) return;
    seenB4.add(nk);
    seenB4.add(nl);
    block4Entries.push({ key: k, label: cleanLbl, value: val });
  };

  for (const b4 of block4TermsInputsScopes) {
    for (const [k, rawV] of Object.entries(b4)) {
      const nk = normalizeKey(k);
      if (['termsresponses', 'checkboxresponses', 'declarationresponses', 'acceptedterms', 'termsanddeclarations'].includes(nk)) {
        const { fieldPairs } = unwrapTermsResponseArray(rawV);
        for (const pair of fieldPairs) {
          pushB4(pair.key, pair.label, pair.value);
        }
        continue;
      }
      const v = tryParseJsonStructured(rawV);
      if (Array.isArray(v) && v.every((x) => x && typeof x === 'object' && ('topic' in x || 'question' in x) && ('answer' in x || 'value' in x))) {
        const { fieldPairs } = unwrapTermsResponseArray(v);
        for (const pair of fieldPairs) {
          pushB4(pair.key, pair.label, pair.value);
        }
        continue;
      }
      pushB4(k, humanizeFieldName(k), v);
    }
  }

  // Deduplicated clean entries across all labeledEntries (in natural payload order)
  const allCleanFields: Array<{ key: string; label: string; value: any }> = [];
  const seenClean = new Set<string>();
  for (const item of unwrapped.labeledEntries) {
    if (isValueEmpty(item.value) || typeof item.value === 'boolean' || isRawBase64Blob(item.value)) continue;
    const nk = normalizeKey(item.key);
    const cleanLbl = cleanDisplayLabel(item.label) || humanizeFieldName(item.key);
    const nl = normalizeKey(cleanLbl);
    if (SKIP_SYSTEM_KEYS.has(nk) || PROOF_LEAF_KEYS.has(nk) || isBannedNoiseKey(item.key) || seenClean.has(nk) || (nl && seenClean.has(nl))) continue;
    if (typeof item.value === 'string' && (isPlatformIndemnityText(item.value) || isBannedNoiseText(item.value))) continue;
    seenClean.add(nk);
    if (nl) seenClean.add(nl);
    allCleanFields.push({ key: item.key, label: cleanLbl, value: item.value });
  }

  return {
    clientName: party1.fullName,
    clientPhone: party1.phone,
    clientEmail: party1.email,
    state: resolvedState,
    stampDutyValue,
    stampDutyPaidBy,
    stampPaperMode,
    executionDate,
    executionPlace,
    verificationDate,
    verificationPlace,
    documentCategory,
    purpose,
    party1,
    party2,
    hasRealParty2,
    witnesses,
    hasWitnesses: witnesses.length > 0,
    block4Entries,
    allCleanFields
  };
}

function collectRemainingFields(
  sourceObj: any,
  consumed: Set<string>,
  hints: { optionalKeys: Set<string>; requiredKeys: Set<string> },
  prefixGroup?: string,
  depth = 0
): ExtractedFieldItem[] {
  if (!sourceObj || typeof sourceObj !== 'object' || Array.isArray(sourceObj) || depth > 4) return [];
  const items: ExtractedFieldItem[] = [];

  for (const [k, rawV] of Object.entries(sourceObj)) {
    const nk = normalizeKey(k);
    const fullNk = prefixGroup ? `${prefixGroup}.${nk}` : nk;
    const v = tryParseJsonStructured(rawV);

    if (['termsresponses', 'checkboxresponses', 'declarationresponses', 'acceptedterms', 'termsanddeclarations'].includes(nk)) {
      consumed.add(fullNk);
      consumed.add(nk);
      const { fieldPairs } = unwrapTermsResponseArray(v);
      for (const pair of fieldPairs) {
        items.push({
          key: pair.key,
          label: pair.label,
          value: pair.value,
          isOptional: false,
          isEmpty: false,
          fullWidth: pair.value.length > 65
        });
      }
      continue;
    }

    if (
      SKIP_SYSTEM_KEYS.has(nk) ||
      PROOF_LEAF_KEYS.has(nk) ||
      isProofOrMetaContainerName(k) ||
      isBannedNoiseKey(k) ||
      consumed.has(fullNk) ||
      consumed.has(nk)
    ) {
      continue;
    }

    if (typeof v === 'boolean') continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && ('checked' in v || 'isChecked' in v || 'ticked' in v)) continue;
    if (isRawBase64Blob(v)) continue;

    consumed.add(fullNk);
    consumed.add(nk);

    let actualVal = v;
    let isOpt = hints.optionalKeys.has(nk);
    if (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v && Object.keys(v).length <= 5) {
      actualVal = (v as any).value;
      if ((v as any).optional === true || (v as any).required === false) isOpt = true;
      if ((v as any).required === true || (v as any).optional === false) isOpt = false;
    }

    if (isRawBase64Blob(actualVal)) continue;

    // Unwrap nested sub-objects cleanly instead of rendering nested JSON/sub-card dumps
    if (actualVal && typeof actualVal === 'object' && !Array.isArray(actualVal)) {
      const nestedItems = collectRemainingFields(actualVal, consumed, hints, prefixGroup, depth + 1);
      items.push(...nestedItems);
      continue;
    }

    if (Array.isArray(actualVal) && actualVal.every((x) => x && typeof x === 'object' && ('topic' in x || 'question' in x) && ('answer' in x || 'value' in x))) {
      const { fieldPairs } = unwrapTermsResponseArray(actualVal);
      for (const pair of fieldPairs) {
        items.push({
          key: pair.key,
          label: pair.label,
          value: pair.value,
          isOptional: false,
          isEmpty: false,
          fullWidth: pair.value.length > 65
        });
      }
      continue;
    }

    const empty = isValueEmpty(actualVal);
    if (empty) continue;

    if (typeof actualVal === 'string' && (isPlatformIndemnityText(actualVal) || isBannedNoiseText(actualVal))) continue;

    items.push({
      key: k,
      label: cleanDisplayLabel(humanizeFieldName(k)) || humanizeFieldName(k),
      value: actualVal,
      isOptional: isOpt,
      isEmpty: false,
      fullWidth: typeof actualVal === 'object' || (typeof actualVal === 'string' && actualVal.length > 65)
    });
  }

  return items;
}

export function extractCompleteOrderInspection(order: Order): ExtractedOrderInspection {
  const unwrapped = unwrapWebsiteAContainers(order);
  const {
    scopes,
    block1DocStampScopes,
    block2FirstPartyScopes,
    block3SecondPartyScopes,
    block4TermsInputsScopes,
    block5WitnessMetaScopes
  } = unwrapped;
  const ctx = extractNestedOrderContext(order);
  const hints = buildFieldRequirementHints(scopes);
  const consumed = new Set<string>();

  const combinedTitle = `${order.formType || ''} ${order.formName || ''} ${order.legalData?.documentTitle || ''} ${order.legalData?.documentType || ''} ${order.registrationData?.serviceTitle || ''}`.toLowerCase();
  const parsedPropCheck = safeObj(order.legalData?.propertyDetails || (order.rawPayload as any)?.propertyDetails);
  const hasRentPropValues = ['monthlyRent', 'monthlyRentOrConsideration', 'leaseCommencementDate', 'leaseTenure', 'securityDeposit', 'agreementDurationMonths']
    .some((k) => !isValueEmpty(parsedPropCheck[k]));

  const isRentAgreement =
    combinedTitle.includes('rent') ||
    combinedTitle.includes('lease') ||
    combinedTitle.includes('tenancy') ||
    combinedTitle.includes('leave and license') ||
    combinedTitle.includes('leave_and_license') ||
    hasRentPropValues ||
    !isValueEmpty((order.rawPayload as any)?.purposeOfTenancy) ||
    !isValueEmpty((order.rawPayload as any)?.leaseCommencementDate);

  const isBusinessDoc = /\b(gst|msme|udyam|company|llp|partnership|proprietorship|firm|corporate|vendor|sponsorship|co-founder|cofounder|itr|income\s*tax|trademark|fssai|shop\s*act|trade\s*license|business|commercial|employment|nda|service\s*agreement)\b/i.test(combinedTitle);
  const entityLower = String(ctx.party1.entityType || '').toLowerCase().trim();
  const hasCorporateEntity = /\b(company|pvt|private|public|llp|partnership|firm|proprietor|trust|society|ngo|huf|corporate|business|organization|organisation|enterprise)\b/i.test(entityLower);
  const hideBusinessFields = !isBusinessDoc && !hasCorporateEntity;

  const isFieldApplicable = (fieldKey: string, val: any): boolean => {
    const nk = normalizeKey(fieldKey);
    if (isValueEmpty(val)) return false;
    if (hideBusinessFields && BUSINESS_ONLY_KEYS.has(nk)) return false;
    if (hideBusinessFields && (nk === 'entitytype' || nk === 'party1entitytype') && /^(individual|personal|self|natural\s*person)$/i.test(String(val).trim())) {
      // Show Entity Type: Individual ONLY if explicitly part of party1 object or block2, omit if it's noise?
      // Actually showing Entity Type: Individual when explicitly submitted is fine, while hiding constitution/business/trade-name!
      return true;
    }
    if (!isRentAgreement && RENT_ONLY_KEYS.has(nk)) {
      const hasAnyRealProp = Object.values(parsedPropCheck).some((pv) => !isValueEmpty(pv));
      if (!hasAnyRealProp) return false;
    }
    return true;
  };

  const sections: ExtractedFormSection[] = [];

  const makeField = (
    id: string,
    label: string,
    candidateKeys: string[],
    opts: {
      defaultOptional?: boolean;
      customScopes?: Record<string, any>[];
      prefixGroup?: string;
      formatValue?: (val: any) => any;
      fullWidth?: boolean;
      fallbackValue?: any;
    } = {}
  ): ExtractedFieldItem => {
    const activeScopes = opts.customScopes || scopes;
    const res = lookupInScopes(activeScopes, candidateKeys, consumed, opts.prefixGroup);
    let val = res.found && !isValueEmpty(res.value) ? res.value : (opts.fallbackValue !== undefined ? opts.fallbackValue : res.value);
    if (opts.formatValue && !isValueEmpty(val)) {
      val = opts.formatValue(val);
    }
    const isOpt = resolveOptionalFlag(candidateKeys, Boolean(opts.defaultOptional), hints, activeScopes[0]);
    const empty = isValueEmpty(val);

    return {
      key: id,
      label,
      value: val,
      isOptional: isOpt,
      isEmpty: empty,
      fullWidth: opts.fullWidth || (typeof val === 'string' && val.length > 75) || (typeof val === 'object' && val !== null)
    };
  };

  if (order.category === 'registration' && order.registrationData) {
    const reg = order.registrationData;
    const regScopes = [reg, reg.extraFields || {}, ...block2FirstPartyScopes, ...block1DocStampScopes, ...scopes];

    sections.push({
      id: 'reg_overview',
      title: '1. Registration & Compliance Service Overview',
      subtitle: 'Selected service, jurisdiction & applicant identity',
      fields: [
        makeField('serviceTitle', 'Service / Form Selected', ['serviceTitle', 'formName', 'serviceType'], {
          fallbackValue: reg.serviceTitle || order.formName,
          customScopes: regScopes
        }),
        makeField('state', 'State / Union Territory', ['state', 'stateUt', 'jurisdictionState'], {
          fallbackValue: ctx.state,
          customScopes: regScopes
        }),
        makeField('applicantName', 'Applicant Full Legal Name', ['applicantName', 'clientName', 'fullName', 'name'], {
          fallbackValue: reg.applicantName || ctx.clientName,
          customScopes: regScopes
        }),
        makeField('contactNumber', 'Mobile / Contact Number', ['contactNumber', 'clientPhone', 'phone', 'mobile', 'registeredPhone'], {
          fallbackValue: reg.contactNumber || ctx.clientPhone,
          customScopes: regScopes
        }),
        makeField('email', 'Email Address', ['email', 'clientEmail', 'emailAddress'], {
          defaultOptional: true,
          fallbackValue: reg.email || ctx.clientEmail,
          customScopes: regScopes
        }),
        makeField('panNumber', 'PAN Number', ['panNumber', 'pan', 'incomeTaxPan', 'panCard'], {
          defaultOptional: false,
          fallbackValue: reg.panNumber || ctx.party1.pan,
          customScopes: regScopes
        }),
        makeField('aadhaarNumber', 'Aadhaar Number', ['aadhaarNumber', 'aadhaar', 'aadharNumber'], {
          defaultOptional: true,
          fallbackValue: reg.aadhaarNumber || ctx.party1.aadhaar,
          customScopes: regScopes
        }),
        makeField('constitutionType', 'Business Constitution / Entity Type', ['constitutionType', 'entityType'], {
          defaultOptional: true,
          fallbackValue: reg.constitutionType || ctx.party1.entityType,
          customScopes: regScopes
        }),
        makeField('businessName', 'Business / Trade Name', ['businessName', 'companyName', 'firmName'], {
          defaultOptional: true,
          fallbackValue: reg.businessName,
          customScopes: regScopes
        }),
        makeField('businessAddress', 'Business / Registered Address', ['businessAddress', 'address', 'fullAddress'], {
          defaultOptional: true,
          fullWidth: true,
          fallbackValue: reg.businessAddress || ctx.party1.address,
          customScopes: regScopes
        }),
        makeField('annualTurnover', 'Annual Turnover / Income', ['annualTurnover', 'turnover'], {
          defaultOptional: true,
          fallbackValue: reg.annualTurnover,
          customScopes: regScopes
        }),
        makeField('taxYearOrAssessmentYear', 'Tax / Assessment Year', ['taxYearOrAssessmentYear', 'assessmentYear', 'financialYear'], {
          defaultOptional: true,
          fallbackValue: reg.taxYearOrAssessmentYear,
          customScopes: regScopes
        }),
        makeField('filingAckNumber', 'Filing Acknowledgement / ARN Number', ['filingAckNumber', 'ackNumber'], {
          defaultOptional: true,
          fallbackValue: reg.filingAckNumber,
          customScopes: regScopes
        }),
        makeField('officerNotes', 'Officer / Submission Notes', ['officerNotes', 'notes', 'remarks'], {
          defaultOptional: true,
          fullWidth: true,
          fallbackValue: reg.officerNotes,
          customScopes: regScopes
        })
      ]
    });

    if (reg.bankDetails) {
      sections.push({
        id: 'reg_bank',
        title: '2. Bank Account Details',
        fields: [
          makeField('bankName', 'Bank Name', ['bankName'], { customScopes: [reg.bankDetails], defaultOptional: true }),
          makeField('accountNumber', 'Account Number', ['accountNumber'], { customScopes: [reg.bankDetails], defaultOptional: true }),
          makeField('ifscCode', 'IFSC Code', ['ifscCode'], { customScopes: [reg.bankDetails], defaultOptional: true }),
          makeField('branch', 'Branch Name', ['branch'], { customScopes: [reg.bankDetails], defaultOptional: true })
        ]
      });
    }

    if (reg.vehicleDetails) {
      sections.push({
        id: 'reg_vehicle',
        title: '3. Vehicle / Insurance Details',
        fields: [
          makeField('registrationNumber', 'Vehicle Registration Number', ['registrationNumber'], { customScopes: [reg.vehicleDetails] }),
          makeField('vehicleMakeModel', 'Make & Model', ['vehicleMakeModel'], { customScopes: [reg.vehicleDetails] }),
          makeField('manufacturingYear', 'Manufacturing Year', ['manufacturingYear'], { customScopes: [reg.vehicleDetails], defaultOptional: true }),
          makeField('chassisNumber', 'Chassis Number', ['chassisNumber'], { customScopes: [reg.vehicleDetails], defaultOptional: true }),
          makeField('policyType', 'Policy Type', ['policyType'], { customScopes: [reg.vehicleDetails], defaultOptional: true })
        ]
      });
    }
  } else {
    // LEGAL DOCUMENT FORMS
    const parsedLegal = safeObj(order.legalData);
    const parsedRaw = safeObj(order.rawPayload);
    const p1Obj = safeObj(parsedLegal.party1 || parsedRaw.party1);
    const p2Obj = safeObj(parsedLegal.party2 || parsedRaw.party2);
    const propObj = safeObj(parsedLegal.propertyDetails || parsedRaw.propertyDetails);

    const docSetupScopes = [...block1DocStampScopes, ...block5WitnessMetaScopes, ...scopes];
    const p1Scopes = [p1Obj, ...block2FirstPartyScopes, ...scopes];
    const p2Scopes = [p2Obj, ...block3SecondPartyScopes];
    const propScopes = [propObj, ...block4TermsInputsScopes, ...scopes];

    // Section 1: Document & Stamp Setup
    const docFields: ExtractedFieldItem[] = [
      makeField(
        'documentCategory',
        'Document Category',
        ['documentCategory', 'rentCategory', 'leaseCategory', 'agreementCategory', 'tenancyCategory', 'premisesCategory', 'categoryType', 'subCategory', 'premisesType'],
        {
          customScopes: docSetupScopes,
          defaultOptional: !isRentAgreement,
          fallbackValue: isRentAgreement
            ? (propObj.premisesType || ((order.formName || '').toLowerCase().includes('commercial') ? 'Commercial Lease Agreement' : 'Residential Rent Agreement'))
            : (ctx.documentCategory || order.formName || 'Legal Document')
        }
      ),
      makeField(
        'stateUt',
        'State / Union Territory',
        ['state', 'stateUt', 'stateOrUt', 'unionTerritory', 'jurisdictionState'],
        {
          customScopes: docSetupScopes,
          fallbackValue: ctx.state
        }
      ),
      ...(isRentAgreement
        ? [
            makeField(
              'purposeOfTenancy',
              'Purpose of Tenancy (Specific)',
              ['purposeOfTenancy', 'specificPurpose', 'tenancyPurpose', 'purpose', 'usagePurpose', 'rentPurpose', 'leasePurpose'],
              { customScopes: [...block4TermsInputsScopes, ...docSetupScopes], defaultOptional: false }
            )
          ]
        : []),
      makeField(
        'stampPaperMode',
        'Stamp Paper Override / Procurement Mode',
        ['stampPaperOverride', 'stampPaperMode', 'stampProcurementMode', 'procurementMode', 'stampMode', 'eStampMode', 'stampPaperOption', 'stampOverride'],
        { customScopes: docSetupScopes, defaultOptional: !isRentAgreement, fallbackValue: ctx.stampPaperMode }
      ),
      makeField(
        'stampPaperValue',
        'Stamp Paper Value',
        ['stampDutyValue', 'stampDutyAmount', 'stampPaperValue', 'stampValue'],
        {
          customScopes: docSetupScopes,
          fallbackValue: ctx.stampDutyValue,
          formatValue: (v) => (String(v).includes('₹') ? v : `₹ ${v}`)
        }
      ),
      makeField(
        'stampDutyPaidBy',
        'Stamp Duty Paid By',
        ['stampDutyPaidBy', 'stampPaidBy', 'costPaidBy', 'stampCostPaidBy', 'dutyPaidBy', 'borneBy'],
        {
          customScopes: docSetupScopes,
          defaultOptional: !isRentAgreement,
          fallbackValue: ctx.stampDutyPaidBy
        }
      ),
      makeField(
        'executionDate',
        ctx.verificationDate ? 'Verification / Execution Date' : 'Execution Date',
        ['verificationDate', 'verifiedDate', 'dateOfVerification', 'swornDate', 'executionDate', 'agreementDate', 'dateOfExecution'],
        { customScopes: docSetupScopes, defaultOptional: true, fallbackValue: ctx.verificationDate || ctx.executionDate }
      ),
      makeField(
        'executionPlace',
        ctx.verificationPlace ? 'Verification / Execution Place' : 'Execution Place / City',
        ['verificationPlace', 'placeOfVerification', 'verifiedAt', 'swornPlace', 'executionPlace', 'placeOfExecution', 'city'],
        { customScopes: docSetupScopes, defaultOptional: true, fallbackValue: ctx.verificationPlace || ctx.executionPlace }
      )
    ];

    sections.push({
      id: 'doc_config',
      title: '1. Document & Stamp Setup',
      subtitle: 'Selected category, jurisdiction, verification & stamp procurement details',
      fields: docFields
    });

    const p1RelType = p1Obj.relationshipType || (order.rawPayload as any)?.party1RelationshipType || '';
    const p2RelType = p2Obj.relationshipType || (order.rawPayload as any)?.party2RelationshipType || '';

    // Section 2: First Party Details (mapped from party1 + block2_first_party_details)
    const p1Fields: ExtractedFieldItem[] = [
      makeField(
        isRentAgreement ? 'landlordEntityType' : 'party1EntityType',
        isRentAgreement ? 'Lessor / Landlord Entity Type' : 'Entity Type',
        ['entityType', 'landlordEntityType', 'lessorEntityType', 'firstPartyEntityType', 'party1EntityType', 'deponentEntityType', 'applicantEntityType', 'partyType'],
        { customScopes: p1Scopes, prefixGroup: 'party1', defaultOptional: !isRentAgreement, fallbackValue: ctx.party1.entityType }
      ),
      makeField(
        'party1FullName',
        'Full Legal Name',
        ['fullName', 'name', 'deponentName', 'applicantName', 'landlordName', 'lessorName', 'firstPartyName', 'firstParty', 'clientName', 'customerName'],
        {
          customScopes: p1Scopes,
          prefixGroup: 'party1',
          fallbackValue: ctx.party1.fullName
        }
      ),
      makeField(
        'party1RelativeName',
        "Father's / Husband's Name",
        ['fatherHusbandName', 'fatherOrHusbandName', 'fatherHusbandSpouseName', 'relativeName', 'fatherName', 'husbandName', 'spouseName', 'landlordFatherName', 'lessorFatherName', 'party1FatherName', 'deponentFatherName'],
        {
          customScopes: p1Scopes,
          prefixGroup: 'party1',
          defaultOptional: false,
          fallbackValue: ctx.party1.relativeName,
          formatValue: (v) => (p1RelType && !String(v).startsWith(p1RelType) ? `${p1RelType} ${v}` : v)
        }
      ),
      makeField(
        'party1Age',
        'Age / DOB',
        ['ageOrDob', 'ageDob', 'ageAndDob', 'age', 'dob', 'dateOfBirth', 'birthDate', 'landlordAge', 'lessorAge', 'party1Age', 'deponentAge'],
        { customScopes: p1Scopes, prefixGroup: 'party1', defaultOptional: false, fallbackValue: ctx.party1.ageOrDob }
      ),
      makeField(
        'party1Address',
        'Full Address',
        ['address', 'fullAddress', 'residentialAddress', 'permanentAddress', 'currentAddress', 'registeredAddress', 'landlordAddress', 'lessorAddress', 'party1Address'],
        {
          customScopes: p1Scopes,
          prefixGroup: 'party1',
          fullWidth: true,
          fallbackValue: ctx.party1.address,
          formatValue: (v) => (ctx.party1.pincode && !String(v).includes(String(ctx.party1.pincode)) ? `${v} — PIN: ${ctx.party1.pincode}` : v)
        }
      ),
      makeField(
        'party1Phone',
        'Phone / Mobile Number',
        ['phone', 'mobile', 'mobileNumber', 'contactNumber', 'registeredPhone', 'whatsapp', 'landlordPhone', 'landlordMobile', 'clientPhone', 'customerPhone', 'party1Phone'],
        { customScopes: p1Scopes, prefixGroup: 'party1', fallbackValue: ctx.party1.phone }
      ),
      makeField(
        'party1Email',
        'Email Address',
        ['email', 'emailAddress', 'landlordEmail', 'lessorEmail', 'clientEmail', 'customerEmail', 'party1Email'],
        { customScopes: p1Scopes, prefixGroup: 'party1', defaultOptional: true, fallbackValue: ctx.party1.email }
      ),
      makeField(
        'party1Pan',
        'PAN Card Number',
        ['pan', 'panNumber', 'panCard', 'incomeTaxPan', 'landlordPan', 'lessorPan', 'party1Pan'],
        { customScopes: p1Scopes, prefixGroup: 'party1', defaultOptional: true, fallbackValue: ctx.party1.pan }
      ),
      makeField(
        'party1Aadhaar',
        'Aadhaar Card Number',
        ['aadhaar', 'aadhaarNumber', 'aadhaarCard', 'aadhar', 'aadharNumber', 'aadhaarLast4', 'landlordAadhaar', 'lessorAadhaar'],
        {
          customScopes: p1Scopes,
          prefixGroup: 'party1',
          defaultOptional: !isRentAgreement,
          fallbackValue: ctx.party1.aadhaar
        }
      )
    ];

    if (isRentAgreement || ctx.party1.signedByPoa || ctx.party1.poaHolderName || ctx.party1.propertyOwnershipProofType) {
      p1Fields.push(
        makeField(
          'party1Poa',
          'Signed by a Power of Attorney (POA) Holder',
          ['signedByPoa', 'signedByPoaHolder', 'isPoaHolder', 'poaSigned', 'landlordPoa'],
          {
            customScopes: p1Scopes,
            prefixGroup: 'party1',
            defaultOptional: true,
            formatValue: (v) => (typeof v === 'boolean' ? (v ? 'Yes — Signed by POA Holder' : 'No (Self-Signed)') : v)
          }
        ),
        makeField(
          'party1PoaHolderName',
          'POA Holder Name / Details',
          ['poaHolderName', 'poaDetails', 'poaHolder'],
          { customScopes: p1Scopes, prefixGroup: 'party1', defaultOptional: true }
        ),
        makeField(
          'propertyOwnershipProofType',
          'Proof of Property Ownership Type',
          ['propertyOwnershipProofType', 'proofOfPropertyOwnerType', 'proofOfPropertyOwnership', 'ownershipProofType', 'propertyProofType', 'landlordProofType', 'ownershipDocumentType'],
          { customScopes: p1Scopes, prefixGroup: 'party1', defaultOptional: true }
        )
      );
    }

    const extraP1Fields = collectRemainingFields(p1Obj, consumed, hints, 'party1');
    p1Fields.push(...extraP1Fields);

    sections.push({
      id: 'party1',
      title: isRentAgreement ? '2. First Party — Lessor / Landlord Details' : '2. First Party Details',
      subtitle: 'Entity type, identity, father/husband name, age/DOB, PAN, phone, email & full address',
      fields: p1Fields
    });

    // Section 3: Second Party Details (ONLY when actually present or rent agreement)
    if (ctx.hasRealParty2 || isRentAgreement) {
      const p2Fields: ExtractedFieldItem[] = [
        ...(isRentAgreement
          ? [
              makeField(
                'lesseeEntityType',
                'Lessee / Tenant Entity Type',
                ['entityType', 'lesseeEntityType', 'tenantEntityType', 'secondPartyEntityType', 'party2EntityType'],
                { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true }
              )
            ]
          : []),
        makeField(
          'party2FullName',
          'Full Legal Name',
          ['fullName', 'name', 'tenantName', 'lesseeName', 'secondPartyName', 'secondParty'],
          { customScopes: p2Scopes, prefixGroup: 'party2', fallbackValue: ctx.party2?.fullName }
        ),
        makeField(
          'party2RelativeName',
          "Father's / Husband's Name",
          ['fatherHusbandName', 'fatherOrHusbandName', 'relativeName', 'fatherName', 'husbandName', 'tenantFatherName', 'lesseeFatherName', 'party2FatherName'],
          {
            customScopes: p2Scopes,
            prefixGroup: 'party2',
            defaultOptional: true,
            fallbackValue: ctx.party2?.relativeName,
            formatValue: (v) => (p2RelType && !String(v).startsWith(p2RelType) ? `${p2RelType} ${v}` : v)
          }
        ),
        makeField(
          'party2Age',
          'Age / DOB',
          ['ageOrDob', 'ageDob', 'age', 'dob', 'dateOfBirth', 'tenantAge', 'lesseeAge', 'party2Age'],
          { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true, fallbackValue: ctx.party2?.ageOrDob }
        ),
        makeField(
          'party2Address',
          'Permanent / Current Address',
          ['address', 'fullAddress', 'permanentAddress', 'currentAddress', 'tenantAddress', 'lesseeAddress', 'party2Address'],
          {
            customScopes: p2Scopes,
            prefixGroup: 'party2',
            fullWidth: true,
            fallbackValue: ctx.party2?.address,
            formatValue: (v) => (p2Obj.pincode && !String(v).includes(String(p2Obj.pincode)) ? `${v} — PIN: ${p2Obj.pincode}` : v)
          }
        ),
        makeField(
          'party2Phone',
          'Mobile Number',
          ['phone', 'mobile', 'mobileNumber', 'contactNumber', 'tenantPhone', 'tenantMobile', 'lesseePhone'],
          { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true, fallbackValue: ctx.party2?.phone }
        ),
        makeField(
          'party2Email',
          'Email Address',
          ['email', 'emailAddress', 'tenantEmail', 'lesseeEmail'],
          { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true, fallbackValue: ctx.party2?.email }
        ),
        makeField(
          'party2Aadhaar',
          'Aadhaar Card Number',
          ['aadhaar', 'aadhaarNumber', 'aadhaarCard', 'aadhar', 'aadharNumber', 'aadhaarLast4', 'tenantAadhaar', 'lesseeAadhaar'],
          { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true, fallbackValue: ctx.party2?.aadhaar }
        ),
        makeField(
          'party2Pan',
          'PAN Card Number',
          ['pan', 'panNumber', 'panCard', 'tenantPan', 'lesseePan'],
          { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true, fallbackValue: ctx.party2?.pan }
        ),
        ...(isRentAgreement
          ? [
              makeField(
                'occupantDetails',
                'Occupant / Family Member Details',
                ['occupantDetails', 'familyMemberDetails', 'occupants', 'familyMembers', 'coTenants', 'occupantFamilyDetails', 'additionalOccupants'],
                { customScopes: p2Scopes, prefixGroup: 'party2', defaultOptional: true, fullWidth: true }
              )
            ]
          : [])
      ];

      const extraP2Fields = collectRemainingFields(p2Obj, consumed, hints, 'party2');
      p2Fields.push(...extraP2Fields);

      sections.push({
        id: 'party2',
        title: isRentAgreement ? '3. Second Party — Lessee / Tenant Details' : '3. Second Party Details',
        subtitle: 'Tenant / counterparty identity, contact & particulars',
        fields: p2Fields
      });
    }

    // Section 4: Property & Lease Terms (ONLY for Rent Agreements or when propertyDetails actually has values)
    const hasPopulatedProp = Object.values(propObj).some((v) => !isValueEmpty(v));
    if (isRentAgreement || hasPopulatedProp) {
      const propFields: ExtractedFieldItem[] = [
        makeField(
          'rentedPropertyAddress',
          'Rented Premises / Property Full Address',
          ['fullAddress', 'propertyAddress', 'rentedPropertyAddress', 'premisesAddress'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', fullWidth: true, fallbackValue: propObj.fullAddress }
        ),
        makeField(
          'premisesType',
          'Premises / Property Type',
          ['premisesType', 'propertyType', 'accommodationType', 'configuration'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: true, fallbackValue: propObj.premisesType }
        ),
        makeField(
          'leaseTenure',
          'Lease Tenure / Duration',
          ['leaseTenure', 'leaseDuration', 'leaseTenureDuration', 'agreementDurationMonths', 'tenureDuration', 'durationMonths', 'tenure'],
          {
            customScopes: propScopes,
            prefixGroup: 'propertyDetails',
            defaultOptional: false,
            fallbackValue: propObj.agreementDurationMonths ? `${propObj.agreementDurationMonths} Months` : undefined
          }
        ),
        makeField(
          'leaseCommencementDate',
          'Lease Commencement Date',
          ['leaseCommencementDate', 'commencementDate', 'leaseStartDate', 'startDate', 'tenancyStartDate', 'effectiveDate'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: false }
        ),
        makeField(
          'leaseEndDate',
          'Lease End / Expiry Date',
          ['leaseEndDate', 'leaseExpiryDate', 'expiryDate', 'endDate'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: true }
        ),
        makeField(
          'monthlyRent',
          'Monthly Rent Amount',
          ['monthlyRentOrConsideration', 'monthlyRent', 'rentAmount', 'rent'],
          {
            customScopes: propScopes,
            prefixGroup: 'propertyDetails',
            fallbackValue: propObj.monthlyRentOrConsideration,
            formatValue: (v) => (String(v).includes('₹') ? v : `₹ ${v}`)
          }
        ),
        makeField(
          'securityDeposit',
          'Refundable Security Deposit',
          ['securityDeposit', 'depositAmount', 'deposit'],
          {
            customScopes: propScopes,
            prefixGroup: 'propertyDetails',
            fallbackValue: propObj.securityDeposit,
            formatValue: (v) => (String(v).includes('₹') ? v : `₹ ${v}`)
          }
        ),
        makeField(
          'maintenanceCharges',
          'Monthly Maintenance Charges',
          ['maintenanceCharges', 'monthlyMaintenance', 'societyMaintenance'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: true }
        ),
        makeField(
          'lockInPeriodMonths',
          'Lock-In Period',
          ['lockInPeriodMonths', 'lockInPeriod', 'lockin'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: true, fallbackValue: propObj.lockInPeriodMonths }
        ),
        makeField(
          'noticePeriodDays',
          'Notice Period',
          ['noticePeriodDays', 'noticePeriod', 'noticePeriodMonths'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: true, fallbackValue: propObj.noticePeriodDays }
        ),
        makeField(
          'utilityChargesBorneBy',
          'Utility Charges Borne By (Electricity / Water)',
          ['utilityChargesBorneBy', 'electricityWaterCharges', 'utilitiesPaidBy'],
          { customScopes: propScopes, prefixGroup: 'propertyDetails', defaultOptional: true, fallbackValue: propObj.utilityChargesBorneBy }
        )
      ];

      const extraPropFields = collectRemainingFields(propObj, consumed, hints, 'propertyDetails');
      propFields.push(...extraPropFields);

      sections.push({
        id: 'property_terms',
        title: '4. Rented Property & Lease Tenure Details',
        subtitle: 'Lease duration, commencement date, rent, deposit & terms',
        fields: propFields
      });
    }

    // Affidavit Details ONLY if non-empty affidavit fields exist
    if (order.legalData?.affidavitDetails && Object.values(order.legalData.affidavitDetails).some((v) => !isValueEmpty(v))) {
      const aff = order.legalData.affidavitDetails;
      sections.push({
        id: 'affidavit_details',
        title: 'Affidavit & Sworn Declaration Details',
        fields: [
          makeField('deponentName', 'Deponent Name', ['deponentName'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true }),
          makeField('reasonForAffidavit', 'Reason for Affidavit', ['reasonForAffidavit', 'reason'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true, fullWidth: true }),
          makeField('oldName', 'Old / Previous Name', ['oldName', 'formerName', 'previousName'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true }),
          makeField('newName', 'New / Adopted Name', ['newName', 'adoptedName', 'correctedName'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true }),
          makeField('gapDuration', 'Gap Duration', ['gapDuration'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true }),
          makeField('educationalInstitution', 'Educational Institution', ['educationalInstitution'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true }),
          makeField('declarationStatements', 'Declaration Statements', ['declarationStatements'], { customScopes: [aff, ...block4TermsInputsScopes], defaultOptional: true, fullWidth: true })
        ]
      });
    }

    // Witness Details section ONLY if genuine witnesses arrived in payload
    if (ctx.hasWitnesses) {
      sections.push({
        id: 'witness_details',
        title: 'Witness Details',
        subtitle: 'Submitted witness attestation particulars',
        fields: ctx.witnesses.map((w, idx) => ({
          key: `witness_${idx + 1}`,
          label: `Witness ${idx + 1}`,
          value: [w.name, w.address ? `Address: ${w.address}` : '', w.phone ? `Phone: ${w.phone}` : ''].filter(Boolean).join(' • '),
          isOptional: false,
          isEmpty: false,
          fullWidth: true
        }))
      });
    }
  }

  // Filter every built section strictly to remove empty/blank and inapplicable branch/business fields
  for (let i = sections.length - 1; i >= 0; i--) {
    sections[i].fields = sections[i].fields.filter((f) => {
      if (f.isEmpty || isValueEmpty(f.value)) return false;
      if (f.key === 'stampPaperValue' && Number(String(f.value).replace(/[^0-9.]/g, '')) === 0 && !order.stampDutyValue) {
        return false;
      }
      if (f.key === 'party1FullName' && String(f.value).trim() === 'Client' && !ctx.clientPhone && !ctx.clientEmail) {
        return false;
      }
      return isFieldApplicable(f.key, f.value);
    });
    if (sections[i].fields.length === 0) {
      sections.splice(i, 1);
    }
  }

  // Extract Checkboxes (strictly excluding Proof, Available Options & noisy system flags)
  const checkboxes = extractAllCheckboxes(order, scopes);

  // Collect deduplicated human-readable Document-Specific / Additional fields in natural payload sequence
  const remainingFieldsMap = new Map<string, ExtractedFieldItem>();
  const seenLabelValuePairs = new Set<string>();
  const renderedKeys = new Set<string>();
  const renderedValueNormsByCategory = new Set<string>();

  for (const sec of sections) {
    for (const fld of sec.fields) {
      renderedKeys.add(normalizeKey(fld.key));
      renderedKeys.add(normalizeKey(fld.label));
      const valNorm = String(typeof fld.value === 'object' ? JSON.stringify(fld.value) : fld.value)
        .toLowerCase()
        .replace(/₹|rs\.?|\/-/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (valNorm) {
        seenLabelValuePairs.add(`${normalizeKey(fld.label)}:${valNorm}`);
        renderedValueNormsByCategory.add(valNorm);
      }
    }
  }

  // Canonical alias groups so identical values aren't repeated under slightly different keys
  const canonicalAliases = new Map<string, string>([
    ['clientname', 'party1fullname'],
    ['customername', 'party1fullname'],
    ['applicantname', 'party1fullname'],
    ['firstname', 'party1fullname'],
    ['firstpartyname', 'party1fullname'],
    ['deponentname', 'party1fullname'],
    ['fullname', 'party1fullname'],
    ['clientphone', 'party1phone'],
    ['customerphone', 'party1phone'],
    ['registeredphone', 'party1phone'],
    ['contactnumber', 'party1phone'],
    ['mobilenumber', 'party1phone'],
    ['mobile', 'party1phone'],
    ['phone', 'party1phone'],
    ['clientemail', 'party1email'],
    ['customeremail', 'party1email'],
    ['emailaddress', 'party1email'],
    ['email', 'party1email'],
    ['fathername', 'party1relativename'],
    ['husbandname', 'party1relativename'],
    ['fatherhusbandname', 'party1relativename'],
    ['fatherorhusbandname', 'party1relativename'],
    ['age', 'party1age'],
    ['dob', 'party1age'],
    ['dateofbirth', 'party1age'],
    ['ageordob', 'party1age'],
    ['fulladdress', 'party1address'],
    ['residentialaddress', 'party1address'],
    ['permanentaddress', 'party1address'],
    ['address', 'party1address'],
    ['state', 'stateut'],
    ['statename', 'stateut'],
    ['jurisdictionstate', 'stateut'],
    ['stateut', 'stateut'],
    ['servicecategory', 'documentcategory'],
    ['stampdutyvalue', 'stamppapervalue'],
    ['stampdutyamount', 'stamppapervalue'],
    ['stamppapervalue', 'stamppapervalue'],
    ['stamppaperoverride', 'stamppapermode'],
    ['stampprocurementmode', 'stamppapermode'],
    ['stamppapermode', 'stamppapermode'],
    ['stampdutypaidby', 'stampdutypaidby'],
    ['verificationdate', 'executiondate'],
    ['executiondate', 'executiondate'],
    ['verificationplace', 'executionplace'],
    ['executionplace', 'executionplace'],
    ['incometaxpan', 'party1pan'],
    ['pannumber', 'party1pan'],
    ['pan', 'party1pan'],
    ['aadhaarnumber', 'party1aadhaar'],
    ['aadhaar', 'party1aadhaar']
  ]);

  // Pre-seed rendered keys & aliases symmetrically
  for (const sec of sections) {
    for (const fld of sec.fields) {
      const fnk = normalizeKey(fld.key);
      const flk = normalizeKey(fld.label);
      renderedKeys.add(fnk);
      renderedKeys.add(flk);
      const aliased = canonicalAliases.get(fnk);
      if (aliased) renderedKeys.add(aliased);
    }
  }

  const pushUniqueRemaining = (item: ExtractedFieldItem, fromDocSpecificBlock = false) => {
    const nk = normalizeKey(item.key);
    const nl = normalizeKey(item.label);
    const canonicalKey = canonicalAliases.get(nk) || nk;
    if (
      SKIP_SYSTEM_KEYS.has(nk) ||
      PROOF_LEAF_KEYS.has(nk) ||
      isBannedNoiseKey(item.key) ||
      isBannedNoiseKey(item.label) ||
      isProofOrMetaContainerName(item.key) ||
      isProofOrMetaContainerName(item.label)
    ) {
      return;
    }
    if (!fromDocSpecificBlock && hideBusinessFields && (BUSINESS_ONLY_KEYS.has(nk) || BUSINESS_ONLY_KEYS.has(nl))) return;
    if (!isRentAgreement && (RENT_ONLY_KEYS.has(nk) || RENT_ONLY_KEYS.has(nl)) && !hasPopulatedPropFallback(order)) return;
    if (renderedKeys.has(nk) || renderedKeys.has(nl) || renderedKeys.has(canonicalKey)) return;
    if (item.isEmpty || isValueEmpty(item.value)) return;
    if (typeof item.value === 'string' && (isPlatformIndemnityText(item.value) || isBannedNoiseText(item.value))) return;

    const cleanLbl = cleanDisplayLabel(item.label) || humanizeFieldName(item.key);
    const cleanVal = typeof item.value === 'string' ? cleanLegalProseText(item.value) || item.value : item.value;
    if (isValueEmpty(cleanVal)) return;

    const valNorm = String(typeof cleanVal === 'object' ? JSON.stringify(cleanVal) : cleanVal)
      .toLowerCase()
      .replace(/₹|rs\.?|\/-/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!valNorm) return;
    if (seenLabelValuePairs.has(`${nl}:${valNorm}`) || remainingFieldsMap.has(nk) || remainingFieldsMap.has(canonicalKey)) return;
    // If exact same multi-character value was already rendered on an alias key
    if (canonicalKey !== nk && renderedValueNormsByCategory.has(valNorm)) return;

    seenLabelValuePairs.add(`${nl}:${valNorm}`);
    remainingFieldsMap.set(canonicalKey, {
      ...item,
      label: cleanLbl,
      value: cleanVal,
      fullWidth: item.fullWidth || (typeof cleanVal === 'string' && cleanVal.length > 65)
    });
  };

  // Preserve natural Website 1 payload sequence across labeled entries (Block 4 / document inputs first)
  for (const entry of ctx.block4Entries) {
    pushUniqueRemaining({
      key: entry.key,
      label: entry.label,
      value: entry.value,
      isOptional: false,
      isEmpty: false,
      fullWidth: typeof entry.value === 'object' || (typeof entry.value === 'string' && entry.value.length > 65)
    }, true);
  }

  for (const entry of ctx.allCleanFields) {
    pushUniqueRemaining({
      key: entry.key,
      label: entry.label,
      value: entry.value,
      isOptional: false,
      isEmpty: false,
      fullWidth: typeof entry.value === 'object' || (typeof entry.value === 'string' && entry.value.length > 65)
    });
  }

  for (const scope of scopes) {
    const remaining = collectRemainingFields(scope, consumed, hints);
    for (const item of remaining) {
      pushUniqueRemaining(item);
    }
  }

  if (remainingFieldsMap.size > 0) {
    sections.push({
      id: 'additional_submitted_fields',
      title: 'Document-Specific Particulars & Submitted Inputs',
      subtitle: 'Submitted application inputs in form sequence',
      fields: Array.from(remainingFieldsMap.values())
    });
  }

  const allFields = sections.flatMap((s) => s.fields);
  const filledFieldsCount = allFields.filter((f) => !f.isEmpty).length;
  const optionalEmptyCount = 0;
  const tickedCount = checkboxes.filter((c) => c.checked).length;
  const untickedCount = checkboxes.filter((c) => !c.checked).length;

  return {
    isRentAgreement,
    sections,
    checkboxes,
    totalFieldsCount: allFields.length,
    filledFieldsCount,
    optionalEmptyCount,
    tickedCount,
    untickedCount
  };
}

function hasPopulatedPropFallback(order: Order): boolean {
  const p = safeObj(order.legalData?.propertyDetails || (order.rawPayload as any)?.propertyDetails);
  return Object.values(p).some((v) => !isValueEmpty(v));
}
