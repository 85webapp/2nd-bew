/**
 * Vercel Serverless Shared Module: _aiLegalDraft.js
 * Prefix `_` prevents Vercel from exposing this file as a public route.
 * Uses @google/genai (gemini-4-hydrogen) strictly with process.env.GEMINI_API_KEY
 * to inspect Website A payloads, determine exact Indian legal formatting,
 * decide what belongs vs what should be excluded, and structure clauses/recitals.
 */

import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_GEMINI_TIMEOUT_MS = 12000;

let cachedAiClient = null;
let cachedKey = '';

function getAiClient() {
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

function sanitizePayloadForAi(input, depth = 0) {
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
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (v === undefined || v === null || v === '') continue;
      if (['consentProof', 'consent_proof', 'proofOfDocument', 'proof_of_document', 'Proof of Document', 'encryptedPayload', 'signature'].includes(k)) continue;
      out[k] = sanitizePayloadForAi(v, depth + 1);
    }
    return out;
  }
  return input;
}

export async function structureLegalDraftWithGemini(orderData, options = {}) {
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

  const sanitizedInput = sanitizePayloadForAi(orderData);
  const existingClauses = orderData.legalData?.clauses || orderData.clauses;
  const hasRichExistingClauses =
    Array.isArray(existingClauses) && existingClauses.length >= 4 && !options.forceRegenerate;

  const systemInstruction = `You are a Senior Indian Legal Draftsman and Stamp Act Specialist for DOC India / Quadtrix.
Your job is to inspect raw incoming form/order JSON sent from Website A and determine the EXACT Indian legal draft format required for that specific document type.

Rules:
1. NEVER fabricate or invent personal data (names, PAN, Aadhaar, phone numbers, addresses, rent, deposits, dates, or amounts). Only use values explicitly present in the incoming data.
2. Identify the exact legal document type and cite the applicable Indian Statute & Stamp Act Article.
3. Determine WHAT BELONGS and WHAT MUST BE OMITTED for this exact legal format (for example, Affidavits/Declarations/Single-Party NOCs omit Second Party lessee terms unless present; Commercial/NDA/Freelancer/Partnership deeds include business/IP/profit-ratio/arbitration clauses and omit residential tenancy boilerplate; Rental/Sublease agreements include rent, deposit, lock-in, notice, utilities, occupants, and ticked amenities).
4. Draft a formal legal recital ("WHEREAS..."), an appropriate operative heading, a concise keyParticulars schedule of the real submitted terms, and 6 to 9 clear, enforceable, numbered legal clauses tailored strictly to the submitted data.`;

  const prompt = `Analyze this incoming Website A order payload and generate the exact structured Indian legal draft format in JSON:\n\n${JSON.stringify(sanitizedInput, null, 2)}`;

  const timeoutMs = Math.max(1500, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  const overallDeadline = Date.now() + timeoutMs;
  let response = null;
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
              documentTitle: { type: Type.STRING },
              statutoryArticle: { type: Type.STRING },
              includeSecondParty: { type: Type.BOOLEAN },
              includePropertySchedule: { type: Type.BOOLEAN },
              includeWitnesses: { type: Type.BOOLEAN },
              recital: { type: Type.STRING },
              operativeHeading: { type: Type.STRING },
              keyParticulars: {
                type: Type.ARRAY,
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
              omittedSections: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              formattingNotes: { type: Type.STRING },
            },
            required: ['documentTitle', 'statutoryArticle', 'recital', 'clauses'],
          },
        },
      });

      let timer;
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Gemini legal drafting timed out after ${remainingMs}ms`)), remainingMs);
      });

      response = await Promise.race([apiPromise, timeoutPromise]).finally(() => clearTimeout(timer));
      usedModel = modelName;
      break;
    } catch (err) {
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
          .filter((c) => c && (c.title || c.body))
          .map((c, idx) => ({
            id: `ai-clause-${idx + 1}`,
            title: String(c.title || `Clause ${idx + 1}`).trim(),
            body: String(c.body || '').trim(),
          }))
      : [];

    const aiParticulars = Array.isArray(parsed.keyParticulars)
      ? parsed.keyParticulars
          .filter((p) => p && p.label && p.value && !/^not provided|n\/a|none|null$/i.test(String(p.value).trim()))
          .map((p) => ({
            label: String(p.label).trim(),
            value: String(p.value).trim(),
          }))
      : [];

    const nextLegalData = {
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

    const enrichedOrderData = {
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
  } catch (parseErr) {
    return {
      aiFormatted: false,
      orderData,
      error: 'Failed to parse Gemini legal draft response: ' + (parseErr?.message || 'Invalid JSON'),
    };
  }
}
