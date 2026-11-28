/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-Side Gemini Legal Format & Drafting Intelligence Service
 * Uses @google/genai (gemini-4-hydrogen) strictly with process.env.GEMINI_API_KEY
 * to read incoming Website A payloads, determine the exact Indian legal format,
 * decide what belongs vs what should be omitted, and generate complete structured
 * recitals, particulars, and statutory clauses without inventing user PII.
 */

import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_GEMINI_TIMEOUT_MS = 12000;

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

/**
 * Strips huge base64 binary strings so only meaningful form fields, party details,
 * checkboxes, and legal parameters are inspected by Gemini.
 */
function sanitizePayloadForAi(input: any, depth = 0): any {
  if (depth > 6) return '[Nested]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    if (input.startsWith('data:') && input.includes(';base64,')) {
      return `[Base64 Attachment: ${input.slice(5, input.indexOf(';'))}]`;
    }
    if (input.length > 1200) {
      return `${input.slice(0, 1200)}... [truncated]`;
    }
    return input;
  }
  if (Array.isArray(input)) {
    return input.slice(0, 40).map((item) => sanitizePayloadForAi(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      if (v === undefined || v === null || v === '') continue;
      if (['consentProof', 'consent_proof', 'proofOfDocument', 'proof_of_document', 'Proof of Document', 'encryptedPayload', 'signature'].includes(k)) continue;
      out[k] = sanitizePayloadForAi(v, depth + 1);
    }
    return out;
  }
  return input;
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

  // Skip registration-only orders unless explicitly forced
  const inferredCategory =
    orderData.category === 'registration' || (orderData.registrationData && !orderData.legalData)
      ? 'registration'
      : 'legal';
  if (inferredCategory === 'registration' && !options.forceRegenerate) {
    return { aiFormatted: false, orderData };
  }

  const sanitizedInput = sanitizePayloadForAi(orderData);
  const existingClauses = orderData.legalData?.clauses || orderData.clauses;
  const hasRichExistingClauses =
    Array.isArray(existingClauses) && existingClauses.length >= 4 && !options.forceRegenerate;

  const systemInstruction = `You are a Senior Indian Legal Draftsman and Stamp Act Specialist for DOC India / Quadtrix.
Your job is to inspect raw incoming form/order JSON sent from Website A and determine the EXACT Indian legal draft format required for that specific document type.

Rules:
1. NEVER fabricate or invent personal data (names, PAN, Aadhaar, phone numbers, addresses, rent, deposits, dates, or amounts). Only use values explicitly present in the incoming data.
2. Identify the exact legal document type (e.g., 11-Month Rental Agreement, Sublease Agreement, Partnership Deed, Landlord NOC for GST, Landlord NOC for Business, NDA, Freelancer Service Contract, Influencer Collaboration Agreement, Brand Sponsor Agreement, Contractor Copyright Transfer, Proprietorship Declaration, Founder Agreement, Vendor/Supplier Agreement, Affidavit, Equipment/Machinery Lease, Job Work Agreement, etc.) and cite the applicable Indian Statute & Stamp Act Article.
3. Determine WHAT BELONGS and WHAT MUST BE OMITTED for this exact legal format:
   - Unilateral Affidavits, Proprietorship Declarations, or Single-Party NOCs typically have NO Second Party lessee/rent deposit terms (set includeSecondParty = false unless a second party is genuinely part of the submitted contract, and set includePropertySchedule = false unless premises rent/lease terms were submitted).
   - Commercial contracts (NDA, Freelancer, Vendor, Partnership, Co-Founder, Sponsorship, Job Work) must include business-specific clauses (scope, consideration/equity/profit ratio, IP ownership, confidentiality, indemnity, termination, arbitration/jurisdiction) and omit residential tenancy boilerplate.
   - Rental/Sublease Agreements must accurately incorporate rent, security deposit, tenure, lock-in, notice period, utilities, maintenance, permitted occupants, POA/ownership proof, and ticked amenities/declarations.
4. Draft a formal legal recital ("WHEREAS..."), an appropriate operative heading (e.g. "NOW THIS AGREEMENT WITNESSETH AS UNDER:" or "I, THE ABOVE-NAMED DEPONENT, DO HEREBY SOLEMNLY AFFIRM AND DECLARE AS FOLLOWS:"), a concise keyParticulars schedule of the real submitted terms, and 6 to 9 clear, enforceable, numbered legal clauses tailored strictly to the submitted data.`;

  const prompt = `Analyze this incoming Website A order payload and generate the exact structured Indian legal draft format in JSON:\n\n${JSON.stringify(sanitizedInput, null, 2)}`;

  const timeoutMs = Math.max(1500, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  const overallDeadline = Date.now() + timeoutMs;
  let response: any = null;
  let usedModel = '';
  let lastError = '';

  for (const modelName of modelsToTry) {
    const remainingMs = overallDeadline - Date.now();
    if (remainingMs <= 400) {
      lastError = `Gemini legal drafting skipped/timed out after ${timeoutMs}ms budget`;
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
              documentTitle: {
                type: Type.STRING,
                description: 'Formal uppercase Indian legal document title (e.g. LEAVE AND LICENSE / 11-MONTH RENTAL AGREEMENT, PARTNERSHIP DEED, NON-DISCLOSURE AGREEMENT).',
              },
              statutoryArticle: {
                type: Type.STRING,
                description: 'Applicable Indian statute & Stamp Act article (e.g. Indian Contract Act, 1872 • Article 35 Tenancy Agreement).',
              },
              includeSecondParty: {
                type: Type.BOOLEAN,
                description: 'Whether a Second Party section belongs in this legal format.',
              },
              includePropertySchedule: {
                type: Type.BOOLEAN,
                description: 'Whether a Premises/Property Lease schedule belongs in this legal format.',
              },
              includeWitnesses: {
                type: Type.BOOLEAN,
                description: 'Whether witness attestation lines belong at the end of this legal format.',
              },
              recital: {
                type: Type.STRING,
                description: 'Formal WHEREAS recital paragraphs tailored strictly to the submitted parties, dates, property/business context, and purpose.',
              },
              operativeHeading: {
                type: Type.STRING,
                description: 'Operative transition heading before clauses (e.g. NOW THIS DEED WITNESSETH AS UNDER:).',
              },
              keyParticulars: {
                type: Type.ARRAY,
                description: 'Clean list of important format-specific particulars extracted from submitted fields (never invented).',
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
                description: 'Ordered legal clauses (6 to 9 clauses) specific to this document format and incorporating real submitted terms.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    body: { type: Type.STRING },
                  },
                  required: ['title', 'body'],
                },
              },
              omittedSections: {
                type: Type.ARRAY,
                description: 'Sections/concepts intentionally excluded because they do not belong to this legal format.',
                items: { type: Type.STRING },
              },
              formattingNotes: {
                type: Type.STRING,
                description: 'Brief explanation of how the document format was structured for this payload.',
              },
            },
            required: ['documentTitle', 'statutoryArticle', 'recital', 'clauses'],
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

    const aiParticulars = Array.isArray(parsed.keyParticulars)
      ? parsed.keyParticulars
          .filter((p: any) => p && p.label && p.value && !/^not provided|n\/a|none|null$/i.test(String(p.value).trim()))
          .map((p: any) => ({
            label: String(p.label).trim(),
            value: String(p.value).trim(),
          }))
      : [];

    const nextLegalData: Record<string, any> = {
      ...existingLegal,
      documentTitle: parsed.documentTitle || existingLegal.documentTitle || orderData.formName || 'Legal Agreement',
      statutoryArticle: parsed.statutoryArticle || existingLegal.statutoryArticle,
      recital: parsed.recital || existingLegal.recital,
      operativeHeading: parsed.operativeHeading || existingLegal.operativeHeading,
      keyParticulars: aiParticulars.length > 0 ? aiParticulars : existingLegal.keyParticulars,
      omittedSections: Array.isArray(parsed.omittedSections) ? parsed.omittedSections : existingLegal.omittedSections,
      formattingNotes: parsed.formattingNotes || existingLegal.formattingNotes,
      includeSecondParty: typeof parsed.includeSecondParty === 'boolean' ? parsed.includeSecondParty : undefined,
      includePropertySchedule: typeof parsed.includePropertySchedule === 'boolean' ? parsed.includePropertySchedule : undefined,
      includeWitnesses: typeof parsed.includeWitnesses === 'boolean' ? parsed.includeWitnesses : undefined,
      clauses: hasRichExistingClauses ? existingClauses : (aiClauses.length > 0 ? aiClauses : existingClauses),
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
