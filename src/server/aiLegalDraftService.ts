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
  classifyLegalDocumentCategory,
  cleanLegalProseText,
  collectCompleteViewQaEntries,
  deduplicateAndCleanClauses,
  isBannedNoiseKey,
  isBannedNoiseText,
  isMissingPlaceholderValue,
  isPlatformIndemnityText,
  isViewEntryCoveredInText,
  LegalDocumentCategory,
  polishUserSubmittedProse,
  ViewQaEntry
} from '../utils/legalDocumentHelpers';
import { extractOrderQaDocument } from '../utils/qaPayloadUtils';

const DEFAULT_GEMINI_TIMEOUT_MS = 28000;
export const CURRENT_AI_DRAFT_VERSION = 4;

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
  'filled', 'confirmed', 'answer', 'ticked', 'checked', 'selected', 'optionalfields',
  'requiredfields', 'mandatoryfields', 'fieldschema', 'fieldsmetadata', 'uischema',
  'qadocument', 'originalreceivedpayload', 'uploadedfiles', 'mediaurls'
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
    return cleaned.length > 2500 ? `${cleaned.slice(0, 2500)}... [truncated]` : cleaned;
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
      if (AI_SKIP_KEYS.has(nk) || isBannedNoiseKey(k)) continue;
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
      pageMap.get(pName)!.push({
        question: entry.question,
        answer: entry.answer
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

  const witnesses: Array<{ name: string; address?: string; phone?: string }> = [];
  const witnessSources = [
    orderData.legalData?.witnesses,
    orderData.witnesses,
    raw.witnesses,
    blocksObj?.block5_witness_verification_and_meta?.witnesses,
    blocksObj?.block5_witness_verification_and_meta?.witnessDetails,
  ].filter(Boolean);

  for (const src of witnessSources) {
    if (Array.isArray(src)) {
      for (const w of src) {
        if (typeof w === 'string' && !isPlaceholderWitness(w)) {
          witnesses.push({ name: w.trim() });
        } else if (w && typeof w === 'object') {
          const wName = String(w.name || w.fullName || '').trim();
          const wAddr = String(w.address || w.fullAddress || '').trim();
          const wPhone = String(w.phone || w.mobile || '').trim();
          if (!isPlaceholderWitness(wName) || !isPlaceholderWitness(wAddr) || !isPlaceholderWitness(wPhone)) {
            witnesses.push({
              name: isPlaceholderWitness(wName) ? 'Witness' : wName,
              ...(isPlaceholderWitness(wAddr) ? {} : { address: wAddr }),
              ...(isPlaceholderWitness(wPhone) ? {} : { phone: wPhone }),
            });
          }
        }
      }
    } else if (typeof src === 'string' && !isPlaceholderWitness(src)) {
      src.split(/[\n;]+/).map((s) => s.trim()).filter((s) => !isPlaceholderWitness(s)).forEach((name) => {
        witnesses.push({ name });
      });
    }
    if (witnesses.length > 0) break;
  }

  const b5 = blocksObj?.block5_witness_verification_and_meta || {};
  if (witnesses.length === 0) {
    for (const idx of [1, 2, 3]) {
      const wn = b5[`witness${idx}Name`] || raw[`witness${idx}Name`] || orderData[`witness${idx}Name`];
      const wa = b5[`witness${idx}Address`] || raw[`witness${idx}Address`] || orderData[`witness${idx}Address`];
      if (!isPlaceholderWitness(wn) || !isPlaceholderWitness(wa)) {
        witnesses.push({
          name: isPlaceholderWitness(wn) ? `Witness ${idx}` : String(wn).trim(),
          ...(isPlaceholderWitness(wa) ? {} : { address: String(wa).trim() }),
        });
      }
    }
  }

  const p2Candidate =
    orderData.legalData?.party2 ||
    orderData.party2 ||
    raw.party2 ||
    blocksObj?.block3_second_party_details ||
    null;
  const p2Name = p2Candidate?.fullName || p2Candidate?.name || raw.secondParty || raw.tenantName || orderData.secondParty || orderData.tenantName || '';
  const hasSubmittedSecondParty = Boolean(
    (typeof p2Name === 'string' && p2Name.trim() && !isMissingPlaceholderValue(p2Name) && !/^(second party)$/i.test(p2Name.trim())) ||
    (p2Candidate && typeof p2Candidate === 'object' && Object.values(p2Candidate).some((v) => !isEmptyVal(v)))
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

  return {
    docCategory,
    hasSubmittedWitnesses: witnesses.length > 0,
    submittedWitnesses: witnesses,
    hasSubmittedSecondParty: docCategory === 'affidavit' || docCategory === 'noc' ? false : hasSubmittedSecondParty,
    hasSubmittedPropertyTerms,
    confirmedDeclarations,
  };
}

function buildCategoryBlueprintInstruction(category: LegalDocumentCategory): string {
  switch (category) {
    case 'affidavit':
      return `MANDATORY INSTRUMENT CATEGORY: SWORN AFFIDAVIT (Strictly Unilateral — NEVER use Agreement / Bilateral formatting)
- Select the exact Indian Affidavit style matching the submitted topic (e.g., Name Change Affidavit, Address Proof Affidavit, DOB Correction Affidavit, Educational Gap Affidavit, Lost Document Affidavit, Income/Residence Affidavit, Anti-Ragging Affidavit, First/Single Child Affidavit, General Sworn Affidavit).
- documentTitle: Formal uppercase Affidavit title reflecting the exact purpose (e.g., "AFFIDAVIT FOR LOSS OF ORIGINAL DOCUMENT", "AFFIDAVIT FOR CHANGE OF NAME").
- statutoryArticle: Relevant Indian statute/reference if known (e.g., "Indian Oaths Act, 1969 • Art. 4 Indian Stamp Act").
- preambleText: Authentic first-person Deponent opening weaving ALL non-empty submitted personal/identity fields with EXACT character-for-character DOB/Age/PAN/Aadhaar/Address fidelity: "I, [Full Name], [S/o|D/o|W/o Father/Husband Name], [Date of Birth / aged ...], [residing at ...], do hereby solemnly affirm and declare on oath at [Place], [State] on this [Date] as under:"
- recital: Empty string "" (or brief 1-line background only if essential).
- operativeHeading: "SOLEMN STATEMENTS ON OATH:"
- clauses: Crisp numbered first-person paragraphs starting cleanly with "That I ..." / "That ..." weaving 100% of every non-empty detail submitted across ALL View pages into formal, spotless legal English.
  • FORBIDDEN: NEVER write vague boilerplate like "a certain original document" or "a certain matter" — ALWAYS name the exact submitted document/item (e.g., "PAN Card bearing No. BIFY8AFJN8"), exact Date (e.g., "11/12/2026"), exact Place (e.g., "Mainpuri Railway Station"), polished circumstances, police status, and exact submitting authority/purpose directly inside Points 2, 3, 4, 5...!
- particularsTable: Concise, scannable summary of ONLY 4 to 7 short core factual pairs (e.g. Lost Document, Document Number, Date of Loss, Place of Loss, Police Report Status, Submitting Authority) — NEVER repeat Deponent Name/DOB/Father/Address/Verification City already in Preamble/Verification, and NEVER place long narrative paragraphs inside table cells (narratives belong in Clauses!).
- verificationClause: MANDATORY — "VERIFICATION: Verified at [City/Place] on this [Date] that the contents of paragraphs 1 to [N] of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom."
- closingStatement: "Solemnly affirmed and signed by the Deponent at [Place] on [Date]."
- includeSecondParty MUST be false.`;

    case 'noc':
      return `MANDATORY INSTRUMENT CATEGORY: NO OBJECTION CERTIFICATE (NOC)
- Select the exact Indian NOC format (e.g., Landlord NOC for GST / Trade License / Commercial Business Registration, Owner NOC for Vehicle / Property / Passport / Utility Meter).
- documentTitle: Specific uppercase NOC title (e.g., "LANDLORD NO OBJECTION CERTIFICATE FOR BUSINESS & GST REGISTRATION").
- statutoryArticle: Concise statutory reference (e.g., "Under Applicable GST / Municipal & Transfer of Property Norms").
- preambleText: Formal opening weaving ALL non-empty submitted issuer/premises/applicant fields: "TO WHOMSOEVER IT MAY CONCERN — I, [Owner / Issuer Name], owner / lawful holder of the premises situated at [Address], do hereby state, certify, and declare that I have no objection to [Applicant / Business Name] utilizing the said premises for [Purpose]..."
- recital: "" (or concise 1-sentence ownership context).
- operativeHeading: "TERMS & CONDITIONS OF NO OBJECTION:"
- clauses: Spotless numbered legal clauses weaving 100% of every non-empty detail and condition across ALL View pages into polished legal English.
- particularsTable: Concise 4 to 7 short factual rows (never duplicate Preamble/Party/Verification fields or long paragraphs).
- verificationClause: "".
- closingStatement: "Issued and signed voluntarily by the Owner / Issuer at [Place] on [Date]."
- includeSecondParty MUST be false.`;

    case 'declaration':
      return `MANDATORY INSTRUMENT CATEGORY: STATUTORY DECLARATION / CONSENT / RELEASE DEED
- Tailor strictly to the exact instrument (e.g., Sole Proprietorship Declaration, Old Vehicle Sale & Purchase Declaration, Self-Declaration, Video / Audio / Media Consent & Release Form, Indemnity Undertaking).
- documentTitle: Formal uppercase Declaration / Consent title.
- preambleText: Authoritative formal Declarant opening weaving ALL submitted non-empty identifiers (plus Counterparty/Recipient if submitted) with exact date/DOB/ID fidelity.
- recital: Concise "WHEREAS" or background statement matching the transaction.
- operativeHeading: "NOW THIS DECLARATION RECORDS AND CONFIRMS AS FOLLOWS:"
- clauses: Polished, numbered legal paragraphs capturing 100% of every non-empty submitted detail, undertaking, representation, liability, and governing law across ALL View pages in spotless formal English.
- particularsTable: Concise 4 to 7 short factual rows (never duplicate Preamble/Party fields or long narrative paragraphs).
- verificationClause: Include clean Verification statement if it is a factual declaration; otherwise "".
- closingStatement: Authoritative execution clause without referencing unsubmitted witnesses.`;

    case 'agreement':
    default:
      return `MANDATORY INSTRUMENT CATEGORY: FORMAL INDIAN LEGAL AGREEMENT / DEED
- Match the exact Indian legal instrument format from the form title and submitted View pages (Rent/Lease, Sale/Gadget/Vehicle, NDA, Service/Freelancer/Vendor, Partnership/MOU/Sponsorship).
- documentTitle: Formal uppercase Agreement title matching the exact transaction.
- statutoryArticle: Appropriate Indian Act/Stamp reference (e.g., "Indian Contract Act, 1872 • Art. 5 Indian Stamp Act").
- preambleText: Formal execution header naming Place, Date, Stamp Duty (only if > 0), and Stamp Paid By (only if submitted), introducing the Parties cleanly.
- recital: Cohesive "WHEREAS" recitals setting out transaction background using real submitted details.
- operativeHeading: "NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:"
- clauses: Exhaustive, crisp, non-repetitive numbered legal clauses weaving 100% of EVERY non-empty detail submitted across ALL View pages into formal, spotless Indian legal English (no raw typos or unformatted slang).
- particularsTable: Concise 5 to 8 short factual rows for key commercial/asset/property terms (never duplicate Party 1/Party 2 personal details or cram long paragraphs into table cells).
- verificationClause: "".
- closingStatement: "IN WITNESS WHEREOF, the parties hereto have set their respective hands hereunto at [Place] on [Date]..." (mention witnesses ONLY if submitted).`;
  }
}

export interface AiLegalDraftResult {
  aiFormatted: boolean;
  model?: string;
  orderData: Record<string, any>;
  error?: string;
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
    };
  }

  if (!orderData || typeof orderData !== 'object') {
    return { aiFormatted: false, orderData, error: 'Invalid orderData payload.' };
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
  const sanitizedInput = sanitizePayloadForAi(orderData) || {};
  const categoryBlueprint = buildCategoryBlueprintInstruction(presence.docCategory);

  const systemInstruction = `You are a Senior Advocate & Conveyancing Counsel in India drafting an authentic, spotless, court/notary-ready Indian legal instrument.

${categoryBlueprint}

MANDATORY DATA COMPLETENESS, PROSE POLISHING & ZERO-CONTRADICTION RULES:
1. REWRITE & POLISH USER INPUTS (NO RAW TYPOS OR SLANG):
   - Users frequently submit rough English, spelling errors, or Hinglish phrases (e.g., "thife cut my pokit and my 2000 cash and pan lost", "School use py pan card for scholarship", "no police complaint yet").
   - You MUST rewrite all narrative text into grammatically spotless, authoritative Indian legal English with clean sentence case and punctuation (e.g., "During a journey near Mainpuri Railway Station, my pocket was picked, resulting in the loss of ₹2,000/- in cash and my original PAN Card"; "submission before the concerned school/scholarship authority for scholarship verification"). NEVER copy spelling typos or broken phrasing verbatim!
2. EXACT FACTUAL CONSISTENCY & ZERO CONTRADICTIONS:
   - \`completeViewFormPages\` is the single authoritative source of truth. Copy EVERY Date of Birth, date, year, document number, PAN, Aadhaar, phone, ₹ amount, and location CHARACTER-FOR-CHARACTER identically everywhere in the document (e.g., NEVER write 2008 in one place and 2009 in another!).
   - Synthesize related facts logically without contradiction (e.g., connect theft/pickpocketing circumstances + diligent search + no formal police complaint lodged yet + request for duplicate/re-issued PAN Card for school scholarship smoothly in clear legal sequence).
3. ZERO GENERIC TEMPLATE PLACEHOLDERS & ZERO MISSING TOKENS:
   - FORBIDDEN to write generic phrases like "a certain original document" when real document details exist! Weave exact submitted names, numbers, dates, and places directly into the operative clauses.
   - NEVER output "Not Provided", "Not Applicable", "Not Mentioned", "Not Specified", "Not Available", "N/A", "TBD", "Unknown", "None", "Nil", "____", or "[Insert ...]". Omit missing fields seamlessly.
   - NEVER dump raw code keys, UI flags ("(Mandatory)", "(Optional)", "Ticked (Checked)", "Terms Responses", "Is Above18", "Filled", "Confirmed", "Page Number", "Section Title", "Total Price"), internal IDs ("cot_har_..."), or platform indemnity text.
4. ZERO OMISSION WITHOUT TABLE BLOAT:
   - Cover 100% of every non-empty detail across ALL pages in \`completeViewFormPages\` (omitting ONLY Proof logs, customer billing Total Price, and missing fields).
   - Keep \`particularsTable\` concise (4 to 8 short key-value factual rows max so it fits cleanly on one page without splitting into "Schedule Particulars (Continued)"). Put narrative descriptions inside numbered \`clauses\`.
5. STRUCTURAL FLAGS:
   - WITNESSES: \`hasSubmittedWitnesses\` is ${presence.hasSubmittedWitnesses ? 'TRUE (include submitted witnesses cleanly)' : 'FALSE — set includeWitnesses = false and NEVER mention witnesses anywhere'}.
   - SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : 'FALSE — set includeSecondParty = false and NEVER mention Second Party'}.
   - PROPERTY TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE — set includePropertySchedule = false and DO NOT invent lease/rent boilerplate'}.`;

  const promptPayload = {
    detectedDocumentCategory: presence.docCategory,
    formTitleHint: cleanLegalProseText(String(orderData.legalData?.documentTitle || orderData.formName || orderData.documentTitle || '')),
    submittedFlags: {
      hasSubmittedSecondParty: presence.hasSubmittedSecondParty,
      hasSubmittedPropertyTerms: presence.hasSubmittedPropertyTerms,
      hasSubmittedWitnesses: presence.hasSubmittedWitnesses,
    },
    ...(viewPages.length > 0 ? { completeViewFormPages: viewPages } : {}),
    ...(presence.hasSubmittedWitnesses ? { submittedWitnesses: presence.submittedWitnesses } : {}),
    ...(presence.confirmedDeclarations.length > 0 ? { confirmedDeclarations: presence.confirmedDeclarations } : {}),
    submittedOrderPayload: sanitizedInput,
  };

  const prompt = `Draft the complete, contradiction-free, court-ready Indian ${presence.docCategory.toUpperCase()} legal instrument in structured JSON. Polish any user spelling/grammar errors into formal legal English while keeping ALL exact dates, DOBs, numbers, IDs, amounts, and places 100% identical across all sections, weaving 100% of \`completeViewFormPages\` cleanly (concise 4-8 row particularsTable + full fact-woven clauses):\n\n${JSON.stringify(promptPayload, null, 2)}`;

  const timeoutMs = Math.max(2500, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const overallDeadline = Date.now() + timeoutMs;
  let response: any = null;
  let usedModel = '';
  let lastError = '';

  for (const modelName of modelsToTry) {
    const remainingMs = overallDeadline - Date.now();
    if (remainingMs <= 400) {
      lastError = `Gemini legal drafting timed out after ${timeoutMs}ms budget`;
      break;
    }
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
                description: 'Clean label-value rows for ALL substantive asset/property/vehicle/financial/affidavit/service particulars submitted (never metadata or missing/N/A rows).',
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

      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Gemini legal drafting timed out after ${remainingMs}ms`)), remainingMs);
      });

      response = await Promise.race([apiPromise, timeoutPromise]).finally(() => {
        if (timer) clearTimeout(timer);
      });
      usedModel = modelName;
      break;
    } catch (err: any) {
      lastError = err?.message || 'Gemini legal drafting call failed';
    }
  }

  if (!response) {
    return {
      aiFormatted: false,
      orderData,
      error: lastError || 'Gemini legal drafting failed',
    };
  }

  try {
    const rawText = (response.text || '{}').trim();
    const parsed = JSON.parse(rawText);

    const existingLegal = (orderData.legalData && typeof orderData.legalData === 'object') ? orderData.legalData : {};
    const rawAiClauses = Array.isArray(parsed.clauses)
      ? parsed.clauses.map((c: any, idx: number) => ({
          id: `ai-clause-${idx + 1}`,
          title: String(c?.title || `Clause ${idx + 1}`).trim(),
          body: String(c?.body || '').trim(),
        }))
      : [];
    const aiClauses = deduplicateAndCleanClauses(rawAiClauses);

    const cleanedParticulars: Array<{ label: string; value: string }> = Array.isArray(parsed.particularsTable)
      ? parsed.particularsTable
          .filter((r: any) => r && r.label && r.value && !isMissingPlaceholderValue(r.value))
          .map((r: any) => ({
            label: cleanLegalProseText(String(r.label)),
            value: cleanLegalProseText(String(r.value)),
          }))
          .filter((r: { label: string; value: string }) =>
            Boolean(
              r.label &&
              r.value &&
              !isMissingPlaceholderValue(r.value) &&
              !isBannedNoiseKey(r.label) &&
              !isBannedNoiseText(r.value) &&
              !isPlatformIndemnityText(r.value)
            )
          )
      : [];

    const finalIncludeWitnesses = presence.hasSubmittedWitnesses && parsed.includeWitnesses !== false;
    const finalIncludeSecondParty =
      presence.docCategory !== 'affidavit' &&
      presence.docCategory !== 'noc' &&
      presence.hasSubmittedSecondParty &&
      parsed.includeSecondParty !== false;
    const finalIncludePropertySchedule = presence.hasSubmittedPropertyTerms && parsed.includePropertySchedule !== false;

    let closingText = cleanLegalProseText(typeof parsed.closingStatement === 'string' ? parsed.closingStatement : '');
    if (!finalIncludeWitnesses && /witness/i.test(closingText) && !/IN WITNESS WHEREOF/i.test(closingText)) {
      closingText = '';
    } else if (!finalIncludeWitnesses) {
      closingText = closingText.replace(/\s*in the presence of the (?:following )?witnesses\s*:?/gi, '').trim();
    }

    const cleanPreamble = cleanLegalProseText(String(parsed.preambleText || ''));
    const cleanRecital = cleanLegalProseText(String(parsed.recital || ''));
    const cleanOpHeading = cleanLegalProseText(String(parsed.operativeHeading || ''));
    const cleanVerification =
      presence.docCategory === 'affidavit' || presence.docCategory === 'declaration'
        ? cleanLegalProseText(String(parsed.verificationClause || ''))
        : '';

    // Post-AI Completeness Reconciliation: guarantee 100% of Page 1..N View details are represented
    const searchableParts = [
      String(parsed.documentTitle || ''),
      cleanPreamble,
      cleanRecital,
      cleanOpHeading,
      cleanVerification,
      closingText,
      ...aiClauses.map((c) => `${c.title} ${c.body}`),
      ...cleanedParticulars.map((r) => `${r.label}: ${r.value}`),
      JSON.stringify(existingLegal.party1 || orderData.party1 || {}),
      JSON.stringify(existingLegal.party2 || orderData.party2 || {}),
      JSON.stringify(existingLegal.propertyDetails || orderData.propertyDetails || {}),
      JSON.stringify(presence.submittedWitnesses || []),
      String(orderData.state || existingLegal.state || ''),
      String(orderData.stampDutyValue || existingLegal.stampDutyAmount || ''),
      String(orderData.stampDutyPaidBy || '')
    ];
    let searchableText = searchableParts.join(' ');
    let searchableNorm = normKey(searchableText);

    const extraDeclClauses: Array<{ id: string; title: string; body: string }> = [];
    const seenTableLabels = new Set(cleanedParticulars.map((r) => normKey(r.label)));

    for (const entry of allViewEntries) {
      if (isViewEntryCoveredInText(entry, searchableText, searchableNorm)) continue;
      if (entry.kind === 'declaration') {
        const cleanQ = polishUserSubmittedProse(entry.question);
        if (!cleanQ) continue;
        const bodyTxt =
          presence.docCategory === 'affidavit' && !/^(that|i)\b/i.test(cleanQ)
            ? `That ${cleanQ.charAt(0).toLowerCase()}${cleanQ.slice(1)}`
            : cleanQ;
        extraDeclClauses.push({
          id: `view-decl-${extraDeclClauses.length + 1}`,
          title: 'Confirmed Undertaking & Declaration',
          body: bodyTxt
        });
        searchableText += ` ${bodyTxt}`;
        searchableNorm = normKey(searchableText);
      } else {
        const polishedVal = polishUserSubmittedProse(entry.answer);
        if (!polishedVal) continue;
        // Long narrative fields go cleanly into Clauses instead of bloating particularsTable across pages
        if (polishedVal.length > 65 || cleanedParticulars.length >= 10) {
          const bodyTxt =
            presence.docCategory === 'affidavit'
              ? `That regarding ${entry.question}, it is affirmed that ${polishedVal.charAt(0).toLowerCase()}${polishedVal.slice(1)}.`
              : `${entry.question}: ${polishedVal}.`;
          extraDeclClauses.push({
            id: `view-field-${extraDeclClauses.length + 1}`,
            title: entry.question,
            body: bodyTxt
          });
          searchableText += ` ${entry.question} ${polishedVal}`;
          searchableNorm = normKey(searchableText);
        } else {
          const lblNorm = normKey(entry.question);
          if (!seenTableLabels.has(lblNorm)) {
            seenTableLabels.add(lblNorm);
            cleanedParticulars.push({ label: entry.question, value: polishedVal });
            searchableText += ` ${entry.question} ${polishedVal}`;
            searchableNorm = normKey(searchableText);
          }
        }
      }
    }

    const mergedAiClauses = deduplicateAndCleanClauses([...aiClauses, ...extraDeclClauses]);

    const nextLegalData: Record<string, any> = {
      ...existingLegal,
      documentTitle: cleanLegalProseText(String(parsed.documentTitle || existingLegal.documentTitle || orderData.formName || 'Legal Document')),
      statutoryArticle: cleanLegalProseText(String(parsed.statutoryArticle || existingLegal.statutoryArticle || '')),
      documentCategory: presence.docCategory,
      instrumentStyle: presence.docCategory,
      preambleText: cleanPreamble || cleanLegalProseText(String(existingLegal.preambleText || '')),
      recital: cleanRecital,
      operativeHeading: cleanOpHeading || cleanLegalProseText(String(existingLegal.operativeHeading || '')),
      verificationClause: cleanVerification,
      closingStatement: closingText || cleanLegalProseText(String(existingLegal.closingStatement || '')),
      particularsTable: cleanedParticulars,
      keyParticulars: [],
      omittedSections: Array.isArray(parsed.omittedSections) ? parsed.omittedSections : existingLegal.omittedSections,
      formattingNotes: parsed.formattingNotes || existingLegal.formattingNotes,
      includeSecondParty: finalIncludeSecondParty,
      includePropertySchedule: finalIncludePropertySchedule,
      includeWitnesses: finalIncludeWitnesses,
      ...(finalIncludeWitnesses ? { witnesses: presence.submittedWitnesses } : { witnesses: [] }),
      clauses: mergedAiClauses.length > 0 ? mergedAiClauses : deduplicateAndCleanClauses(existingLegal.clauses || []),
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
        clausesCount: Array.isArray(nextLegalData.clauses) ? nextLegalData.clauses.length : 0,
      },
    };
  } catch (parseErr: any) {
    return {
      aiFormatted: false,
      orderData,
      error: 'Failed to parse Gemini legal draft response: ' + (parseErr?.message || 'Invalid JSON'),
    };
  }
}
