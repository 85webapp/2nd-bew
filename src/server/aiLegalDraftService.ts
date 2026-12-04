/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-Side Gemini Legal Format & Drafting Intelligence Service
 * Uses @google/genai (gemini-4-hydrogen) strictly with process.env.GEMINI_API_KEY
 * - Routes strictly by LegalDocumentCategory: 'agreement' | 'affidavit' | 'noc' | 'declaration'
 * - Strips UI metadata, broken covenant flags, raw order IDs, and platform indemnity disclaimers
 * - Deduplicates accepted covenants and weaves real Block 1..5 data into court-ready Indian legal prose
 */

import { GoogleGenAI, Type } from '@google/genai';
import {
  classifyLegalDocumentCategory,
  cleanLegalProseText,
  deduplicateAndCleanClauses,
  isBannedNoiseKey,
  isBannedNoiseText,
  isPlatformIndemnityText,
  LegalDocumentCategory
} from '../utils/legalDocumentHelpers';

const DEFAULT_GEMINI_TIMEOUT_MS = 16000;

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
  if (val === undefined || val === null) return true;
  if (typeof val === 'string') {
    const t = val.trim();
    return !t || /^(not provided|not filled|n\/a|na|null|undefined|-+|_+)$/i.test(t);
  }
  if (Array.isArray(val)) return val.length === 0 || val.every(isEmptyVal);
  if (typeof val === 'object') return Object.values(val).length === 0 || Object.values(val).every(isEmptyVal);
  return false;
}

function isPlaceholderWitness(val: any): boolean {
  const s = String(val ?? '').trim();
  if (!s) return true;
  return /^(_+|-+|witness\s*\d*\s*:?\s*_+|address\s*:?\s*_+|none|no|na|n\/a|not provided|not applicable|nil|null|undefined)$/i.test(s);
}

const AI_SKIP_KEYS = new Set([
  'consentproof', 'consent_proof', 'proofofdocument', 'proof_of_document',
  'proofsummary', 'proof_summary', 'proofdata', 'proof_data', 'proof', 'part2',
  'consentcheckboxes', 'consentdata', 'consentlog', 'consentmetadata', 'consentid',
  'noticeversion', 'actionevent', 'ipaddress', 'useragent', 'recordhash', 'verifiedat',
  'allaccepted',
  'availableoptions', 'available_options', 'optiondefinitions', 'optionscatalog',
  'encryptedpayload', 'signature', 'hmac', 'hmacsignature', 'hmacverified', 'signatureverified',
  'pagenumber', 'sectiontitle', 'totalamountpayablepostdelivery', 'isabove18', 'above18',
  'filled', 'confirmed', 'answer', 'ticked', 'checked', 'selected', 'optionalfields',
  'requiredfields', 'mandatoryfields', 'fieldschema', 'fieldsmetadata', 'uischema'
].map(normKey));

const AI_ROOT_CONSENT_BOX_KEYS = new Set(['checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5']);

function sanitizePayloadForAi(input: any, depth = 0, insideFormBlock = false): any {
  if (depth > 6) return undefined;
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    if (input.startsWith('data:') && input.includes(';base64,')) return undefined;
    if (isPlatformIndemnityText(input) || isBannedNoiseText(input)) return undefined;
    const cleaned = cleanLegalProseText(input);
    if (!cleaned) return undefined;
    return cleaned.length > 2000 ? `${cleaned.slice(0, 2000)}... [truncated]` : cleaned;
  }
  if (Array.isArray(input)) {
    const mapped = input
      .slice(0, 50)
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
            return ans && !isBannedNoiseText(ans) ? { topic, detail: ans } : { topic, accepted: true };
          })
          .filter(Boolean);
        if (cleanedTerms.length > 0) out.acceptedTerms = cleanedTerms;
        continue;
      }

      const childInsideForm =
        insideFormBlock ||
        nk === 'blocks' ||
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

function extractAiPresenceAndContext(orderData: Record<string, any>) {
  const confirmedDeclarations: string[] = [];
  const seenDecl = new Set<string>();
  const addDecl = (text: string) => {
    const t = cleanLegalProseText(text);
    if (!t || t.length < 6) return;
    if (isPlatformIndemnityText(t) || isBannedNoiseText(t)) return;
    const nk = normKey(t);
    if (seenDecl.has(nk)) return;
    seenDecl.add(nk);
    confirmedDeclarations.push(t);
  };

  const blocksObj =
    orderData.Blocks ||
    orderData.blocks ||
    orderData.documentSections?.['Main Document']?.Blocks ||
    orderData.documentSections?.['Main Document']?.blocks ||
    {};

  const witnesses: Array<{ name: string; address?: string; phone?: string }> = [];
  const witnessSources = [
    orderData.legalData?.witnesses,
    orderData.witnesses,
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
      const wn = b5[`witness${idx}Name`] || orderData[`witness${idx}Name`];
      const wa = b5[`witness${idx}Address`] || orderData[`witness${idx}Address`];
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
    blocksObj?.block3_second_party_details ||
    null;
  const p2Name = p2Candidate?.fullName || p2Candidate?.name || orderData.secondParty || orderData.tenantName || '';
  const hasSubmittedSecondParty = Boolean(
    (typeof p2Name === 'string' && p2Name.trim() && !/^(second party|none|na|n\/a|not provided)$/i.test(p2Name.trim())) ||
    (p2Candidate && typeof p2Candidate === 'object' && Object.values(p2Candidate).some((v) => !isEmptyVal(v)))
  );

  const propCandidate = orderData.legalData?.propertyDetails || orderData.propertyDetails || null;
  const hasSubmittedPropertyTerms = Boolean(
    (propCandidate && typeof propCandidate === 'object' && Object.values(propCandidate).some((v) => !isEmptyVal(v))) ||
    !isEmptyVal(orderData.monthlyRent) ||
    !isEmptyVal(orderData.securityDeposit) ||
    !isEmptyVal(orderData.leaseCommencementDate)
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
            addDecl(ans && !isBannedNoiseText(ans) ? `${item.topic}: ${ans}` : String(item.topic));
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
      } else if (v && typeof v === 'object' && !['stampdata', 'esignstatus', 'uploadedfiles'].includes(nk)) {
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
      return `MANDATORY TEMPLATE CATEGORY: AFFIDAVIT (Strictly Unilateral Sworn Statement — NEVER use a bilateral Agreement template)
- documentTitle: Formal uppercase Affidavit title (e.g. "AFFIDAVIT FOR CHANGE OF NAME", "AFFIDAVIT").
- preambleText: Authentic first-person Deponent introduction: "I, [Full Name], S/o | D/o | W/o [Father/Husband Name], aged [Age], residing at [Full Address], do hereby solemnly affirm and declare on oath as under:" (include PAN/phone/email cleanly only if provided).
- recital: Concise 1-sentence purpose background if helpful, or empty string "".
- operativeHeading: "SOLEMN STATEMENTS ON OATH:"
- clauses: Numbered first-person paragraphs ("1.", "2.", "3."...) starting with "That I ..." or direct sworn facts covering every submitted detail (old name, new name, DOB, correction, gap period, proof document, newspaper choice, reason, etc.).
- verificationClause: MANDATORY — "VERIFICATION: Verified at [City/Place] on this [Date] that the contents of paragraphs 1 to [N] of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom."
- closingStatement: "DEPONENT" execution confirmation at Place & Date.
- includeSecondParty MUST be false.`;

    case 'noc':
      return `MANDATORY TEMPLATE CATEGORY: NO OBJECTION CERTIFICATE (NOC)
- documentTitle: "NO OBJECTION CERTIFICATE" (or specific title like "LANDLORD NO OBJECTION CERTIFICATE FOR BUSINESS / GST").
- preambleText: "TO WHOMSOEVER IT MAY CONCERN — I, [Owner / Issuer Name], [S/o|D/o|W/o ...], owner/lawful holder of the premises situated at [Address], do hereby state, certify, and confirm that I have no objection whatsoever to [Applicant / Business Name] using the said premises for [Purpose]..."
- recital: Empty string "" or brief premises ownership context.
- operativeHeading: "TERMS & CONDITIONS OF NO OBJECTION:"
- clauses: 4 to 7 crisp numbered clauses covering permitted usage scope, utility/statutory tax compliance, no sub-letting/transfer of title, validity & revocation notice, and governing jurisdiction.
- verificationClause: "" (empty string).
- closingStatement: "Issued and signed voluntarily by the Owner / Issuer at [Place] on [Date]."
- includeSecondParty MUST be false (signature is by Issuer / Landlord, plus Witnesses only if provided).`;

    case 'declaration':
      return `MANDATORY TEMPLATE CATEGORY: DECLARATION / CONSENT / RELEASE FORM
- documentTitle: Formal uppercase Declaration / Release title (e.g. "PROPRIETORSHIP DECLARATION DEED", "OLD VEHICLE SALES & PURCHASE DECLARATION", "VIDEO / AUDIO CONSENT RELEASE FORM").
- preambleText: Formal Declarant opening identifying the Declarant (and Counterparty only if submitted for a bilateral release).
- recital: Concise purpose statement.
- operativeHeading: "NOW THIS DECLARATION RECORDS AND CONFIRMS AS FOLLOWS:"
- clauses: 5 to 8 clean, numbered operative paragraphs covering all submitted particulars, declarations, representations, liabilities, and jurisdiction.
- verificationClause: Include Verification statement ONLY if it is a verified declaration; otherwise "".
- closingStatement: Clean execution sentence.`;

    case 'agreement':
    default:
      return `MANDATORY TEMPLATE CATEGORY: BILATERAL / UNILATERAL LEGAL AGREEMENT
- documentTitle: Formal uppercase Agreement title matching the exact transaction (e.g. "USED ELECTRONICS / GADGET SALES & PURCHASE AGREEMENT", "11-MONTH RESIDENTIAL RENT AGREEMENT", "NON-DISCLOSURE AGREEMENT (NDA)").
- preambleText: Formal execution header naming Place, Date, Stamp Duty, Paid By, and identifying BETWEEN First Party (role-appropriate e.g. Seller / Landlord / Disclosing Party) AND Second Party (e.g. Buyer / Tenant / Receiving Party) with complete submitted details.
- recital: Clear "WHEREAS" paragraphs explaining the transaction/background cleanly.
- operativeHeading: "NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:"
- clauses: 6 to 9 substantive numbered legal clauses tailored to the exact agreement (e.g. "Subject Matter & Particulars", "Consideration & Payment Terms", "Condition, Inspection & Warranties", "Handover, Risk & Liability", "Termination / Default", "Governing Law & Jurisdiction") — NEVER repeat the same covenant twice.
- particularsTable: Clean array of { label, value } pairs ONLY for tangible asset/gadget/vehicle/property/financial particulars (if present in payload). NEVER include raw metadata keys.
- verificationClause: "" (empty string).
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

  const alreadyAiFormatted = Boolean(orderData.legalData?.aiFormatted) && !options.forceRegenerate;
  if (alreadyAiFormatted && Array.isArray(orderData.legalData?.clauses) && orderData.legalData.clauses.length >= 4) {
    return {
      aiFormatted: true,
      model: orderData.legalData.aiModel || 'cached',
      orderData,
    };
  }

  const presence = extractAiPresenceAndContext(orderData);
  const sanitizedInput = sanitizePayloadForAi(orderData) || {};
  const categoryBlueprint = buildCategoryBlueprintInstruction(presence.docCategory);

  const systemInstruction = `You are a Senior Advocate & Legal Draftsman in India preparing a crisp, court/notary-ready Indian legal instrument.

${categoryBlueprint}

STRICT NEGATIVE RULES (NEVER VIOLATE):
1. ZERO RAW METADATA OR BROKEN COVENANTS:
   - NEVER output "(Mandatory)", "(Optional)", "Ticked (Checked)", "Not Ticked (Unchecked)", "Terms Responses", "Covenant 37", "Is Above18", "Filled", "Confirmed", "Answer", "Page Number", "Section Title", "Total Amount Payable Post-Delivery", or "Order: cot_har_...".
   - NEVER include internal platform clickwrap immunity text ("Cotrix Tax & Compliance Group Immunity", "Important Legal Notice & User Indemnity", IP address, User-Agent, Record Hash) inside the legal document.
   - NEVER invent placeholders ("____", "N/A", "Not Provided", fictional names/addresses). Only use verified fields present in the payload.

2. DEDUPLICATION & POLISHED LEGAL PROSE:
   - Merge overlapping confirmations (e.g., Buyer Inspection, Non-Stolen Ownership Warranty, Data Privacy/Reset, Age 18+ Competency, Governing Law) into cohesive, non-repetitive numbered legal clauses. Each point appears ONCE in proper formal legal English.
   - Transform \`confirmedDeclarations\` meanings into formal legal sentences — NEVER write "Checkbox X selected".

3. STRICT OMISSION RULES:
   - WITNESSES: \`hasSubmittedWitnesses\` is ${presence.hasSubmittedWitnesses ? 'TRUE (include submitted witnesses cleanly)' : 'FALSE — set includeWitnesses = false and DO NOT mention witnesses anywhere'}.
   - SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : 'FALSE — set includeSecondParty = false and NEVER mention Second Party'}.
   - PROPERTY TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE — set includePropertySchedule = false and DO NOT invent lease/rent boilerplate'}.`;

  const promptPayload = {
    detectedDocumentCategory: presence.docCategory,
    submittedFlags: {
      hasSubmittedSecondParty: presence.hasSubmittedSecondParty,
      hasSubmittedPropertyTerms: presence.hasSubmittedPropertyTerms,
      hasSubmittedWitnesses: presence.hasSubmittedWitnesses,
    },
    ...(presence.hasSubmittedWitnesses ? { submittedWitnesses: presence.submittedWitnesses } : {}),
    ...(presence.confirmedDeclarations.length > 0 ? { confirmedDeclarations: presence.confirmedDeclarations } : {}),
    submittedOrderPayload: sanitizedInput,
  };

  const prompt = `Draft the complete, court-ready Indian ${presence.docCategory.toUpperCase()} document in structured JSON strictly following the template category rules and using the clean submitted data below:\n\n${JSON.stringify(promptPayload, null, 2)}`;

  const timeoutMs = Math.max(2500, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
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
                description: 'Clean label-value rows ONLY for substantive subject/asset/property/affidavit particulars (never metadata).',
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

    const cleanedParticulars = Array.isArray(parsed.particularsTable)
      ? parsed.particularsTable
          .filter((r: any) => r && r.label && r.value)
          .map((r: any) => ({
            label: cleanLegalProseText(String(r.label)),
            value: cleanLegalProseText(String(r.value)),
          }))
          .filter((r: { label: string; value: string }) =>
            Boolean(r.label && r.value && !isBannedNoiseKey(r.label) && !isBannedNoiseText(r.value) && !isPlatformIndemnityText(r.value))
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

    const nextLegalData: Record<string, any> = {
      ...existingLegal,
      documentTitle: cleanLegalProseText(String(parsed.documentTitle || existingLegal.documentTitle || orderData.formName || 'Legal Document')),
      statutoryArticle: cleanLegalProseText(String(parsed.statutoryArticle || existingLegal.statutoryArticle || '')),
      documentCategory: presence.docCategory,
      instrumentStyle: presence.docCategory,
      preambleText: cleanPreamble || existingLegal.preambleText,
      recital: cleanRecital,
      operativeHeading: cleanOpHeading || existingLegal.operativeHeading,
      verificationClause: cleanVerification,
      closingStatement: closingText || existingLegal.closingStatement || '',
      particularsTable: cleanedParticulars,
      keyParticulars: [],
      omittedSections: Array.isArray(parsed.omittedSections) ? parsed.omittedSections : existingLegal.omittedSections,
      formattingNotes: parsed.formattingNotes || existingLegal.formattingNotes,
      includeSecondParty: finalIncludeSecondParty,
      includePropertySchedule: finalIncludePropertySchedule,
      includeWitnesses: finalIncludeWitnesses,
      ...(finalIncludeWitnesses ? { witnesses: presence.submittedWitnesses } : { witnesses: [] }),
      clauses: aiClauses.length > 0 ? aiClauses : deduplicateAndCleanClauses(existingLegal.clauses || []),
      aiFormatted: true,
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
