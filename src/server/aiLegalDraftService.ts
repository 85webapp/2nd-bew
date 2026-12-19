/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-Side Gemini Legal Format & Drafting Intelligence Service
 * Uses @google/genai (gemini-4-hydrogen, fallback gemini-3.5-flash-lite) strictly with process.env.GEMINI_API_KEY
 * - Extracts 100% of View Q&A pages (including admin qaDocument edits) + raw submitted payload
 * - Routes strictly by LegalDocumentCategory: 'agreement' | 'affidavit' | 'noc' | 'declaration'
 * - Strips UI metadata, broken covenant flags, raw order IDs, platform indemnity, and missing-field text
 * - Generates instrument-specific, spotless, court-ready Indian legal prose with ZERO placeholders
 */

import { GoogleGenAI, Type } from '@google/genai';
import {
  assembleSplitAddresses,
  classifyLegalDocumentCategory,
  cleanLegalProseText,
  collectCompleteViewQaEntries,
  dedupeLocationRepeats,
  deduplicateAndCleanClauses,
  entrySignature,
  extractCityFromAddress,
  findAuthoritativeViewField,
  formatDateDDMMYYYY,
  formatPersonProperName,
  formatPlaceAndState,
  getTodayDDMMYYYY,
  isBannedNoiseKey,
  isBannedNoiseText,
  isGenericBoilerplateClauses,
  isGenericRolePlaceholderName,
  isMissingPlaceholderValue,
  isPlatformIndemnityText,
  isViewEntryCoveredInText,
  LegalDocumentCategory,
  mergeAddressSegments,
  normalizeDatesInProse,
  polishAddressLine,
  polishParticularValue,
  polishUserSubmittedProse,
  refineClausesWithDocumentSpecifics,
  resolveWitnessSelection,
  shouldDiscardPrebuiltPreamble,
  syncVerificationClauseCount,
  synthesizeNaturalClauseFromEntry,
  VIEW_CORE_PERSON_PROP_NORMS,
  ViewQaEntry
} from '../utils/legalDocumentHelpers';
import { extractOrderQaDocument } from '../utils/qaPayloadUtils';

const DEFAULT_GEMINI_TIMEOUT_MS = 30000;
export const CURRENT_AI_DRAFT_VERSION = 11;

export type AiDraftErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_INPUT'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'TIMEOUT'
  | 'PARSE_ERROR';

let cachedAiClient: GoogleGenAI | null = null;
let cachedKey = '';

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedAiClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function normKey(k: string): string {
  return String(k || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function isEmptyVal(val: any): boolean {
  return isMissingPlaceholderValue(val);
}

function isPlaceholderWitness(val: any): boolean {
  const s = String(val ?? '').trim();
  if (!s || isMissingPlaceholderValue(s)) return true;
  return /^(witness\s*\d*\s*:?\s*_+|address\s*:?\s*_+|no)$/i.test(s);
}

function stripJsonCodeFences(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '{}';
  const fenced = s.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return s.slice(firstBrace, lastBrace + 1);
  }
  return s;
}

function classifyGeminiError(err: any): { code: AiDraftErrorCode; message: string; retryable: boolean } {
  const msg = String(err?.message || err || 'Gemini legal drafting call failed');
  const status = Number(err?.status || err?.statusCode || 0);
  if (status === 429 || /\b429\b|rate\s*limit|resource_exhausted|quota/i.test(msg)) {
    return { code: 'RATE_LIMITED', message: msg, retryable: true };
  }
  if (/timed?\s*out|timeout|etimedout|deadline/i.test(msg)) {
    return { code: 'TIMEOUT', message: msg, retryable: true };
  }
  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /\b(?:502|503|504)\b|unavailable|overloaded|econnreset|socket|fetch\s*failed|network/i.test(msg)
  ) {
    return { code: 'UPSTREAM_ERROR', message: msg, retryable: true };
  }
  if (/json|parse|unexpected\s*token/i.test(msg)) {
    return { code: 'PARSE_ERROR', message: msg, retryable: true };
  }
  return { code: 'UPSTREAM_ERROR', message: msg, retryable: false };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SPLIT_ADDRESS_LABEL_NORMS = new Set([
  'houseno', 'houseflatno', 'flatno', 'doorno', 'plotno', 'buildingname', 'apartment',
  'street', 'streetname', 'road', 'roadname', 'lane', 'landmark', 'nearby',
  'area', 'locality', 'colony', 'sector', 'village', 'tehsil', 'taluka',
  'city', 'town', 'district', 'citydistrict', 'pincode', 'pin', 'postalcode', 'zipcode',
  'residentialaddress', 'permanentaddress', 'currentaddress', 'fulladdress', 'address'
]);

const AI_SKIP_KEYS = new Set([
  'consentproof', 'consent_proof', 'proofofdocument', 'proof_of_document',
  'proofsummary', 'proof_summary', 'proofdata', 'proof_data', 'proof', 'part2',
  'consentcheckboxes', 'consentdata', 'consentlog', 'consentmetadata', 'consentid',
  'noticeversion', 'actionevent', 'ipaddress', 'useragent', 'recordhash', 'verifiedat',
  'allaccepted',
  'availableoptions', 'available_options', 'optiondefinitions', 'optionscatalog',
  'encryptedpayload', 'signature', 'hmac', 'hmacsignature', 'hmacverified', 'signatureverified',
  'pagenumber', 'sectiontitle', 'totalamountpayablepostdelivery', 'totalprice', 'totalamount',
  'payableamount', 'orderamount', 'platformfee', 'servicefee', 'conveniencefee', 'totalpayable',
  'amountpaid', 'paymentamount', 'paymentstatus', 'paymentid', 'submitteddate', 'submittedtime',
  'submittedtimestampiso', 'submittedtimestampist', 'isabove18', 'above18',
  'filled', 'confirmed', 'ticked', 'checked', 'selected', 'optionalfields',
  'requiredfields', 'mandatoryfields', 'fieldschema', 'fieldsmetadata', 'uischema',
  'qadocument', 'originalreceivedpayload', 'uploadedfiles', 'mediaurls',
  'showstatus', 'showstatusbox',
  'submissionkind', 'submissiontype', 'submissionmode', 'submissionoverview',
  'recommendedminimumstampduty', 'recommendedminimumstatestampduty', 'recommendedstampduty',
  'minimumstampduty', 'minimumstatestampduty', 'witnessaddon', 'witnessfee', 'witnessprice',
  'witnesscharge', 'withwitnesssign', 'withwitnesses', 'addon', 'addons', 'addonfee',
  'addonprice', 'optionaladdon', 'deliveryfee', 'deliverycharge', 'handlingfee', 'subtotal',
  'grandtotal', 'finalamount', 'discountamount', 'totalpayablepostdelivery',
  'totalpayablepostdeliveryinr', 'totalpayableamount', 'totalamountpayable',
  'totalamountpayableinr', 'billingamount', 'invoicetotal'
].map(normKey));

const AI_ROOT_CONSENT_BOX_KEYS = new Set(['checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5']);

function sanitizePayloadForAi(input: any, depth = 0, insideFormBlock = false): any {
  if (depth > 6) return undefined;
  if (input === null || input === undefined) return undefined;
  if (typeof input === 'string') {
    if (input.startsWith('data:') && input.includes(';base64,')) return undefined;
    if (isPlatformIndemnityText(input) || isBannedNoiseText(input) || isMissingPlaceholderValue(input)) return undefined;
    const cleaned = cleanLegalProseText(input);
    if (!cleaned || isMissingPlaceholderValue(cleaned)) return undefined;
    const normalized = formatDateDDMMYYYY(cleaned) || cleaned;
    return normalized.length > 2500 ? `${normalized.slice(0, 2500)}... [truncated]` : normalized;
  }
  if (Array.isArray(input)) {
    const mapped = input
      .slice(0, 60)
      .map((item) => sanitizePayloadForAi(item, depth + 1, insideFormBlock))
      .filter((v) => !isEmptyVal(v));
    return mapped.length > 0 ? mapped : undefined;
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      if (v === undefined || v === null || v === '') continue;
      const nk = normKey(k);
      if (AI_SKIP_KEYS.has(nk) || (nk !== 'answer' && isBannedNoiseKey(k))) continue;
      if (nk === 'proofdocument' && v && typeof v === 'object') continue;
      if (!insideFormBlock && AI_ROOT_CONSENT_BOX_KEYS.has(nk)) continue;

      if (nk === 'termsresponses' && Array.isArray(v)) {
        const cleanedTerms = v
          .map((item: any) => {
            if (!item || typeof item !== 'object') return null;
            const topic = cleanLegalProseText(String(item.topic || item.title || item.label || ''));
            const ans = cleanLegalProseText(String(item.answer || item.value || item.response || ''));
            if (!topic || isPlatformIndemnityText(topic) || isPlatformIndemnityText(ans)) return null;
            if (ans && !isBannedNoiseText(ans) && !isMissingPlaceholderValue(ans)) {
              return { topic, detail: ans };
            }
            return { topic, accepted: true };
          })
          .filter(Boolean);
        if (cleanedTerms.length > 0) out.acceptedTerms = cleanedTerms;
        continue;
      }

      const childInsideForm =
        insideFormBlock ||
        nk === 'blocks' ||
        nk === 'pages' ||
        nk === 'formpages' ||
        nk === 'wizardpages' ||
        /^block\d+/.test(nk) ||
        nk === 'declarations' ||
        nk === 'clauses' ||
        nk === 'formdata' ||
        nk === 'fields' ||
        nk === 'answers';

      if (k === 'documentSections' && v && typeof v === 'object' && !Array.isArray(v)) {
        const mainOnly: Record<string, any> = {};
        for (const [sk, sv] of Object.entries(v)) {
          if (/proof/i.test(sk)) continue;
          const cleaned = sanitizePayloadForAi(sv, depth + 1, childInsideForm);
          if (!isEmptyVal(cleaned)) mainOnly[sk] = cleaned;
        }
        if (Object.keys(mainOnly).length > 0) out[k] = mainOnly;
        continue;
      }

      if (typeof v === 'boolean') {
        if (v === true && !['aiformatted', 'hmacverified', 'signatureverified', 'verified', 'isdecrypted'].includes(nk)) {
          out[k] = true;
        }
        continue;
      }

      const cleaned = sanitizePayloadForAi(v, depth + 1, childInsideForm);
      if (!isEmptyVal(cleaned)) {
        out[k] = cleaned;
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  return input;
}

/**
 * Builds the exact View Q&A page breakdown (`Page 1`, `Page 2`, ..., admin edits from `qaDocument`)
 * so Gemini receives 100% of all non-empty details visible to the user in the View screen.
 */
function buildCompleteViewPagesForAi(orderData: Record<string, any>): {
  pages: Array<{ page: string; entries: Array<{ question: string; answer: string }> }>;
  allEntries: ViewQaEntry[];
} {
  try {
    const syntheticOrder: any = orderData.rawPayload
      ? orderData
      : {
          id: orderData.id || orderData.orderId || 'ORDER',
          formType: orderData.formType || orderData.legalData?.documentType || 'custom_document',
          formName: orderData.formName || orderData.legalData?.documentTitle || orderData.documentTitle || 'Legal Document',
          category: orderData.category || 'legal',
          clientName: orderData.clientName || orderData.party1?.fullName || orderData.legalData?.party1?.fullName || '',
          clientPhone: orderData.clientPhone || orderData.party1?.phone || orderData.legalData?.party1?.phone || '',
          clientEmail: orderData.clientEmail || orderData.party1?.email || orderData.legalData?.party1?.email || '',
          state: orderData.state || orderData.legalData?.state || '',
          stampDutyValue: orderData.stampDutyValue ?? orderData.legalData?.stampDutyAmount ?? 0,
          stampDutyPaidBy: orderData.stampDutyPaidBy || '',
          legalData: orderData.legalData,
          registrationData: orderData.registrationData,
          rawPayload: orderData,
        };

    const qaDoc = extractOrderQaDocument(syntheticOrder, 'view');
    const allEntries = collectCompleteViewQaEntries(qaDoc.sections || []);
    const pageMap = new Map<string, Array<{ question: string; answer: string }>>();

    for (const entry of allEntries) {
      const pName = entry.pageTitle || 'Form Details';
      if (!pageMap.has(pName)) pageMap.set(pName, []);
      const ansText =
        entry.kind === 'field'
          ? formatDateDDMMYYYY(entry.answer) || normalizeDatesInProse(entry.answer)
          : entry.answer;
      pageMap.get(pName)!.push({
        question: entry.question,
        answer: ansText
      });
    }

    const pages = Array.from(pageMap.entries()).map(([page, entries]) => ({ page, entries }));
    return { pages, allEntries };
  } catch {
    return { pages: [], allEntries: [] };
  }
}

function extractAiPresenceAndContext(orderData: Record<string, any>) {
  const confirmedDeclarations: string[] = [];
  const seenDecl = new Set<string>();
  const addDecl = (text: string) => {
    const t = cleanLegalProseText(text);
    if (!t || t.length < 6) return;
    if (isPlatformIndemnityText(t) || isBannedNoiseText(t) || isMissingPlaceholderValue(t)) return;
    const nk = normKey(t);
    if (seenDecl.has(nk)) return;
    seenDecl.add(nk);
    confirmedDeclarations.push(t);
  };

  const raw = orderData.rawPayload && typeof orderData.rawPayload === 'object' ? orderData.rawPayload : orderData;
  const orig = raw.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object' ? raw.originalReceivedPayload : {};

  const blocksObj =
    orderData.Blocks ||
    orderData.blocks ||
    raw.Blocks ||
    raw.blocks ||
    orig.Blocks ||
    orig.blocks ||
    orderData.documentSections?.['Main Document']?.Blocks ||
    orderData.documentSections?.['Main Document']?.blocks ||
    {};

  const witnesses: Array<{
    name: string;
    fatherName?: string;
    address?: string;
    phone?: string;
    email?: string;
    profession?: string;
  }> = [];
  const witnessSources = [
    orderData.legalData?.witnesses,
    orderData.witnesses,
    raw.witnesses,
    blocksObj?.block5_witness_verification_and_meta?.witnesses,
    blocksObj?.block5_witness_verification_and_meta?.witnessDetails,
  ].filter(Boolean);

  for (const src of witnessSources) {
    if (Array.isArray(src)) {
      src.forEach((w, i) => {
        if (typeof w === 'string' && !isPlaceholderWitness(w) && !isGenericRolePlaceholderName(w)) {
          witnesses.push({ name: w.trim() });
        } else if (w && typeof w === 'object') {
          const wName = String(w.fullName || w.name || w.fullLegalName || w.witnessFullName || w.witnessName || '').trim();
          const wFather = String(w.fatherName || w.fatherHusbandName || w.fatherOrHusbandName || w.relativeName || '').trim();
          const wAddr = String(w.address || w.fullAddress || '').trim();
          const wPhone = String(w.phone || w.mobile || w.mobileNumber || w.contactNumber || '').trim();
          const wEmail = String(w.email || w.emailAddress || '').trim();
          const wProf = String(w.profession || w.occupation || '').trim();
          const hasRealName = !isPlaceholderWitness(wName) && !isGenericRolePlaceholderName(wName);
          if (hasRealName || !isPlaceholderWitness(wFather) || !isPlaceholderWitness(wAddr) || !isPlaceholderWitness(wPhone) || !isPlaceholderWitness(wEmail) || !isPlaceholderWitness(wProf)) {
            witnesses.push({
              name: hasRealName ? wName : `Witness ${i + 1}`,
              ...(isPlaceholderWitness(wFather) ? {} : { fatherName: wFather }),
              ...(isPlaceholderWitness(wAddr) ? {} : { address: wAddr }),
              ...(isPlaceholderWitness(wPhone) ? {} : { phone: wPhone }),
              ...(isPlaceholderWitness(wEmail) ? {} : { email: wEmail }),
              ...(isPlaceholderWitness(wProf) ? {} : { profession: wProf }),
            });
          }
        }
      });
    } else if (typeof src === 'string' && !isPlaceholderWitness(src) && !isGenericRolePlaceholderName(src)) {
      src.split(/[\n;]+/).map((s) => s.trim()).filter((s) => !isPlaceholderWitness(s) && !isGenericRolePlaceholderName(s)).forEach((name) => {
        witnesses.push({ name });
      });
    }
    if (witnesses.length > 0) break;
  }

  const b5 = blocksObj?.block5_witness_verification_and_meta || {};
  const formDataObj = raw.formData || raw.fields || raw.answers || {};
  const pickWitnessFlat = (idx: number, suffixes: string[]) => {
    for (const sfx of suffixes) {
      for (const obj of [b5, raw, orderData, formDataObj]) {
        const val = obj?.[`witness${idx}${sfx}`];
        if (val !== undefined && val !== null && !isPlaceholderWitness(val)) return String(val).trim();
      }
    }
    return '';
  };
  for (const idx of [1, 2, 3]) {
    const wn = pickWitnessFlat(idx, ['FullName', 'Name', 'LegalName']);
    const wf = pickWitnessFlat(idx, ['FatherName', 'FatherHusbandName', 'FatherOrHusbandName', 'RelativeName']);
    const wa = pickWitnessFlat(idx, ['Address', 'FullAddress', 'ResidentialAddress']);
    const wp = pickWitnessFlat(idx, ['Phone', 'Mobile', 'MobileNumber', 'Contact']);
    const we = pickWitnessFlat(idx, ['Email', 'EmailAddress']);
    const wpr = pickWitnessFlat(idx, ['Profession', 'Occupation']);
    const hasRealName = Boolean(wn && !isGenericRolePlaceholderName(wn));
    const hasAny = hasRealName || Boolean(wf || wa || wp || we || wpr);
    if (!hasAny) continue;
    const slotIdx = idx - 1;
    if (witnesses[slotIdx]) {
      const existing = witnesses[slotIdx];
      if (hasRealName && (isPlaceholderWitness(existing.name) || isGenericRolePlaceholderName(existing.name))) {
        existing.name = wn;
      }
      if (!existing.fatherName && wf) existing.fatherName = wf;
      if (!existing.address && wa) existing.address = wa;
      if (!existing.phone && wp) existing.phone = wp;
      if (!existing.email && we) existing.email = we;
      if (!existing.profession && wpr) existing.profession = wpr;
    } else if (witnesses.length === slotIdx) {
      witnesses.push({
        name: hasRealName ? wn : `Witness ${idx}`,
        ...(wf ? { fatherName: wf } : {}),
        ...(wa ? { address: wa } : {}),
        ...(wp ? { phone: wp } : {}),
        ...(we ? { email: we } : {}),
        ...(wpr ? { profession: wpr } : {}),
      });
    }
  }

  const block3MatchedKey = Object.keys(blocksObj || {}).find((bk) =>
    /block3|secondparty|party2|buyer|purchaser|tenant|lessee|receiving|serviceprovider|counterparty/i.test(normKey(bk))
  );
  const p2Candidate =
    orderData.legalData?.party2 ||
    orderData.party2 ||
    raw.party2 ||
    blocksObj?.block3_second_party_details ||
    (block3MatchedKey ? blocksObj?.[block3MatchedKey] : null) ||
    null;
  const p2Name =
    p2Candidate?.fullName ||
    p2Candidate?.name ||
    p2Candidate?.buyerName ||
    p2Candidate?.purchaserName ||
    raw.secondParty ||
    raw.secondPartyName ||
    raw.buyerName ||
    raw.buyerFullName ||
    raw.purchaserName ||
    raw.tenantName ||
    raw.lesseeName ||
    raw.serviceProviderName ||
    raw.party2Name ||
    orderData.secondParty ||
    orderData.secondPartyName ||
    orderData.buyerName ||
    orderData.buyerFullName ||
    orderData.purchaserName ||
    orderData.tenantName ||
    orderData.lesseeName ||
    orderData.party2Name ||
    '';
  const hasSubmittedSecondParty = Boolean(
    (typeof p2Name === 'string' && p2Name.trim() && !isMissingPlaceholderValue(p2Name) && !isGenericRolePlaceholderName(p2Name)) ||
    (p2Candidate && typeof p2Candidate === 'object' && Object.entries(p2Candidate).some(([pk, v]) => !isEmptyVal(v) && !(/(?:name|role)/i.test(pk) && isGenericRolePlaceholderName(v)))) ||
    !isEmptyVal(raw.buyerPhone || raw.buyerEmail || raw.buyerAddress || raw.purchaserAddress || raw.tenantAddress || raw.secondPartyAddress)
  );

  const propCandidate = orderData.legalData?.propertyDetails || orderData.propertyDetails || raw.propertyDetails || null;
  const hasSubmittedPropertyTerms = Boolean(
    (propCandidate && typeof propCandidate === 'object' && Object.values(propCandidate).some((v) => !isEmptyVal(v))) ||
    !isEmptyVal(orderData.monthlyRent || raw.monthlyRent) ||
    !isEmptyVal(orderData.securityDeposit || raw.securityDeposit) ||
    !isEmptyVal(orderData.leaseCommencementDate || raw.leaseCommencementDate)
  );

  const scanConfirmedBoxes = (node: any, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 5) return;
    if (Array.isArray(node)) {
      node.forEach((item) => {
        if (typeof item === 'string') {
          if (item.trim().length > 6) addDecl(item);
        } else if (item && typeof item === 'object') {
          const isChecked = item.checked ?? item.isChecked ?? item.ticked ?? item.selected ?? item.value;
          if (isChecked === true || isChecked === 'true' || isChecked === 'yes') {
            const labelText = item.text || item.description || item.statement || item.label || item.title || item.topic;
            if (typeof labelText === 'string' && labelText.trim()) addDecl(labelText);
          } else if (item.topic && !isPlatformIndemnityText(String(item.topic))) {
            const ans = String(item.answer || item.value || '').trim();
            if (ans && !isBannedNoiseText(ans) && !isMissingPlaceholderValue(ans)) {
              addDecl(`${item.topic}: ${ans}`);
            } else if (!isMissingPlaceholderValue(item.topic)) {
              addDecl(String(item.topic));
            }
          }
        }
      });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      const nk = normKey(k);
      if (AI_SKIP_KEYS.has(nk) || isBannedNoiseKey(k)) continue;
      if (['checkboxes', 'declarations', 'consents', 'amenities', 'fixtures', 'selectedcheckboxes', 'selectedoptions', 'checkeditems', 'tickedboxes', 'termsresponses'].includes(nk)) {
        scanConfirmedBoxes(v, depth + 1);
      } else if (v === true && !['aiformatted', 'hmacverified', 'signatureverified', 'verified', 'isdecrypted', 'signedbypoa'].includes(nk)) {
        const readable = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
        if (readable.length >= 6) addDecl(readable);
      } else if (v && typeof v === 'object' && !['stampdata', 'esignstatus', 'uploadedfiles', 'qadocument'].includes(nk)) {
        scanConfirmedBoxes(v, depth + 1);
      }
    }
  };
  scanConfirmedBoxes(orderData);

  const docCategory: LegalDocumentCategory = classifyLegalDocumentCategory(orderData as any, orderData.legalData, {
    hasRealParty2: hasSubmittedSecondParty
  });

  const witnessSelection = resolveWitnessSelection(orderData, witnesses);

  return {
    docCategory,
    hasSubmittedWitnesses: witnesses.length > 0,
    submittedWitnesses: witnesses,
    witnessSelection,
    hasSubmittedSecondParty: docCategory === 'affidavit' || docCategory === 'noc' ? false : hasSubmittedSecondParty,
    hasSubmittedPropertyTerms,
    confirmedDeclarations,
  };
}

function buildCategoryBlueprintInstruction(category: LegalDocumentCategory): string {
  switch (category) {
    case 'affidavit':
      return `MANDATORY INSTRUMENT CATEGORY: SWORN AFFIDAVIT (Strictly Unilateral — NEVER use Agreement / Bilateral formatting)
- Dynamically infer the exact Indian Affidavit style directly from the form title and submitted View pages (e.g., Name Change, Address Proof, DOB Correction, Educational Gap, Lost Document, Income/Residence, Anti-Ragging, Single Girl Child, Signature Mismatch, General Sworn Affidavit).
- documentTitle: Formal uppercase Affidavit title reflecting the exact submitted purpose.
- statutoryArticle: Relevant Indian statute/reference if applicable (e.g., "Indian Oaths Act, 1969 • Art. 4 Indian Stamp Act").
- preambleText: Authentic first-person Deponent opening weaving ALL non-empty personal/identity fields and full assembled residential address with EXACT character-for-character DOB/Age/PAN/Aadhaar fidelity (do NOT repeat Verification Place/Date in preambleText): "I, [Full Name], [S/o|D/o|W/o Father/Husband Name], [Date of Birth: DD/MM/YYYY or aged ...], [residing at complete assembled address], do hereby solemnly affirm and declare on oath as under:"
- recital: "" (or concise 1-line background only if needed).
- operativeHeading: "SOLEMN STATEMENTS ON OATH:"
- clauses: Crisp numbered first-person paragraphs starting naturally with "That I ..." / "That ..." weaving 100% of every non-empty substantive detail submitted across ALL View pages into polished, authoritative Indian legal English (NEVER create clauses for Stamp Duty Paid By, Stamp Duty Value, State, or Order IDs; NEVER add leading numbers like "1. " inside title or body).
  • FORBIDDEN: NEVER write robotic template lines ("That regarding [Field], it is confirmed/affirmed that..."), vague placeholders ("a certain original document"), or unedited typos/Hinglish!
- particularsTable: Concise, scannable summary of 4 to 7 short core factual pairs ONLY (e.g. Lost Document / Old Name / New Name / Document Number / Dates / Submitting Authority) — NEVER repeat Deponent Name/DOB/Father/Address/Verification City/Stamp Duty Paid By, NEVER dump split address pieces ("House No", "Street", "City", "PIN"), and NEVER put narrative paragraphs inside table cells.
- verificationClause: MANDATORY — "VERIFICATION: Verified at [City, State] on this [DD/MM/YYYY] that the contents of paragraphs 1 to [N] of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom." where [N] EXACTLY equals the count of clauses generated.
- closingStatement: "Solemnly affirmed and signed by the Deponent." (do NOT repeat Place/Date already stated in verificationClause).
- includeSecondParty MUST be false.`;

    case 'noc':
      return `MANDATORY INSTRUMENT CATEGORY: NO OBJECTION CERTIFICATE (NOC)
- Dynamically adapt to the exact Indian NOC format submitted (Landlord NOC for GST / Trade License / Business Registration, Owner NOC for Vehicle / Property / Utility Meter / Passport / Society, Employer/Parent NOC).
- documentTitle: Specific uppercase NOC title reflecting exact submitted purpose.
- statutoryArticle: Concise applicable Indian reference.
- preambleText: Formal opening weaving ALL non-empty issuer/assembled premises/applicant fields: "TO WHOMSOEVER IT MAY CONCERN — I, [Owner / Issuer Name], owner / lawful holder of the premises situated at [Complete Assembled Address], do hereby state, certify, and confirm that I have no objection to [Applicant / Business Name] using the said premises for [Purpose]..."
- recital: "" (or concise 1-sentence ownership context).
- operativeHeading: "TERMS & CONDITIONS OF NO OBJECTION:"
- clauses: Spotless numbered legal clauses weaving 100% of every non-empty submitted condition, utility/term, and detail across ALL View pages in polished formal English.
- particularsTable: Concise 4 to 7 short factual rows (never duplicate Preamble/Verification fields or split address parts).
- verificationClause: "".
- closingStatement: "Issued and signed voluntarily by the Owner / Issuer at [Place] on [Date]."
- includeSecondParty MUST be false.`;

    case 'declaration':
      return `MANDATORY INSTRUMENT CATEGORY: STATUTORY DECLARATION / CONSENT / RELEASE DEED
- Dynamically adapt to the exact instrument (Sole Proprietorship Declaration, Old Vehicle Sale & Purchase Declaration, Self-Declaration, Video / Audio / Media Consent & Release Form, Indemnity Undertaking, Custom Declaration).
- documentTitle: Formal uppercase Declaration / Consent title.
- preambleText: Authoritative formal Declarant opening weaving ALL submitted non-empty identifiers and assembled address with exact date/DOB/ID fidelity.
- recital: Concise "WHEREAS" or background statement matching real submitted facts.
- operativeHeading: "NOW THIS DECLARATION RECORDS AND CONFIRMS AS FOLLOWS:"
- clauses: Polished, numbered legal paragraphs capturing 100% of every non-empty submitted detail, undertaking, representation, liability, and governing law across ALL View pages in spotless formal English.
- particularsTable: Concise 4 to 7 short factual rows (never duplicate Party fields, split address fragments, or long narrative paragraphs).
- verificationClause: Include clean Verification statement matched to paragraph count if it is a factual declaration; otherwise "".
- closingStatement: Authoritative execution clause without referencing unsubmitted witnesses.`;

    case 'agreement':
    default:
      return `MANDATORY INSTRUMENT CATEGORY: FORMAL INDIAN LEGAL AGREEMENT / DEED
- Dynamically adapt to ANY bilateral/commercial instrument from the form title and submitted View pages (Rent/Lease, Used Phone/Laptop/Gadgets Sale, Vehicle/Equipment Sale, NDA, Service/Freelancer/Vendor/Consultancy, Co-Founder, Partnership/LLP/MOU/Sponsorship, Settlement, Loan).
- documentTitle: Formal uppercase Agreement title matching exact transaction.
- statutoryArticle: Appropriate Indian Act/Stamp reference (e.g., "Indian Contract Act, 1872 • Art. 5 Indian Stamp Act").
- preambleText: Formal execution header naming Place, Execution Date, Commencement Date & Tenure (when distinct from Execution Date), exact submitted Stamp Duty ONLY if > 0 (NEVER invent ₹500!), and Stamp Paid By (only if submitted), introducing BOTH First Party (individual or Partnership/LLP/Company with Authorized Signatory/GSTIN/CIN if given) and Second Party cleanly (NEVER repeat State twice like "at Uttar Pradesh (Uttar Pradesh)", and NEVER prepend currency like "₹100," into an address!).
- recital: Cohesive "WHEREAS" recitals setting out transaction background using real submitted details and complete assembled addresses.
- operativeHeading: "NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:"
- clauses: Crisp, non-repetitive numbered legal clauses (using proper sentence case, never double-numbering) weaving 100% of EVERY non-empty substantive detail submitted across ALL View pages into formal, spotless Indian legal English.
  • RENT / LEASE / LEAVE & LICENSE CONSISTENCY: Use consistent terminology throughout ("LANDLORD / LESSOR" & "TENANT / LESSEE" for Rent/Lease/Tenancy; use "LICENSOR" & "LICENSEE" ONLY if the document is explicitly titled Leave and License). NEVER mix OWNER, LESSOR, LESSEE, and LICENSEE in the same agreement!
  • DISTINGUISH DATES CLEARLY: Clearly state Agreement/Execution Date separately from Tenancy Commencement Date and Tenure (e.g., "executed on 19/12/2026 with tenancy effective from 18/12/2026 for a tenure of 10 Months").
  • CRITICAL AGREEMENT ACCURACY: NEVER write vague phrases like "the used Legal Document — [Model]"! Always state the exact item/device/category (e.g., "the used Mobile Phone / Gadget — Samsung A03 (IMEI / Serial No.: ...)").
  • NATURAL PROSE (NO RAW FORM DUMPS): Fix furnishing/rule typos cleanly ("Bad" -> "Bed", "Albari" -> "Almirah", "T.V" -> "TV", "5 Day" -> "5 Days", "late Payment Fees applies" -> "late payment fees apply", informal visitor rules like "Visite rull: No allowed relatives more visit in one day One day max visit 5 times." -> crisp formal Visitor Policy clause). NEVER write "The who Will Pay — ...", "is specifically agreed and recorded as", or raw "Purpose of Tenancy (Specific)" dumps.
  • ZERO PRICING / PLATFORM / ADD-ON LEAKS: NEVER include "Total Payable Post-Delivery (INR)", "total price", "With Witness Sign (+₹49 Optional)", "Mandatory Yes 49+", "submissionKind", "Recommended Minimum State Stamp Duty", "showStatus", or platform disclaimers anywhere in preamble, recitals, clauses, or tables.
- particularsTable: Concise 5 to 8 short factual rows for key commercial/asset/property terms, furnishings, fixtures, and boundaries (never duplicate Party details, split address pieces, pricing/add-on meta, or long narrative paragraphs).
- verificationClause: "".
- includeSecondParty MUST be true.
- closingStatement: Set to "IN WITNESS WHEREOF, the First Party and the Second Party have executed and signed this Agreement at [Place] on [Date]." by default; ONLY append "in the presence of the witnesses named below" when includeWitnesses is explicitly TRUE.`;
  }
}

export interface AiLegalDraftResult {
  aiFormatted: boolean;
  model?: string;
  orderData: Record<string, any>;
  error?: string;
  errorCode?: AiDraftErrorCode;
  draftMeta?: {
    documentCategory: LegalDocumentCategory;
    documentTitle: string;
    statutoryArticle: string;
    omittedSections: string[];
    formattingNotes: string;
    clausesCount: number;
  };
}

export async function structureLegalDraftWithGemini(
  orderData: Record<string, any>,
  options: { forceRegenerate?: boolean; timeoutMs?: number; singleAttempt?: boolean } = {}
): Promise<AiLegalDraftResult> {
  const ai = getAiClient();
  if (!ai) {
    return {
      aiFormatted: false,
      orderData,
      error: 'GEMINI_API_KEY is not configured in server environment.',
      errorCode: 'MISSING_API_KEY',
    };
  }

  if (!orderData || typeof orderData !== 'object') {
    return {
      aiFormatted: false,
      orderData,
      error: 'Invalid orderData payload.',
      errorCode: 'INVALID_INPUT',
    };
  }

  const inferredCategory =
    orderData.category === 'registration' || (orderData.registrationData && !orderData.legalData)
      ? 'registration'
      : 'legal';
  if (inferredCategory === 'registration' && !options.forceRegenerate) {
    return { aiFormatted: false, orderData };
  }

  const alreadyAiFormatted =
    Boolean(orderData.legalData?.aiFormatted) &&
    Number(orderData.legalData?.aiDraftVersion || 0) >= CURRENT_AI_DRAFT_VERSION &&
    !options.forceRegenerate;
  if (alreadyAiFormatted && Array.isArray(orderData.legalData?.clauses) && orderData.legalData.clauses.length >= 4) {
    return {
      aiFormatted: true,
      model: orderData.legalData.aiModel || 'cached',
      orderData,
    };
  }

  const presence = extractAiPresenceAndContext(orderData);
  const { pages: viewPages, allEntries: allViewEntries } = buildCompleteViewPagesForAi(orderData);
  const assembledAddrs = assembleSplitAddresses(allViewEntries);
  const sanitizedInput = sanitizePayloadForAi(orderData) || {};
  const categoryBlueprint = buildCategoryBlueprintInstruction(presence.docCategory);

  const viewDobOrAge = findAuthoritativeViewField(allViewEntries, [
    /^dob$/i, /^dateofbirth$/i, /^deponentdob$/i, /^birthdate$/i,
    /\bdate\s*of\s*birth\b/i, /\bdob\b/i, /\bbirth\s*date\b/i,
    /^age$/i, /^ageordob$/i, /\bdeponent.*age\b/i
  ]);
  const viewRelativeName = findAuthoritativeViewField(allViewEntries, [
    /father.*husband.*name/i, /father.*name/i, /husband.*name/i, /^relativename$/i
  ]);
  const stateName = formatPersonProperName(cleanLegalProseText(String(orderData.legalData?.state || orderData.state || 'Delhi'))) || 'Delhi';
  const candidateAddr = assembledAddrs.party1FullAddress || orderData.legalData?.party1?.address || orderData.party1?.address || '';
  const extractedCity = extractCityFromAddress(candidateAddr, stateName);
  const rawVerPlace =
    findAuthoritativeViewField(allViewEntries, [/verification\s*(?:city|place)/i]) ||
    cleanLegalProseText(String(orderData.legalData?.executionPlace || ''));
  const cleanedRawVerPlace = formatPersonProperName(rawVerPlace);
  const verificationPlace =
    (cleanedRawVerPlace && normKey(cleanedRawVerPlace) !== normKey(stateName) ? cleanedRawVerPlace : '') ||
    extractedCity ||
    stateName ||
    'New Delhi';
  const formattedExecLoc = formatPlaceAndState(verificationPlace, stateName, 'comma');
  const rawVerDate =
    findAuthoritativeViewField(allViewEntries, [/verification\s*date/i]) ||
    cleanLegalProseText(String(orderData.legalData?.executionDate || ''));
  const verificationDate = formatDateDDMMYYYY(rawVerDate) || normalizeDatesInProse(rawVerDate) || getTodayDDMMYYYY();

  const systemInstruction = `You are a Senior Advocate & Conveyancing Counsel in India drafting an authentic, spotless, court/notary-ready Indian legal instrument dynamically for ANY submitted legal form type.

${categoryBlueprint}

MANDATORY DATA COMPLETENESS, GRAMMAR, SPELLING, CAPITALIZATION & PLACE RULES:
1. DYNAMIC COVERAGE ACROSS ALL ~28-30 FORMS (ZERO HARDCODED ASSUMPTIONS):
   - Inspect EVERY non-empty field, date, party detail, asset/property detail, checkbox, and narrative inside \`completeViewFormPages\` and \`submittedOrderPayload\`.
   - Weave EVERY meaningful user-submitted detail naturally into the instrument (omitting ONLY proof logs, billing total price, internal IDs, and unsubmitted/empty fields). NEVER invent facts not present in the input.
2. SPOTLESS SPELLING, GRAMMAR, SENTENCE CASE & USER DATA PRESERVATION (CRITICAL):
   - NEVER alter, re-spell, or "auto-correct" user-entered personal names (First Party, Second Party, Father/Husband Name, Witnesses, Signatories), permanent residential addresses, PAN/Aadhaar/GSTIN/CIN/IDs, IMEI/Serial numbers, phone numbers, or email addresses — preserve their exact spelling/digits verbatim (only fix all-lowercase or all-caps casing gently and remove duplicate state repeats).
   - DO repair ALL spelling mistakes, typos, grammar, sentence case, and punctuation spacing cleanly in surrounding template prose, labels, and descriptive text:
     • Use proper sentence case inside normal clause sentences (no random middle-word capitalization) and consistent defined terms ("First Party", "Second Party", "Seller", "Buyer", "Agreement").
     • Always format acronyms cleanly: PAN / PAN Card (NEVER "pan crd"/"pen card"), Aadhaar / Aadhaar Card, GST, GSTIN, CIN, IMEI, DOB, PIN Code, IFSC, UPI, UTR, RTO, RC, NOC, NDA, ITR, FIR, LLP, OPC, MSME, FSSAI, EMI, KYC.
     • Rewrite rough user descriptions (e.g., "i have sale my phone", "Submisston", "specilically", "recieved") into authoritative, grammatically flawless Indian legal English with clean single-space punctuation.
   - ALWAYS name the exact submitted document, asset, device category, model, vehicle, property, or reference number directly inside numbered clauses (NEVER say "the used Legal Document" or "my original document").
   - STRICTLY BANNED: NEVER write robotic filler ("That regarding [Field]..."), platform neutrality/disclaimer text inside Payment Mode or clauses, or double numbering ("1. 1.").
3. INDIAN ADDRESS ORDER, ZERO DUPLICATE CITY/STATE & STRICT DD/MM/YYYY DATES (CRITICAL):
   - ALWAYS preserve permanent residential address spelling verbatim while ordering Indian address hierarchy naturally: House/Locality, City, State - PIN (e.g., "Mainpuri, Uttar Pradesh - 205001", NEVER "Uttar Pradesh, Mainpuri - 205001").
   - NEVER repeat a city or state name twice (NEVER output "Uttar Pradesh, Uttar Pradesh", "Uttar Pradesh (Uttar Pradesh)", or "New Delhi, New Delhi"!). Use the exact formatted execution location \`${formattedExecLoc}\` when city equals state.
   - Format EVERY calendar date strictly as DD/MM/YYYY (e.g., 14/12/2026) across preambleText, verificationClause, closingStatement, clauses, and particularsTable. NEVER output YYYY-MM-DD dates anywhere.
4. SPLIT-ADDRESS ASSEMBLY (CRITICAL):
   - Forms often split addresses across separate inputs (House/Flat No, Street/Road, Landmark, Area/Locality, City/District, State, PIN Code).
   - Use the consolidated full address(es) from \`assembledAddresses\` cleanly in Preamble / Party Introductions / Scheduled Premises / Witness blocks.
   - NEVER dump separate address parts ("House No", "Street", "Locality", "PIN Code") as leftover rows in \`particularsTable\` or extra clauses!
5. EXACT FACTUAL CONSISTENCY & VERIFICATION SYNC:
   - \`completeViewFormPages\` is the authoritative source of truth. Copy EVERY Date of Birth (in DD/MM/YYYY), date, year, document number, PAN, Aadhaar, phone, ₹ amount, and location accurately everywhere (NEVER contradict DOB or dates!).
   - In \`verificationClause\` (for Affidavits/Verified Declarations), ensure "paragraphs 1 to [N]" matches the EXACT final count of items in your \`clauses\` array.
6. CONCISE SCHEDULE & CLEAN OUTPUT:
   - Keep \`particularsTable\` concise (4 to 8 short key-value factual rows max so it fits cleanly on one page without spilling). Put furnishings/fixtures/boundaries concisely inside \`particularsTable\` (Schedule) and narrative covenants inside numbered \`clauses\`.
   - NEVER output "Not Provided", "Not Applicable", "Not Mentioned", "N/A", "TBD", "Unknown", "None", "Nil", "____", "[Insert ...]", raw metadata badges ("(Mandatory)", "Ticked (Checked)", "Terms Responses", "Is Above18", "Page Number", "Section Title", "Total Price", "Total Payable Post-Delivery", "+₹49 Optional", "With Witness Sign", "Recommended Minimum State Stamp Duty", "Mandatory Yes 49", "submissionKind", "showStatus"), internal IDs ("cot_har_..."), invented ₹500 stamp duty, or platform indemnity / Platform Neutrality text.
   - ALWAYS capitalize personal names properly (e.g., "vignesh kumar" -> "Vignesh Kumar", "ankit" -> "Ankit", "ramesh" -> "Ramesh") while preserving exact user spelling.
   - NEVER prepend currency values (like "₹100, ") to any address.
7. STRUCTURAL FLAGS:
   - WITNESSES: \`includeWitnesses\` MUST be ${presence.witnessSelection.includeWitnesses ? 'TRUE (include ALL submitted or opted-in witnesses cleanly, including father/husband name, phone, email, address, profession if given)' : 'FALSE — witnesses were NOT selected/submitted. Set includeWitnesses = false and DO NOT mention witnesses or write "in the presence of the witnesses named below" in closingStatement or anywhere else'}.
   - SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : presence.docCategory === 'agreement' ? 'TRUE (bilateral agreement: treat as First Party and Second Party)' : 'FALSE — set includeSecondParty = false and NEVER mention Second Party'}.
   - PROPERTY TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE — set includePropertySchedule = false and DO NOT invent lease/rent boilerplate'}.`;

  const promptPayload = {
    detectedDocumentCategory: presence.docCategory,
    formTitleHint: cleanLegalProseText(String(orderData.legalData?.documentTitle || orderData.formName || orderData.documentTitle || '')),
    defaultExecutionDateDDMMYYYY: verificationDate,
    submittedFlags: {
      hasSubmittedSecondParty: presence.hasSubmittedSecondParty,
      hasSubmittedPropertyTerms: presence.hasSubmittedPropertyTerms,
      hasSubmittedWitnesses: presence.hasSubmittedWitnesses,
    },
    ...(assembledAddrs.assembledList.length > 0 ? { assembledAddresses: assembledAddrs.assembledList } : {}),
    ...(viewPages.length > 0 ? { completeViewFormPages: viewPages } : {}),
    ...(presence.hasSubmittedWitnesses ? { submittedWitnesses: presence.submittedWitnesses } : {}),
    ...(presence.confirmedDeclarations.length > 0 ? { confirmedDeclarations: presence.confirmedDeclarations } : {}),
    submittedOrderPayload: sanitizedInput,
  };

  const prompt = `Draft the complete, contradiction-free, court-ready Indian ${presence.docCategory.toUpperCase()} legal instrument in structured JSON. Format ALL dates strictly as DD/MM/YYYY, explicitly name exact submitted documents/assets and their ID numbers inside clauses (never vague "my original document"), rewrite rough user inputs into spotless legal English, use \`assembledAddresses\` intact (never fragment House/City/PIN rows), match Verification paragraph count to final clauses count, and weave 100% of \`completeViewFormPages\` cleanly:\n\n${JSON.stringify(promptPayload, null, 2)}`;

  const timeoutMs = Math.max(3000, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const overallDeadline = Date.now() + timeoutMs;

  let parsedResult: any = null;
  let usedModel = '';
  let lastError = '';
  let lastErrorCode: AiDraftErrorCode = 'UPSTREAM_ERROR';

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const modelName = modelsToTry[mIdx];
    const maxAttemptsForModel = options.singleAttempt ? 1 : 2;

    for (let attempt = 0; attempt < maxAttemptsForModel; attempt++) {
      const remainingMs = overallDeadline - Date.now();
      if (remainingMs <= 500) {
        lastError = `Gemini legal drafting timed out after ${timeoutMs}ms budget`;
        lastErrorCode = 'TIMEOUT';
        break;
      }

      if (attempt > 0) {
        const backoffMs = Math.min(1200 * attempt, Math.max(200, remainingMs - 1500));
        await sleep(backoffMs);
      }

      const callRemaining = overallDeadline - Date.now();
      if (callRemaining <= 500) {
        lastError = `Gemini legal drafting timed out after ${timeoutMs}ms budget`;
        lastErrorCode = 'TIMEOUT';
        break;
      }

      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const apiPromise = ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                documentTitle: { type: Type.STRING },
                statutoryArticle: { type: Type.STRING },
                instrumentStyle: {
                  type: Type.STRING,
                  description: 'Must match detected category: agreement, affidavit, noc, or declaration',
                },
                includeSecondParty: { type: Type.BOOLEAN },
                includePropertySchedule: { type: Type.BOOLEAN },
                includeWitnesses: { type: Type.BOOLEAN },
                preambleText: { type: Type.STRING },
                recital: { type: Type.STRING },
                operativeHeading: { type: Type.STRING },
                particularsTable: {
                  type: Type.ARRAY,
                  description: 'Concise 4-8 short factual label-value rows ONLY (no split address parts, no Party duplicates, no long narratives).',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                    },
                    required: ['label', 'value'],
                  },
                },
                clauses: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      body: { type: Type.STRING },
                    },
                    required: ['title', 'body'],
                  },
                },
                verificationClause: { type: Type.STRING },
                closingStatement: { type: Type.STRING },
                omittedSections: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                formattingNotes: { type: Type.STRING },
              },
              required: ['documentTitle', 'statutoryArticle', 'preambleText', 'operativeHeading', 'clauses'],
            },
          },
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Gemini legal drafting timed out after ${callRemaining}ms`)), callRemaining);
        });

        const response = await Promise.race([apiPromise, timeoutPromise]);
        const rawText = stripJsonCodeFences(response?.text || '{}');
        const candidateParsed = JSON.parse(rawText);

        const candidateClauses = deduplicateAndCleanClauses(
          Array.isArray(candidateParsed?.clauses)
            ? candidateParsed.clauses.map((c: any, idx: number) => ({
                id: `ai-clause-${idx + 1}`,
                title: String(c?.title || `Clause ${idx + 1}`).trim(),
                body: String(c?.body || '').trim(),
              }))
            : []
        );

        if (candidateClauses.length === 0 || isGenericBoilerplateClauses(candidateClauses)) {
          lastError = `Model ${modelName} returned empty or generic boilerplate clauses.`;
          lastErrorCode = 'PARSE_ERROR';
          continue;
        }

        parsedResult = { ...candidateParsed, __cleanedClauses: candidateClauses };
        usedModel = modelName;
        break;
      } catch (err: any) {
        const info = classifyGeminiError(err);
        lastError = info.message;
        lastErrorCode = info.code;
        if (!info.retryable || info.code === 'TIMEOUT') {
          break;
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    if (parsedResult) break;
    if (overallDeadline - Date.now() <= 500) break;
  }

  if (!parsedResult) {
    return {
      aiFormatted: false,
      orderData,
      error: lastError || 'Gemini legal drafting failed',
      errorCode: lastErrorCode,
    };
  }

  try {
    const parsed = parsedResult;
    const existingLegal = (orderData.legalData && typeof orderData.legalData === 'object') ? orderData.legalData : {};
    const aiClauses: Array<{ id: string; title: string; body: string }> = parsed.__cleanedClauses;

    const cleanedParticulars: Array<{ label: string; value: string }> = Array.isArray(parsed.particularsTable)
      ? parsed.particularsTable
          .filter((r: any) => r && r.label && r.value && !isMissingPlaceholderValue(r.value))
          .map((r: any) => {
            const lbl = cleanLegalProseText(String(r.label));
            return {
              label: lbl,
              value: polishParticularValue(lbl, String(r.value)),
            };
          })
          .filter((r: { label: string; value: string }) => {
            if (!r.label || !r.value) return false;
            if (SPLIT_ADDRESS_LABEL_NORMS.has(normKey(r.label))) return false;
            if (isMissingPlaceholderValue(r.value) || isBannedNoiseKey(r.label) || isBannedNoiseText(r.value) || isPlatformIndemnityText(r.value)) {
              return false;
            }
            return r.value.length <= 75;
          })
          .slice(0, 8)
      : [];

    const finalIncludeWitnesses = presence.witnessSelection.includeWitnesses;
    const finalIncludeSecondParty =
      presence.docCategory !== 'affidavit' &&
      presence.docCategory !== 'noc' &&
      (presence.hasSubmittedSecondParty || presence.docCategory === 'agreement') &&
      parsed.includeSecondParty !== false;
    const finalIncludePropertySchedule = presence.hasSubmittedPropertyTerms && parsed.includePropertySchedule !== false;

    let closingText = polishUserSubmittedProse(typeof parsed.closingStatement === 'string' ? parsed.closingStatement : '');
    if (presence.docCategory === 'affidavit') {
      closingText = 'Solemnly affirmed and signed by the Deponent.';
    } else if (!finalIncludeWitnesses && /witness/i.test(closingText) && !/IN WITNESS WHEREOF/i.test(closingText)) {
      closingText = '';
    } else if (!finalIncludeWitnesses) {
      closingText = closingText
        .replace(/,?\s*in the presence of the (?:following )?witnesses(?:\s*named\s*below)?\s*:?/gi, '')
        .replace(/\s+\./g, '.')
        .trim();
    }

    let cleanPreamble = polishUserSubmittedProse(String(parsed.preambleText || ''));
    if (presence.docCategory === 'affidavit' && cleanPreamble) {
      cleanPreamble = cleanPreamble
        .replace(/\bdeclare\s+on\s+oath\s+at\s+[^,]+(?:,\s*[^,]+)?\s+on\s+this\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\s+as\s+under\s*:?$/i, 'declare on oath as under:')
        .trim();
    }
    const expectedP1Addr = mergeAddressSegments([
      existingLegal.party1?.address || existingLegal.party1?.fullAddress || orderData.party1?.address,
      assembledAddrs.party1FullAddress
    ]);
    const expectedRelName = viewRelativeName || existingLegal.party1?.relativeName || existingLegal.party1?.fatherName || orderData.party1?.relativeName || '';
    if (
      shouldDiscardPrebuiltPreamble(cleanPreamble, viewDobOrAge, false, {
        relativeName: expectedRelName,
        address: expectedP1Addr,
        fullName: existingLegal.party1?.fullName || orderData.clientName || ''
      })
    ) {
      cleanPreamble = '';
    }

    const cleanRecital = polishUserSubmittedProse(String(parsed.recital || ''));
    const cleanOpHeading = cleanLegalProseText(String(parsed.operativeHeading || ''));
    const rawVerification =
      presence.docCategory === 'affidavit' || presence.docCategory === 'declaration'
        ? polishUserSubmittedProse(String(parsed.verificationClause || ''))
        : '';

    // Enrich structured Party & Premises objects with assembled split addresses & authoritative DOB
    const baseParty1 = (existingLegal.party1 && typeof existingLegal.party1 === 'object') ? { ...existingLegal.party1 } : {};
    if (baseParty1.fullName) baseParty1.fullName = formatPersonProperName(String(baseParty1.fullName)) || baseParty1.fullName;
    const mergedParty1Addr = polishAddressLine(
      mergeAddressSegments(
        [baseParty1.address || baseParty1.fullAddress || orderData.party1?.address, assembledAddrs.party1FullAddress],
        baseParty1.pincode || assembledAddrs.party1Pincode
      )
    );
    if (mergedParty1Addr) baseParty1.address = mergedParty1Addr;
    if (assembledAddrs.party1Pincode && !baseParty1.pincode) baseParty1.pincode = assembledAddrs.party1Pincode;
    if (viewDobOrAge) {
      baseParty1.age = formatDateDDMMYYYY(viewDobOrAge) || normalizeDatesInProse(viewDobOrAge);
    } else if (baseParty1.age) {
      baseParty1.age = formatDateDDMMYYYY(baseParty1.age) || normalizeDatesInProse(String(baseParty1.age));
    }

    const baseParty2 =
      finalIncludeSecondParty && ((existingLegal.party2 && typeof existingLegal.party2 === 'object') || orderData.party2 || assembledAddrs.party2FullAddress || presence.hasSubmittedSecondParty)
        ? { ...(existingLegal.party2 || orderData.party2 || {}) }
        : undefined;
    if (baseParty2) {
      if (baseParty2.fullName) baseParty2.fullName = formatPersonProperName(String(baseParty2.fullName)) || baseParty2.fullName;
      const mergedParty2Addr = polishAddressLine(
        mergeAddressSegments(
          [baseParty2.address || baseParty2.fullAddress, assembledAddrs.party2FullAddress],
          baseParty2.pincode || assembledAddrs.party2Pincode
        )
      );
      if (mergedParty2Addr) baseParty2.address = mergedParty2Addr;
      if (assembledAddrs.party2Pincode && !baseParty2.pincode) baseParty2.pincode = assembledAddrs.party2Pincode;
      if (baseParty2.age) {
        baseParty2.age = formatDateDDMMYYYY(baseParty2.age) || normalizeDatesInProse(String(baseParty2.age));
      }
    }

    const baseProperty =
      finalIncludePropertySchedule && ((existingLegal.propertyDetails && typeof existingLegal.propertyDetails === 'object') || orderData.propertyDetails || assembledAddrs.premisesFullAddress)
        ? { ...(existingLegal.propertyDetails || orderData.propertyDetails || {}) }
        : undefined;
    if (baseProperty) {
      const mergedPropAddr = mergeAddressSegments([baseProperty.fullAddress || baseProperty.propertyAddress, assembledAddrs.premisesFullAddress]);
      if (mergedPropAddr) baseProperty.fullAddress = mergedPropAddr;
      if (baseProperty.leaseCommencementDate) {
        baseProperty.leaseCommencementDate = formatDateDDMMYYYY(baseProperty.leaseCommencementDate) || normalizeDatesInProse(String(baseProperty.leaseCommencementDate));
      }
      if (baseProperty.leaseEndDate) {
        baseProperty.leaseEndDate = formatDateDDMMYYYY(baseProperty.leaseEndDate) || normalizeDatesInProse(String(baseProperty.leaseEndDate));
      }
    }

    // Post-AI Completeness Reconciliation: guarantee 100% of Page 1..N View details are represented cleanly
    const searchableParts = [
      String(parsed.documentTitle || ''),
      cleanPreamble,
      cleanRecital,
      cleanOpHeading,
      rawVerification,
      closingText,
      ...aiClauses.map((c) => `${c.title} ${c.body}`),
      ...cleanedParticulars.map((r) => `${r.label}: ${r.value}`),
      ...assembledAddrs.assembledList.map((a) => a.fullAddress),
      JSON.stringify(baseParty1),
      baseParty2 ? JSON.stringify(baseParty2) : '',
      baseProperty ? JSON.stringify(baseProperty) : '',
      JSON.stringify(presence.submittedWitnesses || []),
      stateName,
      String(orderData.stampDutyValue || existingLegal.stampDutyAmount || ''),
      String(orderData.stampDutyPaidBy || '')
    ];
    let searchableText = searchableParts.join(' ');
    let searchableNorm = normKey(searchableText);

    const extraDeclClauses: Array<{ id: string; title: string; body: string }> = [];
    const seenTableLabels = new Set(cleanedParticulars.map((r) => normKey(r.label)));

    for (const entry of allViewEntries) {
      if (assembledAddrs.consumedEntrySignatures.has(entrySignature(entry))) continue;
      if (VIEW_CORE_PERSON_PROP_NORMS.has(normKey(entry.key)) || VIEW_CORE_PERSON_PROP_NORMS.has(normKey(entry.question))) {
        continue;
      }
      if (isViewEntryCoveredInText(entry, searchableText, searchableNorm)) continue;

      if (entry.kind === 'declaration') {
        const synthesized = synthesizeNaturalClauseFromEntry(entry, presence.docCategory);
        if (!synthesized) continue;
        extraDeclClauses.push({
          id: `view-decl-${extraDeclClauses.length + 1}`,
          title: synthesized.title,
          body: synthesized.body
        });
        searchableText += ` ${synthesized.body}`;
        searchableNorm = normKey(searchableText);
      } else {
        const polishedVal = polishParticularValue(entry.question, entry.answer);
        if (!polishedVal) continue;
        // Concise short facts (<60 chars) fit into particularsTable up to 8 rows; everything else weaves naturally as prose clauses
        if (polishedVal.length > 60 || cleanedParticulars.length >= 8) {
          const synthesized = synthesizeNaturalClauseFromEntry(entry, presence.docCategory);
          if (!synthesized) continue;
          extraDeclClauses.push({
            id: `view-field-${extraDeclClauses.length + 1}`,
            title: synthesized.title,
            body: synthesized.body
          });
          searchableText += ` ${entry.question} ${polishedVal} ${synthesized.body}`;
          searchableNorm = normKey(searchableText);
        } else {
          const lblNorm = normKey(entry.question);
          if (!seenTableLabels.has(lblNorm) && !SPLIT_ADDRESS_LABEL_NORMS.has(lblNorm)) {
            seenTableLabels.add(lblNorm);
            cleanedParticulars.push({ label: entry.question, value: polishedVal });
            searchableText += ` ${entry.question} ${polishedVal}`;
            searchableNorm = normKey(searchableText);
          }
        }
      }
    }

    const nextDocTitle = dedupeLocationRepeats(
      cleanLegalProseText(String(parsed.documentTitle || existingLegal.documentTitle || orderData.formName || 'Legal Document'))
    );
    const rawMergedClauses = deduplicateAndCleanClauses([...aiClauses, ...extraDeclClauses]);
    const baseClauses = rawMergedClauses.length > 0 ? rawMergedClauses : deduplicateAndCleanClauses(existingLegal.clauses || []);
    const finalClauses = refineClausesWithDocumentSpecifics(
      baseClauses.map((c) => ({
        ...c,
        title: polishUserSubmittedProse(c.title),
        body: polishUserSubmittedProse(c.body),
      })),
      allViewEntries,
      {
        docTitle: nextDocTitle,
        pan: baseParty1.pan || baseParty1.panNumber,
        aadhaar: baseParty1.aadhaar || baseParty1.aadhaarNumber || baseParty1.aadhaarLast4,
      }
    );
    const finalVerificationClause = syncVerificationClauseCount(
      rawVerification,
      finalClauses.length,
      presence.docCategory,
      verificationPlace,
      stateName,
      verificationDate
    );
    const normalizedExecDate = formatDateDDMMYYYY(existingLegal.executionDate) || normalizeDatesInProse(String(existingLegal.executionDate || '')) || verificationDate;

    const nextLegalData: Record<string, any> = {
      ...existingLegal,
      documentTitle: nextDocTitle,
      statutoryArticle: cleanLegalProseText(String(parsed.statutoryArticle || existingLegal.statutoryArticle || '')),
      documentCategory: presence.docCategory,
      instrumentStyle: presence.docCategory,
      executionDate: normalizedExecDate,
      preambleText: dedupeLocationRepeats(normalizeDatesInProse(cleanPreamble)),
      recital: dedupeLocationRepeats(normalizeDatesInProse(cleanRecital)),
      operativeHeading: cleanOpHeading || cleanLegalProseText(String(existingLegal.operativeHeading || '')),
      verificationClause: finalVerificationClause,
      closingStatement: dedupeLocationRepeats(normalizeDatesInProse(closingText || polishUserSubmittedProse(String(existingLegal.closingStatement || '')))),
      particularsTable: cleanedParticulars,
      keyParticulars: [],
      party1: baseParty1,
      ...(baseParty2 ? { party2: baseParty2 } : {}),
      ...(baseProperty ? { propertyDetails: baseProperty } : {}),
      omittedSections: Array.isArray(parsed.omittedSections) ? parsed.omittedSections : existingLegal.omittedSections,
      formattingNotes: parsed.formattingNotes || existingLegal.formattingNotes,
      includeSecondParty: finalIncludeSecondParty,
      includePropertySchedule: finalIncludePropertySchedule,
      includeWitnesses: finalIncludeWitnesses,
      ...(finalIncludeWitnesses ? { witnesses: presence.submittedWitnesses } : { witnesses: [] }),
      clauses: finalClauses,
      aiFormatted: true,
      aiDraftVersion: CURRENT_AI_DRAFT_VERSION,
      aiModel: usedModel,
      aiFormattedAt: new Date().toISOString(),
    };

    const enrichedOrderData: Record<string, any> = {
      ...orderData,
      legalData: nextLegalData,
    };

    return {
      aiFormatted: true,
      model: usedModel,
      orderData: enrichedOrderData,
      draftMeta: {
        documentCategory: presence.docCategory,
        documentTitle: nextLegalData.documentTitle,
        statutoryArticle: nextLegalData.statutoryArticle || '',
        omittedSections: nextLegalData.omittedSections || [],
        formattingNotes: nextLegalData.formattingNotes || '',
        clausesCount: finalClauses.length,
      },
    };
  } catch (parseErr: any) {
    return {
      aiFormatted: false,
      orderData,
      error: 'Failed to parse Gemini legal draft response: ' + (parseErr?.message || 'Invalid JSON'),
      errorCode: 'PARSE_ERROR',
    };
  }
}
