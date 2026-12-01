/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-Side Gemini Legal Format & Drafting Intelligence Service
 * Uses @google/genai (gemini-4-hydrogen) strictly with process.env.GEMINI_API_KEY
 * to inspect incoming Website A payloads (unwrapping Blocks/Sections/Steps),
 * strictly omit missing optional structures (e.g. witnesses/second party/property
 * when not submitted), weave selected checkbox texts into proper numbered legal
 * clauses/affirmations, and output authentic Indian legal format prose.
 */

import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_GEMINI_TIMEOUT_MS = 14000;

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
  'encryptedpayload', 'signature', 'hmac', 'hmacsignature', 'hmacverified', 'signatureverified'
].map(normKey));

const AI_ROOT_CONSENT_BOX_KEYS = new Set(['checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5']);

function sanitizePayloadForAi(input: any, depth = 0, insideFormBlock = false): any {
  if (depth > 6) return '[Nested]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    if (input.startsWith('data:') && input.includes(';base64,')) {
      return undefined;
    }
    if (input.length > 2000) {
      return `${input.slice(0, 2000)}... [truncated]`;
    }
    return input;
  }
  if (Array.isArray(input)) {
    const mapped = input.slice(0, 50).map((item) => sanitizePayloadForAi(item, depth + 1, insideFormBlock)).filter((v) => !isEmptyVal(v));
    return mapped.length > 0 ? mapped : undefined;
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      if (v === undefined || v === null || v === '') continue;
      const nk = normKey(k);
      if (AI_SKIP_KEYS.has(nk)) continue;
      if (nk === 'proofdocument' && v && typeof v === 'object') continue;
      if (!insideFormBlock && AI_ROOT_CONSENT_BOX_KEYS.has(nk)) continue;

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
      const cleaned = sanitizePayloadForAi(v, depth + 1, childInsideForm);
      if (!isEmptyVal(cleaned) || typeof cleaned === 'boolean') {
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
    const t = String(text || '').trim();
    if (!t || t.length < 3) return;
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

  // Extract genuine witnesses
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

  // Also check witness1Name / witness2Name
  const b5 = blocksObj?.block5_witness_verification_and_meta || {};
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

  // Detect real second party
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

  // Detect real property/lease terms
  const propCandidate = orderData.legalData?.propertyDetails || orderData.propertyDetails || null;
  const hasSubmittedPropertyTerms = Boolean(
    (propCandidate && typeof propCandidate === 'object' && Object.values(propCandidate).some((v) => !isEmptyVal(v))) ||
    !isEmptyVal(orderData.monthlyRent) ||
    !isEmptyVal(orderData.securityDeposit) ||
    !isEmptyVal(orderData.leaseCommencementDate)
  );

  // Gather checked/selected declarations & option texts (never "Checkbox 1 is selected")
  const scanConfirmedBoxes = (node: any, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 5) return;
    if (Array.isArray(node)) {
      node.forEach((item) => {
        if (typeof item === 'string') {
          if (item.trim().length > 4) addDecl(item);
        } else if (item && typeof item === 'object') {
          const isChecked = item.checked ?? item.isChecked ?? item.ticked ?? item.selected ?? item.value;
          if (isChecked === true || isChecked === 'true' || isChecked === 'yes') {
            const labelText = item.text || item.description || item.statement || item.label || item.title;
            if (typeof labelText === 'string' && labelText.trim()) addDecl(labelText);
          }
        }
      });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      const nk = normKey(k);
      if (AI_SKIP_KEYS.has(nk)) continue;
      if (['checkboxes', 'declarations', 'consents', 'amenities', 'fixtures', 'selectedcheckboxes', 'selectedoptions', 'checkeditems', 'tickedboxes'].includes(nk)) {
        scanConfirmedBoxes(v, depth + 1);
      } else if (v === true && !['aiformatted', 'hmacverified', 'signatureverified', 'verified', 'isdecrypted'].includes(nk)) {
        addDecl(k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' '));
      } else if (v && typeof v === 'object' && !['stampdata', 'esignstatus', 'uploadedfiles'].includes(nk)) {
        scanConfirmedBoxes(v, depth + 1);
      }
    }
  };
  scanConfirmedBoxes(orderData);

  return {
    hasSubmittedWitnesses: witnesses.length > 0,
    submittedWitnesses: witnesses,
    hasSubmittedSecondParty,
    hasSubmittedPropertyTerms,
    confirmedDeclarations,
  };
}

export interface AiLegalDraftResult {
  aiFormatted: boolean;
  model?: string;
  orderData: Record<string, any>;
  error?: string;
  draftMeta?: {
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

  const systemInstruction = `You are a Senior Advocate & Legal Draftsman in India preparing an authentic, court/notary-ready Indian legal instrument (Agreement, Affidavit, Name Change Affidavit, NOC, Partnership Deed, NDA, Declaration, Lease, etc.).

CRITICAL DRAFTING RULES:
1. PURE LEGAL FORMAT ONLY — ZERO DECORATION, ZERO RAW DUMPS:
   - Never output JSON field dumps, raw labels, key-value cards, "[✓]", "Confirmed", or phrases like "First checkbox is selected" / "Checkbox 1 ticked".
   - If the user selected checkboxes/declarations/options (listed in \`confirmedDeclarations\`), transform each selected declaration's ACTUAL MEANING & FULL TEXT into formal, numbered legal affirmations or contractual covenants.
   - Use EVERY real data point provided in the payload (especially document-specific inputs inside \`Blocks\`, \`block4_terms_authority_and_inputs\`, \`Name Change Details\`, New Name, Adopted Name, Old/Former Name, Reason, Proof Document, Point-by-Point Details, Purpose, Newspaper Choice, Verification Date/Place, Stamp Duty & Who Pays It, State/Jurisdiction) smoothly inside the legal prose and numbered clauses.

2. NEVER INVENT OR USE PLACEHOLDERS:
   - Only use names, addresses, ages, dates, PAN, phone numbers, amounts, and particulars explicitly present in the payload. Never write "____", "N/A", "Not Provided", or fictional data.

3. STRICT OMISSION RULE (CRITICAL):
   - WITNESSES: \`hasSubmittedWitnesses\` is ${presence.hasSubmittedWitnesses ? 'TRUE (witness details were provided — incorporate them cleanly)' : 'FALSE (NO witness details were provided)'}.
     ${!presence.hasSubmittedWitnesses
       ? 'Since NO witness details were submitted, you MUST set includeWitnesses = false and DO NOT mention "witness", "witnesses", "in the presence of witnesses", or witness lines ANYWHERE in the document.'
       : 'Include the submitted witness details cleanly and set includeWitnesses = true.'}
   - SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : 'FALSE'}.
     ${!presence.hasSubmittedSecondParty
       ? 'Since there is NO Second Party in this submission, set includeSecondParty = false. Draft in authentic unilateral / Deponent / Executant style (e.g. for an Affidavit: "AFFIDAVIT... I, [Name], S/o..., do hereby solemnly affirm and declare on oath as under:"; for a single-party NOC/Declaration: "TO WHOMSOEVER IT MAY CONCERN..."). NEVER write "by and between First Party and Second Party".'
       : 'Include both parties properly and set includeSecondParty = true.'}
   - PROPERTY / LEASE TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE'}.
     ${!presence.hasSubmittedPropertyTerms
       ? 'Set includePropertySchedule = false and DO NOT mention rented premises, monthly rent, security deposit, or tenancy boilerplate.'
       : 'Set includePropertySchedule = true and incorporate all lease/rent/property particulars accurately.'}

4. AUTHENTIC INDIAN INSTRUMENT STRUCTURE:
   - \`documentTitle\`: Formal uppercase Indian legal title (e.g. "AFFIDAVIT FOR CHANGE OF NAME", "NO OBJECTION CERTIFICATE (NOC)", "LEAVE AND LICENSE / 11-MONTH RENTAL AGREEMENT").
   - \`statutoryArticle\`: Applicable Indian statute & Stamp Act reference (e.g. "Oaths Act, 1969 • Article 4 Affidavit" or "Indian Contract Act, 1872").
   - \`preambleText\`: Formal opening paragraph matching the exact instrument (unilateral first-person Deponent opening for Affidavits/Declarations vs bilateral "THIS AGREEMENT..." for bilateral Deeds).
   - \`recital\`: Crisp legal recitals ("WHEREAS..." or background paragraph for Affidavits/NOCs — omit empty boilerplate).
   - \`operativeHeading\`: Authentic transition line (e.g. "I, THE ABOVE-NAMED DEPONENT, DO HEREBY SOLEMNLY AFFIRM AND DECLARE ON OATH AS FOLLOWS:" for Affidavits, or "NOW THIS AGREEMENT WITNESSETH AS UNDER:" for Agreements).
   - \`clauses\`: 5 to 10 cohesive, formally numbered legal clauses / solemn affirmations weaving in ALL submitted details and selected declarations cleanly.
   - \`verificationClause\`: Required for Affidavits/Verified Declarations (e.g. "VERIFICATION: Verified at [Place] on this [Date] that the contents of paragraphs 1 to ... are true and correct to my personal knowledge..."), or empty string for bilateral agreements.
   - \`closingStatement\`: Formal closing execution sentence matching presence/absence of Second Party and Witnesses (e.g., if no witnesses and unilateral: "Solemnly affirmed and signed by the Deponent at [Place] on [Date].").`;

  const promptPayload = {
    submittedFlags: {
      hasSubmittedSecondParty: presence.hasSubmittedSecondParty,
      hasSubmittedPropertyTerms: presence.hasSubmittedPropertyTerms,
      hasSubmittedWitnesses: presence.hasSubmittedWitnesses,
    },
    ...(presence.hasSubmittedWitnesses ? { submittedWitnesses: presence.submittedWitnesses } : {}),
    ...(presence.confirmedDeclarations.length > 0 ? { confirmedDeclarations: presence.confirmedDeclarations } : {}),
    submittedOrderPayload: sanitizedInput,
  };

  const prompt = `Draft the complete, authentic Indian legal document in structured JSON using strictly the submitted data below:\n\n${JSON.stringify(promptPayload, null, 2)}`;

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
                description: 'One of: affidavit, noc, declaration, bilateral_agreement, deed',
              },
              includeSecondParty: { type: Type.BOOLEAN },
              includePropertySchedule: { type: Type.BOOLEAN },
              includeWitnesses: { type: Type.BOOLEAN },
              preambleText: { type: Type.STRING },
              recital: { type: Type.STRING },
              operativeHeading: { type: Type.STRING },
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
    const aiClauses = Array.isArray(parsed.clauses)
      ? parsed.clauses
          .filter((c: any) => c && (c.title || c.body))
          .map((c: any, idx: number) => ({
            id: `ai-clause-${idx + 1}`,
            title: String(c.title || `Clause ${idx + 1}`).trim(),
            body: String(c.body || '').trim(),
          }))
      : [];

    // Enforce deterministic presence rules so missing sections never leak back
    const finalIncludeWitnesses = presence.hasSubmittedWitnesses && parsed.includeWitnesses !== false;
    const finalIncludeSecondParty = presence.hasSubmittedSecondParty && parsed.includeSecondParty !== false;
    const finalIncludePropertySchedule = presence.hasSubmittedPropertyTerms && parsed.includePropertySchedule !== false;

    let closingText = typeof parsed.closingStatement === 'string' ? parsed.closingStatement.trim() : '';
    if (!finalIncludeWitnesses && /witness/i.test(closingText) && !/IN WITNESS WHEREOF/i.test(closingText)) {
      closingText = '';
    } else if (!finalIncludeWitnesses) {
      closingText = closingText.replace(/\s*in the presence of the following witnesses\s*:?/gi, '').trim();
    }

    const nextLegalData: Record<string, any> = {
      ...existingLegal,
      documentTitle: parsed.documentTitle || existingLegal.documentTitle || orderData.formName || 'Legal Document',
      statutoryArticle: parsed.statutoryArticle || existingLegal.statutoryArticle,
      instrumentStyle: parsed.instrumentStyle || existingLegal.instrumentStyle,
      preambleText: parsed.preambleText || existingLegal.preambleText,
      recital: parsed.recital !== undefined ? parsed.recital : existingLegal.recital,
      operativeHeading: parsed.operativeHeading || existingLegal.operativeHeading,
      verificationClause: parsed.verificationClause || existingLegal.verificationClause || '',
      closingStatement: closingText || existingLegal.closingStatement || '',
      keyParticulars: [], // Pure legal prose without redundant summary grids
      omittedSections: Array.isArray(parsed.omittedSections) ? parsed.omittedSections : existingLegal.omittedSections,
      formattingNotes: parsed.formattingNotes || existingLegal.formattingNotes,
      includeSecondParty: finalIncludeSecondParty,
      includePropertySchedule: finalIncludePropertySchedule,
      includeWitnesses: finalIncludeWitnesses,
      ...(finalIncludeWitnesses ? { witnesses: presence.submittedWitnesses } : { witnesses: [] }),
      clauses: aiClauses.length > 0 ? aiClauses : existingLegal.clauses,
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
