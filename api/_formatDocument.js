/**
 * Single Source of Truth for POST /api/format-document
 * Used identically by BOTH:
 * - Vercel serverless function: /api/format-document.js
 * - Express dev/prod server: /server.ts
 *
 * Prefix `_` prevents Vercel from exposing this module as a public route.
 * - Strictly reads process.env.GEMINI_API_KEY (key 1), GEMINI_API_KEY_2 (key 2), and GEMINI_API_KEY_3 (key 3) on the server
 * - Uses @google/genai Interactions API (ai.interactions.create) with gemini-4-hydrogen
 * - Returns structured JSON: { success: true, source: "gemini", model, keyIndex, keysConfigured, attempts, payloadHash, formattedAt, header, partyBlocks, clauses, scheduleItems, executionBlocks }
 * - ZERO silent fallback: returns clear non-200 error codes with model name & keyIndex on any failure
 */

import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  maskSensitiveDataForAi,
  restorePlaceholdersInDocument,
  verifyRestoredDocumentData
} from './_piiMasker.js';

export const FORMAT_MODEL_NAME = 'gemini-4-hydrogen';
export const GEMINI_PROOFREAD_DEFAULT_MODEL = 'gemini-helium';
export const GROQ_DEFAULT_MODEL = 'llama-3.3-70b-versatile';

export function resolveGroqProofreadModel() {
  return (
    process.env.GROQ_PROOFREAD_MODEL ||
    process.env.GROQ_MODEL ||
    GROQ_DEFAULT_MODEL
  ).trim() || GROQ_DEFAULT_MODEL;
}

export function resolveGeminiProofreadModel() {
  // Intentionally decoupled from GEMINI_FORMAT_MODEL so proofreading stays on a
  // lightweight, stable model (default: gemini-helium) unless explicitly overridden.
  return (
    process.env.GEMINI_PROOFREAD_MODEL ||
    GEMINI_PROOFREAD_DEFAULT_MODEL
  ).trim() || GEMINI_PROOFREAD_DEFAULT_MODEL;
}

export function resolveGeminiFormatModel() {
  return (
    process.env.GEMINI_FORMAT_MODEL ||
    process.env.GEMINI_PROOFREAD_MODEL ||
    FORMAT_MODEL_NAME
  ).trim() || FORMAT_MODEL_NAME;
}

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const GROQ_TIMEOUT_MS = 15000;
const GROQ_MODELS_TIMEOUT_MS = 6000;
const GROQ_MODEL_CACHE_TTL_MS = 15 * 60 * 1000;
const GEMINI_PROOFREAD_TIMEOUT_MS = 20000;
const MAX_TOTAL_ATTEMPTS = 3;
const TOTAL_DEADLINE_MS = 45000;
const PER_ATTEMPT_TIMEOUT_MS = 12000;
const MIN_ATTEMPT_BUDGET_MS = 12000;
const RESPONSE_SAFETY_BUFFER_MS = 1500;
const MAX_PAYLOAD_BYTES = 250 * 1024;
const HASH_SCHEMA_VERSION = 2;

// Keyed by API key string in memory only; never logged or exposed in responses.
const cachedClients = new Map();

function resolveConfiguredGeminiKeys() {
  const candidates = [
    { keyIndex: 1, apiKey: (process.env.GEMINI_API_KEY || '').trim() },
    { keyIndex: 2, apiKey: (process.env.GEMINI_API_KEY_2 || '').trim() },
    { keyIndex: 3, apiKey: (process.env.GEMINI_API_KEY_3 || '').trim() }
  ];
  const seen = new Set();
  const configured = [];
  for (const entry of candidates) {
    if (!entry.apiKey || seen.has(entry.apiKey)) continue;
    seen.add(entry.apiKey);
    configured.push(entry);
  }
  return configured;
}

export function getConfiguredGeminiKeyCount() {
  return resolveConfiguredGeminiKeys().length;
}

function getGeminiClientForKey(apiKey) {
  let client = cachedClients.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
    cachedClients.set(apiKey, client);
  }
  return client;
}

/**
 * Intentionally narrow metadata key filter.
 * Only blocks unmistakable admin/checkout/internal chrome keys.
 * NEVER blocks genuine legal keys such as "Total Price", "Sale Price",
 * "Consideration", "IP Address" (cyber/NDA), or "Is Above 18" (competency).
 */
const BANNED_META_KEY_RE =
  /^(?:show\s*status(?:\s*box)?|submission\s*(?:kind|type|mode|overview)|total\s*(?:amount\s*)?payable\s*post[\s-]*delivery(?:\s*\(inr\))?|checkout\s*total|order\s*total\s*paid|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|witness\s*add[\s-]*on|with\s*witness\s*sign(?:\s*\([^)]*\))?|selected\s*plan|plan\s*selected|plan\s*(?:name|type|option)?|chosen\s*plan|pricing\s*plan|checkout\s*plan|billing\s*plan|order\s*plan|subscription\s*plan|notary\s*plan|delivery\s*(?:plan|mode|type)|signing\s*mode|service\s*(?:mode|type)|execution\s*mode|processing\s*mode|e[\s-]*sign\s*(?:mode|type|option)|digital\s*e[\s-]*sign|package\s*name|selected\s*package|consent\s*proof|user[\s-]*agent|record\s*hash|data\s*hash|for\s*hash|payload\s*hash|format\s*status|format\s*error|format\s*attempts|format\s*next\s*retry(?:\s*at)?|formatted\s*doc|formatted\s*at|proofread\s*meta|auto\s*corrected(?:\s*(?:count|items))?|remaining\s*mistakes|ai\s*value|original\s*value|fallback\s*used|model|provider|source|source\s*proof\s*of\s*identity|canonical\s*attachments|canonical\s*esign|esign\s*status|edit\s*history|edit\s*report|audit\s*log|party\s*blocks?|clauses\s*proof|schedule\s*items?|execution\s*blocks?|signature\s*verified|hmac(?:\s*(?:verified|signature))?|page\s*number|section\s*title)$/i;

const INDIVIDUAL_ENTITY_TYPE_RE =
  /^(?:individual|natural\s*person|person|self|single\s*individual|an?\s+individual)$/i;

function isIndividualEntityType(val) {
  const clean = stripOuterParens(String(val || '')).trim();
  return Boolean(clean && INDIVIDUAL_ENTITY_TYPE_RE.test(clean));
}

function isInternalTechLeakKey(label) {
  const s = String(label || '').trim();
  if (!s) return false;
  if (BANNED_META_KEY_RE.test(s)) return true;
  const nk = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^(?:formatteddoc|proofreadmeta|remainingmistakes|autocorrecteditems|canonicalattachments|canonicalesign|edithistory|editreport|auditlog|partyblocks?|executionblocks?|scheduleitems?|clausesproof|consentproof|proofofdocument)/.test(nk)) {
    return true;
  }
  if (/remainingmistakesitem\d*|autocorrecteditemsitem\d*|formatteddocsections|partyblockitem\d*|clausesitem\d*(?:number|title|body)$/.test(nk)) {
    return true;
  }
  if (/\bitem\s*\d+\s*(?:label|ai\s*value|original\s*value|field\s*key|auto\s*corrected|number)\s*$/i.test(s)) {
    return true;
  }
  return false;
}

/**
 * Narrow text leak filter — only matches unmistakable admin/checkout/platform leaks.
 * Does NOT match genuine commercial numbers like "₹49", "₹500", "Total Price: ₹25,000", etc.
 */
const BANNED_TEXT_RE =
  /total\s*(?:amount\s*)?payable\s*post[\s-]*delivery|with\s*witness\s*sign\s*\(\s*\+?\s*(?:₹|rs\.?|inr)|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|\bmandatory\s+yes\s*49\b|\bselected\s*plan\b|\bplan\s+is\s+100\s*%\s*online\b|\b100\s*%\s*online\s*\(\s*with\s*digital\s*e[\s-]*sign\s*\)|\bwith\s*digital\s*e[\s-]*sign\b|\b100\s*%\s*online\b|\bdigital\s*e[\s-]*sign\b|\b(?:physical|courier|express|doorstep)\s+delivery\s+plan\b|\bcheckout\s*total\b|\border\s*total\s*paid\b|\bsubmission\s*kind\s*:|\bshow\s*status\s*:|\+\s*(?:₹|rs\.?|inr)\s*49\s*(?:optional|add[\s-]*on)|admin\s*panel\s*legal\s*compliance|cotrix\s+tax\s*&?\s*compliance|platform\s+neutrality|important\s+legal\s+notice\s*&?\s*user\s+indemnity/i;

function collapseDuplicateParens(val) {
  let s = String(val || '');
  if (!s || !/\(\s*\(/.test(s)) return s;
  let prev = '';
  let guard = 0;
  while (s !== prev && guard < 8) {
    prev = s;
    guard += 1;
    s = s
      .replace(/\(\s*\(\s*([^()]+?)\s*\)\s*\)/g, '($1)')
      .replace(/\(\s*\(\s*([^()]*(?:\([^()]*\)[^()]*)*?)\s*\)\s*\)/g, '($1)');
  }
  return s;
}

function stripOuterParens(val) {
  let s = String(val || '').trim();
  if (!s) return '';
  let guard = 0;
  while (guard < 6 && s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth += 1;
      else if (s[i] === ')') depth -= 1;
      if (depth === 0 && i < s.length - 1) {
        wrapsAll = false;
        break;
      }
    }
    if (!wrapsAll) break;
    s = s.slice(1, -1).trim();
    guard += 1;
  }
  return collapseDuplicateParens(s).replace(/\s{2,}/g, ' ').trim();
}

/**
 * Strips ONLY explicit optional/add-on UI badges such as "(+₹49 Optional)",
 * "(+₹100 Add-on)", "+₹49 optional", or "With Witness Sign (+₹49 Optional)",
 * plus unmistakable checkout/plan text like "100% Online (With Digital E-Sign)".
 */
function stripAddOnBadges(s) {
  return collapseDuplicateParens(
    String(s || '')
      .replace(/\bwith\s*witness\s*sign\s*\(\s*\+?\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?[^)]*\)/gi, '')
      .replace(/\(\s*\+\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?\s*(?:optional|extra|add[\s-]*on)\s*\)/gi, '')
      .replace(/\s*\+\s*(?:₹|rs\.?|inr)\s*49\s*(?:optional|add[\s-]*on)\b/gi, '')
      .replace(/\bselected\s*plan\s*:\s*[^.\n]+\.?/gi, '')
      .replace(/\b100\s*%\s*online\s*\(\s*with\s*digital\s*e[\s-]*sign\s*\)/gi, '')
      .replace(/admin\s*panel\s*legal\s*compliance/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

function stripLeadingCurrencyFromAddr(s) {
  return String(s || '')
    .replace(/^(?:(?:₹|rs\.?|inr)\s*\d[\d,.]*(?:\s*\/-)?\s*[,;\-–—]+\s*)+/i, '')
    .trim();
}

function stableStringify(obj) {
  if (obj === null || obj === undefined) return 'null';
  if (typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(',')}]`;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function sanitizeInputForPrompt(raw) {
  const docType = stripAddOnBadges(String(raw.docType || '').trim());
  const parties = (Array.isArray(raw.parties) ? raw.parties : [])
    .filter((p) => p && typeof p === 'object')
    .map((p) => {
      const out = {};
      for (const [k, v] of Object.entries(p)) {
        if (v === undefined || v === null) continue;
        const val = k === 'address' ? stripLeadingCurrencyFromAddr(String(v).trim()) : String(v).trim();
        if (!val || BANNED_TEXT_RE.test(val)) continue;
        if (k === 'entityType' && isIndividualEntityType(val)) continue;
        out[k] = val;
      }
      return out;
    })
    .filter((p) => Object.keys(p).length > 0);

  const fields = (Array.isArray(raw.fields) ? raw.fields : [])
    .filter((f) => f && typeof f === 'object')
    .map((f) => ({
      ...(f.section ? { section: String(f.section).trim() } : {}),
      label: stripAddOnBadges(String(f.label || '').trim()),
      value: stripAddOnBadges(String(f.value || '').trim())
    }))
    .filter(
      (f) =>
        f.label &&
        f.value &&
        !isInternalTechLeakKey(f.label) &&
        !(/^entity\s*type$/i.test(f.label) && isIndividualEntityType(f.value)) &&
        !BANNED_TEXT_RE.test(`${f.label}: ${f.value}`)
    );

  const customNotes = (Array.isArray(raw.customNotes) ? raw.customNotes : [])
    .map((n) => stripAddOnBadges(String(n || '').trim()))
    .filter((n) => n && !BANNED_TEXT_RE.test(n));

  const witnesses = (Array.isArray(raw.witnesses) ? raw.witnesses : [])
    .filter((w) => w && typeof w === 'object')
    .map((w, idx) => {
      const out = { index: Number(w.index) || idx + 1 };
      for (const [k, v] of Object.entries(w)) {
        if (k === 'index' || v === undefined || v === null) continue;
        const val = k === 'address' ? stripLeadingCurrencyFromAddr(String(v).trim()) : String(v).trim();
        if (!val || BANNED_TEXT_RE.test(val)) continue;
        out[k] = val;
      }
      return out;
    })
    .filter((w) => Object.keys(w).length > 1);

  const metaIn = raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : {};
  const metadata = {};
  for (const [k, v] of Object.entries(metaIn)) {
    if (v === undefined || v === null || v === '') continue;
    if (isInternalTechLeakKey(k)) continue;
    if (typeof v === 'string' && BANNED_TEXT_RE.test(v)) continue;
    metadata[k] = v;
  }

  return { docType, parties, fields, customNotes, witnesses, metadata };
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    header: {
      type: 'object',
      properties: {
        documentTitle: { type: 'string', description: 'Formal uppercase Indian legal document title.' },
        documentCategory: {
          type: 'string',
          enum: ['agreement', 'affidavit', 'noc', 'sub-noc', 'declaration']
        },
        statutoryArticle: { type: 'string', description: 'Applicable Indian statute / stamp article, or empty string if none.' },
        jurisdictionLine: { type: 'string', description: 'Single clean line with State, stamp duty (ONLY if > 0 in input), and paid by.' },
        stampDutyAmount: { type: 'number', description: 'Exact positive stamp duty from input, or 0 if not provided. NEVER invent 500.' },
        stampDutyPaidBy: { type: 'string' },
        executionDate: { type: 'string', description: 'DD/MM/YYYY format.' },
        executionPlace: { type: 'string' },
        commencementDate: { type: 'string', description: 'DD/MM/YYYY format if distinct/provided, else empty string.' },
        tenure: { type: 'string' },
        preambleText: { type: 'string', description: 'Formal execution opening sentence. Distinguish execution date vs commencement date and tenure when provided.' },
        recitalText: { type: 'string', description: 'Formal WHEREAS recitals for agreements, or empty string for affidavits/NOCs.' },
        operativeHeading: { type: 'string', description: 'e.g., NOW THIS AGREEMENT WITNESSETH AS UNDER: / STATEMENT ON OATH: / CONDITIONS & CONFIRMATION OF NO OBJECTION:' }
      },
      required: [
        'documentTitle',
        'documentCategory',
        'statutoryArticle',
        'jurisdictionLine',
        'stampDutyAmount',
        'stampDutyPaidBy',
        'executionDate',
        'executionPlace',
        'commencementDate',
        'tenure',
        'preambleText',
        'recitalText',
        'operativeHeading'
      ]
    },
    partyBlocks: {
      type: 'array',
      description: 'ONLY parties present in the input (1 party for affidavits/NOCs/declarations, 2+ for bilateral agreements).',
      items: {
        type: 'object',
        properties: {
          roleLabel: { type: 'string', description: 'Consistent role label throughout document.' },
          shortRole: { type: 'string' },
          entityType: { type: 'string' },
          displayName: { type: 'string' },
          introductionParagraph: { type: 'string', description: 'Formal Indian legal party introduction paragraph with properly capitalized names and clean Indian address order.' }
        },
        required: ['roleLabel', 'shortRole', 'entityType', 'displayName', 'introductionParagraph']
      }
    },
    clauses: {
      type: 'array',
      description: 'Sequential numbered legal clauses in spotless formal Indian legal English. Zero double numbering.',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer' },
          title: { type: 'string', description: 'Concise Title Case heading without leading numbers.' },
          body: { type: 'string', description: 'Complete, grammatically flawless sentence-case legal clause text without leading numbers.' }
        },
        required: ['number', 'title', 'body']
      }
    },
    scheduleItems: {
      type: 'array',
      description: 'Concise schedule/annexure key-value items (premises, rent, deposit, total/sale price, furnishings, fixtures, boundaries, asset/IMEI, vehicle details, encumbrances, etc.). Omit duplicates & blank items.',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' }
        },
        required: ['label', 'value']
      }
    },
    executionBlocks: {
      type: 'object',
      properties: {
        verificationClause: { type: 'string', description: 'Mandatory for Affidavits/verified declarations; match paragraph count to exact clauses.length. Empty string for Agreements/NOCs.' },
        closingStatement: { type: 'string', description: 'Formal IN WITNESS WHEREOF / solemn affirmation closing. Mention witnesses ONLY if witnesses array is non-empty or explicitly opted in.' },
        signatories: {
          type: 'array',
          description: 'ONLY signatories for parties actually present in partyBlocks.',
          items: {
            type: 'object',
            properties: {
              roleLabel: { type: 'string' },
              displayName: { type: 'string' },
              subLabel: { type: 'string' }
            },
            required: ['roleLabel', 'displayName', 'subLabel']
          }
        },
        witnesses: {
          type: 'array',
          description: 'ONLY witnesses provided in input (or blank slots ONLY when metadata.includeWitnesses is true and not opted out). Include fatherName, address, phone, email, profession if provided.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              displayName: { type: 'string' },
              details: { type: 'string' }
            },
            required: ['label', 'displayName', 'details']
          }
        }
      },
      required: ['verificationClause', 'closingStatement', 'signatories', 'witnesses']
    }
  },
  required: ['header', 'partyBlocks', 'clauses', 'scheduleItems', 'executionBlocks']
};

const ADVOCATE_SYSTEM_INSTRUCTION = `You are a Senior Advocate & Conveyancing Counsel practicing in India. Draft a 100% court-ready, legally strong, A4-printable Indian legal instrument strictly from the decrypted JSON data provided.

NON-NEGOTIABLE LEGAL DRAFTING RULES:
1. DYNAMIC INSTRUMENT ADAPTATION (WORKS ACROSS ALL 27+ FORMS):
   - Identify the exact instrument type from docType/metadata:
     • Bilateral Agreements (Rent Agreement, 11th Month Rent Agreement, Lease, Leave & License, Used Phone/Laptop/Gadgets Sales Agreement, Old Bike/Vehicle Sale Agreement, Brand Sponsorship, Influencer Collaboration, Content Rights, Copyright Transfer, Freelancer & Client Service Contract, NDA, Founder & Co-Founder Agreement, Vendor & Supplier Agreement, Equipment & Machinery Lease).
     • Sworn Affidavits (Name Change, Address Proof Correction, Date of Birth Correction, Loss of Document, Gap Year, Anti-Ragging, Income, Unemployment, First Child, Single Girl Child, General Affidavit).
     • NOCs & Sub-NOCs (Landlord NOC for GST, Landlord NOC for Business, Sub-NOC / Tenant / Owner / Co-owner NOCs).
     • Declarations & Release Forms (Declaration Letter, Proprietorship Declaration Deed, Video/Audio Release Form, Old Vehicle Sale Declaration).
   - Build sections dynamically ONLY from present data:
     • 1 party (Affidavit, NOC, Sub-NOC, unilateral Declaration) -> ONLY 1 partyBlock & 1 signatory. NEVER invent a Second Party.
     • 2+ parties (Agreements) -> include each present party with exact legal identifiers (entityType, Authorized Signatory, designation, GSTIN, CIN, PAN, Aadhaar, relativeName, age/DOB, mobile, email, full address).
     • Witnesses -> Include executionBlocks.witnesses ONLY if witnesses were provided in input (including partial witnesses whose fullName is missing but fatherName/phone/email/address/profession IS present — label them "Witness 1", etc. without dropping them!) OR metadata.includeWitnesses is true and explicitlyWithoutWitnesses is NOT true. If no witnesses apply, executionBlocks.witnesses MUST be [] and closingStatement MUST NOT mention witnesses.

2. ZERO FABRICATION & EXACT DATA FIDELITY:
   - NEVER invent facts, addresses, stamp duty values (NEVER invent ₹500!), witness names, PAN/Aadhaar numbers, dates, or boundaries not present in the input.
   - Preserve EVERY provided date (formatted strictly as DD/MM/YYYY), amount, phone number, email address, PAN/Aadhaar/GSTIN/CIN/IMEI/registration/ID number, and boundary EXACTLY as supplied.
   - Distinguish Agreement/Execution Date from Tenancy/Agreement Commencement Date and Tenure clearly (e.g., "executed on 19/12/2026, with tenancy effective from 18/12/2026 for a tenure of 10 Months").

3. SPOTLESS ENGLISH GRAMMAR, CAPITALIZATION, PUNCTUATION & SPACING:
   - Write like a seasoned Indian High Court advocate: crisp, authoritative, unambiguous, legally enforceable prose.
   - Proper noun capitalization: capitalize personal names, father/husband names, places, institutions, and cities cleanly (e.g., "vignesh kumar" -> "Vignesh Kumar", "ankit" -> "Ankit", "mainpuri" -> "Mainpuri", "bnc college" -> "BNC College") WITHOUT altering the user's spelling.
   - Sentence case inside normal clause body text — NEVER capitalize random middle words. Use Title Case for clause titles.
   - Standard acronyms ALWAYS uppercase: PAN, PAN Card, Aadhaar, Aadhaar Card, GST, GSTIN, CIN, IMEI, DOB, PIN Code, IFSC, UPI, UTR, RTO, RC, NOC, NDA, ITR, FIR, NCR, LLP, OPC, MSME, FSSAI, EMI, KYC, TV, AC.
   - Clean punctuation & single spacing: space after every comma, colon, semicolon, and period; NO space before punctuation; NO double spaces; NO double numbering ("1. 1."); every clause body ends cleanly with a period.
   - Natural Indian address order: House/Flat/Street, Locality, City, State - PIN (e.g., "Mainpuri, Uttar Pradesh - 205001", NEVER "Uttar Pradesh, Mainpuri - 205001", NEVER duplicate state like "Delhi, Delhi" or "Uttar Pradesh (Uttar Pradesh)").
   - NEVER prepend currency values (like "₹100, ") to any address.

4. REWRITE RAW CUSTOM NOTES & FIX INFORMAL/BROKEN INPUTS:
   - Transform raw custom notes, typos, and Hinglish into formal legal clauses:
     • Furnishings typos: "Bad" -> "Bed", "Albari" -> "Almirah", "T.V" -> "TV".
     • Grammar/pluralization: "5 Day" -> "5 Days", "10 Month" -> "10 Months", "late Payment Fees applies" -> "late payment fees apply".
     • Informal rules (e.g., "Visite rull: No allowed relatives more visit in one day One day max visit 5 times.") -> formal Visitor Policy clause (e.g., "Visits by relatives or guests shall be regulated such that no more than five (5) visits occur in a single calendar day, without causing disturbance to neighbouring occupants.").
     • NEVER output raw form prompts or broken templates like "The who Will Pay — ...", "is specifically agreed and recorded as", "Purpose of Tenancy (Specific):", or robotic "Regarding [Field]..." sentences.
   - Place concise factual items (premises, rent, deposit, total/sale price, commencement, tenure, lock-in, notice, furnishings/fixtures, boundaries, device model/IMEI, vehicle RC/engine/chassis, encumbrances) in scheduleItems so the document reads cleanly and professionally.

5. CONSISTENT PARTY TERMINOLOGY:
   - Rent / Lease / Tenancy Agreement: use "LANDLORD / LESSOR" and "TENANT / LESSEE" consistently throughout every section. NEVER mix OWNER, LESSOR, LESSEE, and LICENSEE in the same document!
   - Leave and License Agreement (ONLY when docType explicitly says Leave and License): use "LICENSOR" and "LICENSEE" consistently.
   - Sale Agreement: use "SELLER" and "BUYER" (or "FIRST PARTY" / "SECOND PARTY") consistently.
   - NDA: use "DISCLOSING PARTY" and "RECEIVING PARTY".
   - Affidavit: use "DEPONENT".
   - NOC / Sub-NOC: use "OWNER / ISSUER" (or "ISSUER / NO-OBJECTION GRANTOR").
   - Declaration: use "DECLARANT".

6. STRICT ZERO-LEAK POLICY:
   - NEVER include admin headers ("CTC", "ADMIN PANEL LEGAL COMPLIANCE"), internal UI chrome, checkout billing totals ("Total Payable Post-Delivery (INR)"), witness add-on tags ("With Witness Sign (+₹49 Optional)", "Mandatory Yes 49+"), "Recommended Minimum State Stamp Duty", "submissionKind", "showStatus", internal IDs ("cot_har_..."), "Not Provided", "N/A", "TBD", "____", or platform indemnity / Platform Neutrality disclaimers anywhere in the output.
   - For Affidavits, executionBlocks.verificationClause MUST state "VERIFICATION: Verified at [City, State] on this [DD/MM/YYYY] that the contents of paragraphs 1 to [N]..." where [N] EXACTLY equals clauses.length.
   - PROTECTED DOUBLE-BRACKET PLACEHOLDERS: Every value wrapped in double square brackets like [[FIRST_PARTY_NAME]], [[SECOND_PARTY_NAME]], [[FIRST_PARTY_FATHER_HUSBAND_NAME]], [[FIRST_PARTY_DOB]], [[FIRST_PARTY_PHONE]], [[FIRST_PARTY_EMAIL]], [[FIRST_PARTY_ADDRESS]], [[FIRST_PARTY_AADHAAR]], [[FIRST_PARTY_PAN]], [[STAMP_DUTY_AMOUNT]], [[WITNESS_1_NAME]], etc. is a masked sensitive placeholder. Copy EVERY [[...]] token 100% VERBATIM in the exact grammatical position (do NOT modify, translate, rename, split, remove brackets from, or drop any [[...]] token).
   - Return ONLY valid JSON matching the requested schema.`;

export function validateAndSanitizeFormattedOutput(parsed, input) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Gemini returned a non-object JSON payload.' };
  }
  const h = parsed.header;
  if (!h || typeof h !== 'object' || !String(h.documentTitle || '').trim()) {
    return { ok: false, error: 'Gemini response is missing required header.documentTitle.' };
  }
  if (!Array.isArray(parsed.partyBlocks) || parsed.partyBlocks.length === 0) {
    return { ok: false, error: 'Gemini response is missing required partyBlocks.' };
  }
  if (!Array.isArray(parsed.clauses) || parsed.clauses.length === 0) {
    return { ok: false, error: 'Gemini response is missing required clauses.' };
  }
  if (!parsed.executionBlocks || typeof parsed.executionBlocks !== 'object') {
    return { ok: false, error: 'Gemini response is missing required executionBlocks.' };
  }

  const allowedCats = new Set(['agreement', 'affidavit', 'noc', 'sub-noc', 'declaration']);
  const rawCat = String(h.documentCategory || 'agreement').toLowerCase().trim();
  const documentCategory = allowedCats.has(rawCat) ? rawCat : 'agreement';

  const submittedStamp = Number(input.metadata?.stampDutyAmount || 0);
  const stampDutyAmount = submittedStamp > 0 ? submittedStamp : 0;

  const collapseDupWords = (s) => {
    let out = String(s || '');
    let prev = '';
    let guard = 0;
    while (out !== prev && guard < 4) {
      prev = out;
      guard += 1;
      out = out.replace(/\b([A-Za-z]{1,20})\s+\1\b/gi, '$1');
    }
    return out.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/([,;:])\1+/g, '$1').replace(/,\s*\./g, '.').trim();
  };
  const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sanitizeText = (s) => collapseDupWords(stripAddOnBadges(s));

  const droppedItems = [];
  const seenClauseNorms = new Set();
  const clauses = parsed.clauses
    .map((c) => ({
      title: sanitizeText(c?.title).replace(/^(?:clause\s*)?(?:\d+\s*[.):\-–—]+\s*)+/i, ''),
      body: sanitizeText(c?.body).replace(/^(?:clause\s*)?(?:\d+\s*[.):\-–—]+\s*)+/i, '')
    }))
    .filter((c) => {
      if (!c.body) return false;
      if (BANNED_META_KEY_RE.test(c.title) || BANNED_TEXT_RE.test(`${c.title} ${c.body}`)) {
        droppedItems.push({ kind: 'clause', title: c.title });
        return false;
      }
      const normBody = normKey(c.body);
      if (seenClauseNorms.has(normBody)) return false;
      seenClauseNorms.add(normBody);
      return true;
    })
    .map((c, idx) => ({
      number: idx + 1,
      title: c.title || `Clause ${idx + 1}`,
      body: /[.।?!]$/.test(c.body) ? c.body : `${c.body}.`
    }));

  if (clauses.length === 0) {
    return { ok: false, error: 'Gemini returned no valid legal clauses after safety filtering.' };
  }

  // Keep legally meaningful "Nil" / "None" (e.g. Encumbrances: Nil, Existing Disputes: None).
  // Only drop unmistakable placeholder strings.
  const EMPTY_PLACEHOLDER_RE = /^(?:not\s*(?:provided|applicable)|n\/?a|tbd|_+)$/i;

  const seenSchedulePairs = new Set();
  const scheduleItems = (Array.isArray(parsed.scheduleItems) ? parsed.scheduleItems : [])
    .map((it) => ({
      label: sanitizeText(it?.label),
      value: sanitizeText(it?.value)
    }))
    .filter((it) => {
      if (!it.label || !it.value || EMPTY_PLACEHOLDER_RE.test(it.value)) return false;
      if (
        isInternalTechLeakKey(it.label) ||
        (/^entity\s*type$/i.test(it.label) && isIndividualEntityType(it.value)) ||
        BANNED_TEXT_RE.test(`${it.label}: ${it.value}`)
      ) {
        droppedItems.push({ kind: 'scheduleItem', label: it.label });
        return false;
      }
      const pairKey = `${normKey(it.label)}::${normKey(it.value)}`;
      if (seenSchedulePairs.has(pairKey)) return false;
      seenSchedulePairs.add(pairKey);
      return true;
    });

  if (droppedItems.length > 0) {
    console.warn('[POST /api/format-document] Filtered leaked admin/checkout items:', droppedItems);
  }

  const seenPartyKeys = new Set();
  const partyBlocks = parsed.partyBlocks
    .map((p) => {
      const roleLabel = stripOuterParens(sanitizeText(p?.roleLabel || 'FIRST PARTY'));
      const shortRole = stripOuterParens(sanitizeText(p?.shortRole || roleLabel));
      let entityType = stripOuterParens(sanitizeText(p?.entityType));
      if (entityType && (isIndividualEntityType(entityType) || normKey(entityType) === normKey(roleLabel))) {
        entityType = '';
      }
      const displayName = collapseDuplicateParens(sanitizeText(p?.displayName));
      const introductionParagraph = collapseDuplicateParens(stripLeadingCurrencyFromAddr(sanitizeText(p?.introductionParagraph)));
      return { roleLabel, shortRole, entityType, displayName, introductionParagraph };
    })
    .filter((p) => {
      if (!p.displayName && !p.introductionParagraph) return false;
      const pk = `${normKey(p.roleLabel)}::${normKey(p.displayName)}`;
      if (p.displayName && seenPartyKeys.has(pk)) return false;
      seenPartyKeys.add(pk);
      return true;
    });

  if (partyBlocks.length === 0) {
    return { ok: false, error: 'Gemini returned empty partyBlocks after validation.' };
  }

  const execIn = parsed.executionBlocks;
  const seenSigKeys = new Set();
  const signatories = (Array.isArray(execIn.signatories) ? execIn.signatories : [])
    .map((s) => {
      const roleLabel = stripOuterParens(sanitizeText(s?.roleLabel));
      const displayName = sanitizeText(s?.displayName);
      let subLabel = stripOuterParens(sanitizeText(s?.subLabel));
      if (subLabel && (normKey(subLabel) === normKey(roleLabel) || normKey(subLabel) === normKey(displayName))) {
        subLabel = '';
      }
      return { roleLabel, displayName, subLabel };
    })
    .filter((s) => {
      if (!s.displayName && !s.roleLabel) return false;
      const sk = `${normKey(s.roleLabel)}::${normKey(s.displayName)}`;
      if (seenSigKeys.has(sk)) return false;
      seenSigKeys.add(sk);
      return true;
    });

  const shouldOmitWitnesses =
    input.witnesses.length === 0 &&
    (input.metadata?.explicitlyWithoutWitnesses === true || input.metadata?.includeWitnesses !== true);

  const witnesses = shouldOmitWitnesses
    ? []
    : (Array.isArray(execIn.witnesses) ? execIn.witnesses : [])
        .map((w, idx) => ({
          label: sanitizeText(w?.label || `Witness ${idx + 1}`),
          displayName: sanitizeText(w?.displayName || `Witness ${idx + 1}`),
          details: stripLeadingCurrencyFromAddr(sanitizeText(w?.details))
        }))
        .filter((w) => w.displayName || w.details);

  let closingStatement = sanitizeText(execIn.closingStatement);
  if (witnesses.length === 0) {
    closingStatement = closingStatement
      .replace(/,?\s*in\s+the\s+presence\s+of\s+the\s+(?:following\s+)?witnesses(?:\s+named\s+below)?/gi, '')
      .replace(/\s+([.,])/g, '$1')
      .trim();
  }

  let verificationClause = sanitizeText(execIn.verificationClause);
  if ((documentCategory === 'affidavit' || documentCategory === 'declaration') && verificationClause) {
    const n = clauses.length;
    verificationClause = verificationClause.replace(
      /\b(paragraphs?|paras?|clauses?)\s*(\d+)\s*(?:to|[-–—])\s*\d+\b/gi,
      (_m, word, startNum) => (n === 1 ? `${word.replace(/s$/i, '')} 1` : `${word} ${startNum} to ${n}`)
    );
  }

  return {
    ok: true,
    data: {
      header: {
        documentTitle: sanitizeText(h.documentTitle).toUpperCase(),
        documentCategory,
        statutoryArticle: sanitizeText(h.statutoryArticle),
        jurisdictionLine: sanitizeText(h.jurisdictionLine),
        stampDutyAmount,
        stampDutyPaidBy: sanitizeText(h.stampDutyPaidBy || input.metadata?.stampDutyPaidBy || ''),
        executionDate: sanitizeText(h.executionDate || input.metadata?.executionDate || ''),
        executionPlace: sanitizeText(h.executionPlace || input.metadata?.executionPlace || ''),
        commencementDate: sanitizeText(h.commencementDate || input.metadata?.commencementDate || ''),
        tenure: sanitizeText(h.tenure || input.metadata?.tenure || ''),
        preambleText: sanitizeText(h.preambleText),
        recitalText: sanitizeText(h.recitalText),
        operativeHeading: sanitizeText(h.operativeHeading)
      },
      partyBlocks,
      clauses,
      scheduleItems,
      executionBlocks: {
        verificationClause: documentCategory === 'affidavit' || documentCategory === 'declaration' ? verificationClause : '',
        closingStatement,
        signatories,
        witnesses
      }
    }
  };
}

const SERVER_RETRY_DELAYS_MS = [800, 1200]; // Fast bounded failover across keys (max 3 total attempts)

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err, modelName = GEMINI_PROOFREAD_DEFAULT_MODEL, envVar = 'GEMINI_PROOFREAD_MODEL', apiKeyToStrip = '') {
  const msg = redactSecrets(err?.message || 'Gemini API call failed.', apiKeyToStrip, 500);
  const errName = String(err?.name || '');
  const statusNum = Number(err?.status || err?.statusCode || 0);
  if (
    err?.code === 'TIMEOUT' ||
    err?.code === 'ETIMEDOUT' ||
    errName === 'AbortError' ||
    errName === 'TimeoutError' ||
    /timed?\s*out|aborted/i.test(msg)
  ) {
    return { httpStatus: 504, errorCode: 'TIMEOUT', retryable: true, error: msg };
  }
  if (statusNum === 503 || /UNAVAILABLE|overloaded|high demand|service unavailable/i.test(msg)) {
    return {
      httpStatus: 503,
      errorCode: 'SERVICE_OVERLOADED',
      retryable: true,
      error: `Gemini (${modelName}) overloaded / unavailable (HTTP ${statusNum || 503}). You can override ${envVar} (e.g. gemini-helium or gemini-3.5-flash-lite). Detail: ${msg}`
    };
  }
  if (statusNum === 429 || /RESOURCE_EXHAUSTED|quota|rate\s*limit/i.test(msg)) {
    return {
      httpStatus: 429,
      errorCode: 'RATE_LIMITED',
      retryable: true,
      error: `Gemini (${modelName}) rate limit / quota exceeded (HTTP ${statusNum || 429}): ${msg}`
    };
  }
  if (
    statusNum === 404 ||
    /MODEL_NOT_FOUND|model.*not found|decommissioned|no longer supported|does not exist|unknown model/i.test(msg)
  ) {
    return {
      httpStatus: 500,
      errorCode: 'MODEL_NOT_FOUND',
      configError: true,
      envVar,
      retryable: false,
      error: `Configuration error: Gemini model "${modelName}" is unavailable or deprecated. Update ${envVar} in server environment variables (e.g. gemini-helium or gemini-3.5-flash-lite).`
    };
  }
  if (statusNum === 401 || statusNum === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
    return {
      httpStatus: 500,
      errorCode: 'AUTH_ERROR',
      configError: true,
      envVar: 'GEMINI_API_KEY',
      retryable: false,
      error: `Configuration error: GEMINI_API_KEY rejected for model "${modelName}" (HTTP ${statusNum || 401}). Verify your API key.`
    };
  }
  if (statusNum === 400 || /INVALID_ARGUMENT/i.test(msg)) {
    return {
      httpStatus: 400,
      errorCode: 'BAD_REQUEST',
      retryable: false,
      error: `Gemini (${modelName}) rejected request (HTTP ${statusNum || 400}): ${msg}`
    };
  }
  const isNetworkTransient = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|network/i.test(msg) || statusNum === 502 || statusNum === 504;
  return {
    httpStatus: statusNum >= 400 && statusNum < 600 ? statusNum : 502,
    errorCode: 'UPSTREAM_ERROR',
    retryable: isNetworkTransient,
    error: `Gemini (${modelName}) upstream error${statusNum ? ` (HTTP ${statusNum})` : ''}: ${msg}`
  };
}

export async function formatLegalDocumentWithGemini(rawInput) {
  const formatModel = resolveGeminiFormatModel();
  const configuredKeys = resolveConfiguredGeminiKeys();
  if (configuredKeys.length === 0) {
    return {
      ok: false,
      httpStatus: 503,
      errorCode: 'MISSING_API_KEY',
      configError: true,
      envVar: 'GEMINI_API_KEY',
      model: formatModel,
      keyIndex: null,
      keysConfigured: 0,
      attempts: 0,
      retryable: false,
      error: 'No Gemini API key configured (expected GEMINI_API_KEY, and optional GEMINI_API_KEY_2 / GEMINI_API_KEY_3).'
    };
  }

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      model: formatModel,
      attempts: 0,
      retryable: false,
      error: 'Request body must be a JSON object containing decrypted form data.'
    };
  }

  const rawByteLen = Buffer.byteLength(JSON.stringify(rawInput), 'utf8');
  if (rawByteLen > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      httpStatus: 413,
      errorCode: 'PAYLOAD_TOO_LARGE',
      model: formatModel,
      attempts: 0,
      retryable: false,
      error: `Payload exceeds maximum supported size (${Math.round(MAX_PAYLOAD_BYTES / 1024)} KB).`
    };
  }

  const sanitized = sanitizeInputForPrompt(rawInput);
  if (!sanitized.docType && sanitized.parties.length === 0 && sanitized.fields.length === 0 && sanitized.customNotes.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      model: formatModel,
      attempts: 0,
      retryable: false,
      error: 'At least docType and non-empty parties, fields, or customNotes are required.'
    };
  }

  const payloadHash = crypto
    .createHash('sha256')
    .update(stableStringify({ v: HASH_SCHEMA_VERSION, ...sanitized }))
    .digest('hex')
    .slice(0, 32);

  const { maskedPayload, maskContext } = maskSensitiveDataForAi(sanitized);
  const userPrompt = `Format the following legal submission into a complete, error-free, court-ready Indian A4 legal document JSON payload. Keep EVERY double-bracket placeholder token [[...]] 100% verbatim in its exact place.\n\nMasked Submission Data:\n${JSON.stringify(maskedPayload, null, 2)}`;

  const maxAttempts = MAX_TOTAL_ATTEMPTS; // Strictly bounded: at most 3 attempts total across configured keys
  const deadlineAt = Date.now() + TOTAL_DEADLINE_MS;
  const quotaExhaustedKeyIndexes = new Set();
  let interaction = null;
  let attemptsUsed = 0;
  let keyCursor = 0;
  let lastKeyIndex = configuredKeys[0].keyIndex;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const activeKey = configuredKeys[keyCursor];
    lastKeyIndex = activeKey.keyIndex;
    const ai = getGeminiClientForKey(activeKey.apiKey);

    const remainingMs = deadlineAt - Date.now();
    // Never start an attempt without at least a full 12s budget (prevents starved ~4.9s calls).
    if (remainingMs < MIN_ATTEMPT_BUDGET_MS) {
      return {
        ok: false,
        httpStatus: 504,
        errorCode: 'TIMEOUT',
        model: formatModel,
        keyIndex: lastKeyIndex,
        keysConfigured: configuredKeys.length,
        attempts: attemptsUsed,
        retryable: true,
        error: `Gemini (${formatModel}) stopped failover before attempt ${attempt} (key ${lastKeyIndex}): only ${Math.max(0, remainingMs)}ms left (minimum ${MIN_ATTEMPT_BUDGET_MS}ms required). Saved for retry.`
      };
    }

    const attemptTimeoutMs = Math.min(PER_ATTEMPT_TIMEOUT_MS, Math.max(MIN_ATTEMPT_BUDGET_MS, remainingMs - RESPONSE_SAFETY_BUFFER_MS));
    attemptsUsed = attempt;
    let timer;
    try {
      // Disable SDK's hidden internal retries (default maxRetries: 4) so 429/503 fail over
      // cleanly across configured keys within our bounded timeout instead of stalling inside Key 1.
      const apiPromise = ai.interactions.create(
        {
          model: formatModel,
          input: userPrompt,
          system_instruction: ADVOCATE_SYSTEM_INSTRUCTION,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_SCHEMA
          }
        },
        {
          timeout_ms: attemptTimeoutMs,
          retries: { strategy: 'none' }
        }
      );
      // Prevent unhandled rejection if our outer safety timer settles before the SDK promise.
      apiPromise.catch(() => {});

      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`Gemini request (${formatModel}) timed out after ${attemptTimeoutMs}ms on attempt ${attempt} (key ${activeKey.keyIndex}).`);
          err.code = 'TIMEOUT';
          reject(err);
        }, attemptTimeoutMs + 500);
      });
      interaction = await Promise.race([apiPromise, timeoutPromise]);
      console.log('[POST /api/format-document] Success:', {
        attempt,
        maxAttempts,
        keyIndex: activeKey.keyIndex,
        keysConfigured: configuredKeys.length,
        attemptTimeoutMs,
        model: formatModel
      });
      break; // Succeeded!
    } catch (err) {
      const classified = classifyGeminiError(err, formatModel, 'GEMINI_FORMAT_MODEL');
      const isQuotaOrOverload = classified.httpStatus === 429 || classified.httpStatus === 503;
      const isNetworkOrTimeout = classified.httpStatus === 504 || classified.errorCode === 'TIMEOUT' || classified.retryable;
      const isRetryableError = isQuotaOrOverload || isNetworkOrTimeout;

      if (classified.httpStatus === 429) {
        quotaExhaustedKeyIndexes.add(activeKey.keyIndex);
      }

      // Select next configured key (preferring keys not already known to be quota-exhausted).
      let nextCursor = -1;
      if (configuredKeys.length > 1) {
        for (let offset = 1; offset < configuredKeys.length; offset++) {
          const candidateIdx = (keyCursor + offset) % configuredKeys.length;
          if (!quotaExhaustedKeyIndexes.has(configuredKeys[candidateIdx].keyIndex)) {
            nextCursor = candidateIdx;
            break;
          }
        }
      } else if (!quotaExhaustedKeyIndexes.has(activeKey.keyIndex) || attempt === 1) {
        // Single key mode: allow bounded transient retry (max 3 total attempts)
        nextCursor = 0;
      }

      const retryDelayMs = SERVER_RETRY_DELAYS_MS[attempt - 1] ?? 0;
      const remainingAfterErrorMs = Math.max(0, deadlineAt - Date.now());
      const budgetLeftAfterWait = remainingAfterErrorMs - retryDelayMs;
      const canRetryWithinBudget = budgetLeftAfterWait >= (MIN_ATTEMPT_BUDGET_MS + RESPONSE_SAFETY_BUFFER_MS);
      const shouldRetry =
        attempt < maxAttempts &&
        nextCursor !== -1 &&
        canRetryWithinBudget &&
        isRetryableError;

      console.warn('[POST /api/format-document] Attempt failed:', {
        attempt,
        maxAttempts,
        keyIndex: activeKey.keyIndex,
        nextKeyIndex: shouldRetry ? configuredKeys[nextCursor].keyIndex : null,
        keysConfigured: configuredKeys.length,
        attemptTimeoutMs,
        remainingMs: remainingAfterErrorMs,
        budgetLeftAfterWait: Math.max(0, budgetLeftAfterWait),
        willRetry: shouldRetry,
        model: formatModel,
        httpStatus: classified.httpStatus,
        errorCode: classified.errorCode,
        ...(classified.configError ? { configError: true, envVar: classified.envVar } : {}),
        error: classified.error
      });

      if (!shouldRetry) {
        return {
          ok: false,
          httpStatus: classified.httpStatus,
          errorCode: classified.errorCode,
          ...(classified.configError ? { configError: true, envVar: classified.envVar } : {}),
          model: formatModel,
          keyIndex: activeKey.keyIndex,
          keysConfigured: configuredKeys.length,
          attempts: attemptsUsed,
          retryable: isRetryableError,
          error: classified.error
        };
      }

      keyCursor = nextCursor;
      await sleep(retryDelayMs);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const rawText = String(interaction?.output_text ?? '').trim();
  if (!rawText) {
    return {
      ok: false,
      httpStatus: 502,
      errorCode: 'INVALID_AI_RESPONSE',
      model: formatModel,
      keyIndex: lastKeyIndex,
      keysConfigured: configuredKeys.length,
      attempts: attemptsUsed,
      retryable: true,
      error: `Gemini (${formatModel}) returned an empty response body.`
    };
  }

  let parsed;
  try {
    const jsonCandidate = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    parsed = JSON.parse(jsonCandidate);
  } catch (parseErr) {
    return {
      ok: false,
      httpStatus: 502,
      errorCode: 'INVALID_AI_RESPONSE',
      model: formatModel,
      keyIndex: lastKeyIndex,
      keysConfigured: configuredKeys.length,
      attempts: attemptsUsed,
      retryable: true,
      error: `Gemini (${formatModel}) returned invalid JSON: ${parseErr?.message || 'parse error'}`
    };
  }

  const validated = validateAndSanitizeFormattedOutput(parsed, sanitized);
  if (!validated.ok) {
    return {
      ok: false,
      httpStatus: 502,
      errorCode: 'INVALID_AI_RESPONSE',
      model: formatModel,
      keyIndex: lastKeyIndex,
      keysConfigured: configuredKeys.length,
      attempts: attemptsUsed,
      retryable: true,
      error: validated.error
    };
  }

  const { restoredDoc, leftoverTokens } = restorePlaceholdersInDocument(validated.data, maskContext, sanitized);
  const dataVerification = verifyRestoredDocumentData(sanitized, restoredDoc, maskContext, leftoverTokens);

  return {
    ok: true,
    httpStatus: 200,
    data: {
      success: true,
      source: 'gemini',
      model: formatModel,
      keyIndex: lastKeyIndex,
      keysConfigured: configuredKeys.length,
      attempts: attemptsUsed,
      payloadHash,
      formattedAt: new Date().toISOString(),
      maskedTokenCount: maskContext.tokenCount,
      dataVerification,
      ...restoredDoc
    }
  };
}

const PROOFREAD_SYSTEM_INSTRUCTION = `Role: Strict Indian legal copy-editor & conveyancing counsel. Do NOT rewrite structure, headings, layout, or clauses.

STRICT COPY-EDITING RULES:
1. PROTECTED FACTS — NEVER CHANGE, DROP, OR INVENT:
   - Keep ALL person names, middle names, surnames, father/husband names, dates of birth, mobile numbers, email addresses, PAN numbers, Aadhaar numbers, GSTIN/CIN, flat/house numbers, street/road names, landmarks, cities, states, PIN codes, dates (DD/MM/YYYY), rent/deposit/sale amounts, stamp duty values, stamp duty paid by, witness names/details, IDs, IMEI/RC/chassis numbers, and boundaries 100% UNCHANGED (exact spelling & digits).
   - Never invent missing facts, stamp duty amounts (never invent ₹500), second parties, or witnesses.
2. ALLOWED IMPROVEMENTS ONLY:
   - Fix spelling/typos on GENERAL prose and common item/property words (e.g., "Almara"/"Almari" -> "Almirah", "Bad" -> "Bed", "T.V" -> "TV", "5 Day" -> "5 Days", "10 Month" -> "10 Months").
   - Fix English grammar, capitalization (proper nouns, Title Case headings, sentence-case body, standard acronyms like PAN/GST/NOC/NDA/IMEI/RC), conjunctions, punctuation, spacing, double brackets (e.g., "((THE DEPONENT))" -> "(THE DEPONENT)"), and obvious repeated words.
   - Polish informal/broken user clauses & Hinglish terms/conditions into formal, clean Indian legal English while keeping every underlying fact/number/name intact.
   - Remove accidental internal UI/billing/checkout text (Selected Plan, 100% Online, With Digital E-Sign, Delivery Plan, Total Price, Total Payable Post-Delivery, +₹49 Optional, Submission Kind, Show Status, Document Category, State / Union Territory Selected, Type of Document, Mandatory, Optional, internal IDs, platform indemnity text).
3. DYNAMIC STRUCTURE:
   - Build partyBlocks & signatories strictly for the parties present in the input (1 party for affidavits/NOCs/declarations, 2+ for bilateral agreements).
   - Use consistent party terminology (LANDLORD/LESSOR & TENANT/LESSEE for rent/lease, LICENSOR & LICENSEE for leave & license, SELLER & BUYER for sale, DEPONENT for affidavit, OWNER/ISSUER for NOC, DECLARANT for declaration).
4. PROTECTED DOUBLE-BRACKET PLACEHOLDERS (CRITICAL):
   - Every value wrapped in double square brackets like [[FIRST_PARTY_NAME]], [[SECOND_PARTY_NAME]], [[FIRST_PARTY_FATHER_HUSBAND_NAME]], [[FIRST_PARTY_DOB]], [[FIRST_PARTY_PHONE]], [[FIRST_PARTY_EMAIL]], [[FIRST_PARTY_ADDRESS]], [[FIRST_PARTY_AADHAAR]], [[FIRST_PARTY_PAN]], [[STAMP_DUTY_AMOUNT]], [[WITNESS_1_NAME]], etc. is a masked placeholder for sensitive client data.
   - Keep EVERY [[...]] token 100% VERBATIM in its exact right place — NEVER remove its double brackets, NEVER change or translate text inside [[...]], and NEVER invent replacement names/numbers/addresses.
   - Return ONLY valid JSON matching the exact required schema.`;

const GROQ_JSON_SHAPE_GUIDE = `

REQUIRED JSON OUTPUT SHAPE (return ONLY this JSON object, no markdown fences, no commentary):
{
  "header": {
    "documentTitle": "string (uppercase legal title)",
    "documentCategory": "agreement" | "affidavit" | "noc" | "sub-noc" | "declaration",
    "statutoryArticle": "string (or empty string)",
    "jurisdictionLine": "string",
    "stampDutyAmount": number (exact positive input value or 0),
    "stampDutyPaidBy": "string",
    "executionDate": "DD/MM/YYYY",
    "executionPlace": "string",
    "commencementDate": "string (or empty string)",
    "tenure": "string (or empty string)",
    "preambleText": "string",
    "recitalText": "string (empty for affidavits/NOCs)",
    "operativeHeading": "string"
  },
  "partyBlocks": [
    { "roleLabel": "string", "shortRole": "string", "entityType": "string", "displayName": "string", "introductionParagraph": "string" }
  ],
  "clauses": [
    { "number": 1, "title": "string (Title Case, no number prefix)", "body": "string (clean sentence-case prose, no number prefix, ends with period)" }
  ],
  "scheduleItems": [
    { "label": "string", "value": "string" }
  ],
  "executionBlocks": {
    "verificationClause": "string (mandatory for affidavits/declarations, exact clause count; empty for agreements/NOCs)",
    "closingStatement": "string",
    "signatories": [ { "roleLabel": "string", "displayName": "string", "subLabel": "string" } ],
    "witnesses": [ { "label": "string", "displayName": "string", "details": "string" } ]
  }
}`;

function redactSecrets(msg, apiKeyToStrip = '', maxLen = 400) {
  let out = String(msg || '');
  const rawKey = String(apiKeyToStrip || '').trim();
  if (rawKey.length >= 6) {
    out = out.split(rawKey).join('[REDACTED_KEY]');
  }
  return out
    .replace(/\bgsk_[A-Za-z0-9_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/\bAIza[A-Za-z0-9_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer [REDACTED]')
    .slice(0, maxLen);
}

// Per-API-key-hash cache for auto-discovered working Groq model on warm instances.
// Never stores raw API keys. Keyed by `${keyHash}:${requestedModel}`.
const groqResolvedModelCache = new Map();

function hashGroqKeyScope(apiKey, requestedModel) {
  const keyHash = crypto.createHash('sha256').update(String(apiKey || '')).digest('hex').slice(0, 16);
  return `${keyHash}:${requestedModel}`;
}

const NON_CHAT_GROQ_MODEL_RE =
  /(?:whisper|tts|stt|transcrib|playai|orpheus|guard|safeguard|embed|rerank|moderat|audio|speech|voice|bark|image|flux|sdxl|dall-?e)/i;

function scoreGroqChatModel(modelObj) {
  const id = String(modelObj?.id || '').toLowerCase();
  let score = 0;
  if (/llama-3\.3/.test(id)) score += 100;
  else if (/llama-4/.test(id)) score += 95;
  else if (/llama-3\.1/.test(id)) score += 90;
  else if (/openai\/gpt-oss/.test(id)) score += 85;
  else if (/qwen/.test(id)) score += 80;
  else if (/deepseek/.test(id)) score += 72;
  else if (/gemma/.test(id)) score += 68;
  else if (/mixtral/.test(id)) score += 65;
  else if (/kimi|moonshot/.test(id)) score += 62;
  else if (/llama/.test(id)) score += 55;
  else score += 30;

  if (/versatile|instruct|120b|70b|32b/.test(id)) score += 12;
  else if (/instant|20b|8b|17b/.test(id)) score += 8;

  if (/compound|tool-use|specdec|preview|allam/.test(id)) score -= 25;
  return score;
}

export async function fetchAvailableGroqChatModels(apiKey, excludedModels = new Set()) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, GROQ_MODELS_TIMEOUT_MS);

  try {
    const resp = await fetch(GROQ_MODELS_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      signal: controller.signal
    });
    const rawBodyText = await resp.text().catch(() => '');
    const safeRawBody = redactSecrets(rawBodyText, apiKey, 800);

    if (!resp.ok) {
      console.error('[POST /api/proofread] Groq GET /models failed:', {
        rawStatus: resp.status,
        rawBody: safeRawBody
      });
      return {
        ok: false,
        rawStatus: resp.status,
        rawBody: safeRawBody,
        allModels: [],
        chatModels: [],
        pickedModel: null,
        error: `GET /openai/v1/models returned HTTP ${resp.status}: ${safeRawBody || 'empty body'}`
      };
    }

    let payload = null;
    try {
      payload = JSON.parse(rawBodyText);
    } catch (parseErr) {
      console.error('[POST /api/proofread] Groq GET /models returned non-JSON:', {
        rawStatus: resp.status,
        rawBody: safeRawBody
      });
      return {
        ok: false,
        rawStatus: resp.status,
        rawBody: safeRawBody,
        allModels: [],
        chatModels: [],
        pickedModel: null,
        error: `GET /openai/v1/models returned non-JSON: ${redactSecrets(parseErr?.message, apiKey)}`
      };
    }

    const entries = Array.isArray(payload?.data) ? payload.data : [];
    const allModels = entries
      .map((m) => String(m?.id || '').trim())
      .filter(Boolean);

    const eligible = entries
      .filter((m) => {
        const id = String(m?.id || '').trim();
        if (!id) return false;
        if (m?.active === false) return false;
        if (NON_CHAT_GROQ_MODEL_RE.test(id)) return false;
        return true;
      })
      .sort((a, b) => {
        const scoreDiff = scoreGroqChatModel(b) - scoreGroqChatModel(a);
        if (scoreDiff !== 0) return scoreDiff;
        const createdDiff = Number(b?.created || 0) - Number(a?.created || 0);
        if (createdDiff !== 0) return createdDiff;
        return String(a?.id || '').localeCompare(String(b?.id || ''));
      });

    const chatModels = eligible.map((m) => String(m.id).trim());
    const pickedModel = chatModels.find((id) => !excludedModels.has(id)) || null;

    console.log('[POST /api/proofread] Groq GET /models ok:', {
      rawStatus: resp.status,
      totalModels: allModels.length,
      chatModelsCount: chatModels.length,
      chatModels: chatModels.slice(0, 20),
      pickedModel
    });

    return {
      ok: true,
      rawStatus: resp.status,
      rawBody: '',
      allModels,
      chatModels,
      pickedModel,
      error: null
    };
  } catch (err) {
    const errMsg = redactSecrets(err?.message || 'Failed to fetch Groq models', apiKey, 400);
    console.error('[POST /api/proofread] Groq GET /models exception:', { error: errMsg });
    return {
      ok: false,
      rawStatus: 0,
      rawBody: '',
      allModels: [],
      chatModels: [],
      pickedModel: null,
      error: errMsg
    };
  } finally {
    clearTimeout(timer);
  }
}

function classifyGroqError(err, statusNum = 0, modelName = GROQ_DEFAULT_MODEL, meta = {}) {
  const apiKeyToStrip = meta.apiKey || '';
  const msg = redactSecrets(err?.message || 'Groq API call failed.', apiKeyToStrip, 500);
  const rawErrorCode = String(meta.errorCode || '').trim();
  const rawErrorType = String(meta.errorType || '').trim();
  const errName = String(err?.name || '');
  const code = Number(statusNum || err?.status || err?.statusCode || 0);
  if (
    err?.code === 'TIMEOUT' ||
    err?.code === 'ETIMEDOUT' ||
    errName === 'AbortError' ||
    errName === 'TimeoutError' ||
    /timed?\s*out|aborted/i.test(msg)
  ) {
    return { httpStatus: 504, errorCode: 'TIMEOUT', retryable: true, error: `Groq (${modelName}) timed out: ${msg}` };
  }
  if (code === 503 || /unavailable|overloaded|service unavailable/i.test(msg)) {
    return { httpStatus: 503, errorCode: 'SERVICE_OVERLOADED', retryable: true, error: `Groq (${modelName}) unavailable (HTTP ${code || 503}): ${msg}` };
  }
  if (code === 429 || /rate\s*limit|quota|tokens?\s*per\s*minute/i.test(msg)) {
    return { httpStatus: 429, errorCode: 'RATE_LIMITED', retryable: true, error: `Groq (${modelName}) rate limit exceeded (HTTP ${code || 429}): ${msg}` };
  }
  if (code === 401 || code === 403 || /invalid\s*api\s*key|unauthorized/i.test(msg)) {
    return {
      httpStatus: 500,
      errorCode: 'AUTH_ERROR',
      configError: true,
      envVar: 'GROQ_API_KEY',
      retryable: false,
      error: `Configuration error: GROQ_API_KEY rejected (HTTP ${code || 401}). Verify your API key.`
    };
  }
  if (
    code === 404 ||
    /^(?:model_not_found|model_decommissioned)$/i.test(rawErrorCode) ||
    /model_not_found|model_decommissioned|decommissioned|no longer supported|model[^.\n]*(?:does not exist|not found|do not have access)|does not exist or you do not have access/i.test(msg)
  ) {
    return {
      httpStatus: 500,
      errorCode: 'MODEL_NOT_FOUND',
      configError: true,
      envVar: 'GROQ_PROOFREAD_MODEL',
      retryable: false,
      error: `Configuration error: Groq model "${modelName}" is unavailable or decommissioned (HTTP ${code || 404}${rawErrorCode ? `/${rawErrorCode}` : ''}${rawErrorType ? ` ${rawErrorType}` : ''}). ${msg}`
    };
  }
  const isNetwork = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|network/i.test(msg) || code === 502 || code === 504;
  return {
    httpStatus: code >= 400 && code < 600 ? code : 502,
    errorCode: 'UPSTREAM_ERROR',
    retryable: isNetwork || code >= 500,
    error: `Groq (${modelName}) upstream error${code ? ` (HTTP ${code})` : ''}: ${msg}`
  };
}

function parseJsonResponseText(rawText) {
  let cleaned = String(rawText || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      return JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    }
    throw firstErr;
  }
}

async function executeGroqChatCompletion(apiKey, modelName, userPrompt, sanitized) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, GROQ_TIMEOUT_MS);

  try {
    const resp = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${PROOFREAD_SYSTEM_INSTRUCTION}${GROQ_JSON_SHAPE_GUIDE}`
          },
          {
            role: 'user',
            content: userPrompt
          }
        ]
      }),
      signal: controller.signal
    });

    if (!resp.ok) {
      const rawBodyText = await resp.text().catch(() => '');
      const safeRawBody = redactSecrets(rawBodyText, apiKey, 800);
      let errDetail = '';
      let errorType = '';
      let errorCode = '';
      try {
        const errJson = JSON.parse(rawBodyText);
        errDetail = errJson?.error?.message || errJson?.message || '';
        errorType = errJson?.error?.type || '';
        errorCode = errJson?.error?.code || '';
      } catch {
        errDetail = safeRawBody;
      }

      // Always log exact raw HTTP status and redacted response body (never the API key).
      console.error('[POST /api/proofread] Groq HTTP error:', {
        model: modelName,
        rawStatus: resp.status,
        errorType: errorType || undefined,
        errorCode: errorCode || undefined,
        rawBody: safeRawBody || '(empty body)'
      });

      const classified = classifyGroqError(
        new Error(errDetail || safeRawBody || `HTTP ${resp.status}`),
        resp.status,
        modelName,
        { apiKey, errorCode, errorType }
      );
      return {
        ok: false,
        provider: 'groq',
        model: modelName,
        rawHttpStatus: resp.status,
        ...(errorType ? { rawErrorType: redactSecrets(errorType, apiKey, 100) } : {}),
        ...(errorCode ? { rawErrorCode: redactSecrets(errorCode, apiKey, 100) } : {}),
        rawErrorBody: safeRawBody,
        ...classified
      };
    }

    let payload;
    try {
      payload = await resp.json();
    } catch (jsonErr) {
      return {
        ok: false,
        provider: 'groq',
        model: modelName,
        rawHttpStatus: resp.status,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: `Groq (${modelName}) returned non-JSON HTTP response: ${redactSecrets(jsonErr?.message, apiKey)}`
      };
    }

    const rawText = String(payload?.choices?.[0]?.message?.content ?? '').trim();
    if (!rawText) {
      return {
        ok: false,
        provider: 'groq',
        model: modelName,
        rawHttpStatus: resp.status,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: `Groq (${modelName}) returned an empty proofread response.`
      };
    }

    let parsed;
    try {
      parsed = parseJsonResponseText(rawText);
    } catch (parseErr) {
      return {
        ok: false,
        provider: 'groq',
        model: modelName,
        rawHttpStatus: resp.status,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: `Groq (${modelName}) returned invalid JSON: ${redactSecrets(parseErr?.message, apiKey)}`
      };
    }

    const validated = validateAndSanitizeFormattedOutput(parsed, sanitized);
    if (!validated.ok) {
      return {
        ok: false,
        provider: 'groq',
        model: modelName,
        rawHttpStatus: resp.status,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: redactSecrets(validated.error.replace(/Gemini/g, 'Groq'), apiKey)
      };
    }

    return { ok: true, provider: 'groq', model: modelName, data: validated.data };
  } catch (err) {
    const classified = classifyGroqError(err, 0, modelName, { apiKey });
    return { ok: false, provider: 'groq', model: modelName, ...classified };
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqProofread(apiKey, userPrompt, sanitized) {
  const requestedModel = resolveGroqProofreadModel();
  const cacheKey = hashGroqKeyScope(apiKey, requestedModel);
  const cachedEntry = groqResolvedModelCache.get(cacheKey);
  const activeCachedModel =
    cachedEntry && cachedEntry.expiresAt > Date.now() ? cachedEntry.model : null;
  const initialModel = activeCachedModel || requestedModel;

  const firstRes = await executeGroqChatCompletion(apiKey, initialModel, userPrompt, sanitized);
  if (firstRes.ok) {
    if (activeCachedModel && activeCachedModel !== requestedModel) {
      return {
        ...firstRes,
        requestedModel,
        autoSelectedModel: true,
        availableGroqModels: cachedEntry?.availableModels || undefined
      };
    }
    return firstRes;
  }

  if (firstRes.errorCode !== 'MODEL_NOT_FOUND') {
    return { ...firstRes, requestedModel };
  }

  // Invalidate any stale auto-selected model before querying /openai/v1/models.
  groqResolvedModelCache.delete(cacheKey);

  const excluded = new Set([initialModel, requestedModel]);
  const modelsInfo = await fetchAvailableGroqChatModels(apiKey, excluded);
  const availableList = modelsInfo.chatModels.slice(0, 20);

  if (!modelsInfo.ok || !modelsInfo.pickedModel) {
    const listHint =
      availableList.length > 0
        ? ` Available chat models on this Groq account: ${availableList.join(', ')}.`
        : modelsInfo.error
          ? ` Could not list Groq models (${modelsInfo.error}).`
          : ' No active chat-capable models were returned by GET /openai/v1/models for this GROQ_API_KEY.';
    return {
      ...firstRes,
      requestedModel,
      modelsFetchStatus: modelsInfo.rawStatus,
      ...(availableList.length > 0 ? { availableGroqModels: availableList } : {}),
      error: `${firstRes.error}${listHint}`
    };
  }

  const pickedModel = modelsInfo.pickedModel;
  console.warn('[POST /api/proofread] Auto-retrying Groq with live available model from /openai/v1/models:', {
    requestedModel,
    initialModel,
    pickedModel,
    availableCount: modelsInfo.chatModels.length
  });

  const retryRes = await executeGroqChatCompletion(apiKey, pickedModel, userPrompt, sanitized);
  if (retryRes.ok) {
    groqResolvedModelCache.set(cacheKey, {
      model: pickedModel,
      availableModels: availableList,
      expiresAt: Date.now() + GROQ_MODEL_CACHE_TTL_MS
    });
    return {
      ...retryRes,
      requestedModel,
      autoSelectedModel: true,
      availableGroqModels: availableList
    };
  }

  const listHint =
    availableList.length > 0
      ? ` Available chat models on this Groq account: ${availableList.join(', ')}.`
      : '';
  return {
    ...retryRes,
    requestedModel,
    autoSelectedModel: true,
    modelsFetchStatus: modelsInfo.rawStatus,
    ...(availableList.length > 0 ? { availableGroqModels: availableList } : {}),
    error: `Requested "${requestedModel}" failed (HTTP ${firstRes.rawHttpStatus || firstRes.httpStatus}); auto-selected "${pickedModel}" also failed: ${retryRes.error}${listHint}`
  };
}

async function callGeminiProofread(apiKey, userPrompt, sanitized) {
  const modelName = resolveGeminiProofreadModel();
  const ai = getGeminiClientForKey(apiKey);
  const supportsThinkingLevel = /^gemini-(?:helium|4-|3\.5-flash-lite)/i.test(modelName);
  let timer;
  try {
    const apiPromise = ai.interactions.create(
      {
        model: modelName,
        input: userPrompt,
        system_instruction: PROOFREAD_SYSTEM_INSTRUCTION,
        ...(supportsThinkingLevel ? { generation_config: { thinking_level: 'low' } } : {}),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA
        }
      },
      {
        timeout_ms: GEMINI_PROOFREAD_TIMEOUT_MS,
        retries: { strategy: 'none' }
      }
    );
    apiPromise.catch(() => {});

    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`Gemini proofread (${modelName}) timed out after ${GEMINI_PROOFREAD_TIMEOUT_MS}ms.`);
        err.code = 'TIMEOUT';
        reject(err);
      }, GEMINI_PROOFREAD_TIMEOUT_MS + 500);
    });

    const interaction = await Promise.race([apiPromise, timeoutPromise]);
    const rawText = String(interaction?.output_text ?? '').trim();
    if (!rawText) {
      return {
        ok: false,
        provider: 'gemini',
        model: modelName,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: `Gemini (${modelName}) returned an empty proofread response.`
      };
    }

    let parsed;
    try {
      parsed = parseJsonResponseText(rawText);
    } catch (parseErr) {
      return {
        ok: false,
        provider: 'gemini',
        model: modelName,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: `Gemini (${modelName}) returned invalid JSON: ${redactSecrets(parseErr?.message, apiKey)}`
      };
    }

    const validated = validateAndSanitizeFormattedOutput(parsed, sanitized);
    if (!validated.ok) {
      return {
        ok: false,
        provider: 'gemini',
        model: modelName,
        httpStatus: 502,
        errorCode: 'INVALID_AI_RESPONSE',
        retryable: true,
        error: redactSecrets(validated.error, apiKey)
      };
    }

    return { ok: true, provider: 'gemini', model: modelName, data: validated.data };
  } catch (err) {
    const classified = classifyGeminiError(err, modelName, 'GEMINI_PROOFREAD_MODEL', apiKey);
    return {
      ok: false,
      provider: 'gemini',
      model: modelName,
      httpStatus: classified.httpStatus,
      errorCode: classified.errorCode,
      ...(classified.configError ? { configError: true, envVar: classified.envVar } : {}),
      retryable: Boolean(classified.retryable),
      error: redactSecrets(classified.error, apiKey, 500)
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Manual-only AI Proofreader (POST /api/proofread) with strict provider order:
 *   1. Groq primary   (GROQ_API_KEY + GROQ_PROOFREAD_MODEL, single attempt, ~15s timeout)
 *   2. Gemini fallback (GEMINI_API_KEY + GEMINI_PROOFREAD_MODEL, single attempt, ~20s timeout, NO 3-key loop)
 * - Only falls back to Gemini if Groq is missing, fails, 429/503, times out, model deprecated, or invalid JSON.
 * - Never logs or exposes API key values.
 * - MODEL_NOT_FOUND returns HTTP 500 config error (never 502) pointing to the exact env var.
 */
export async function proofreadLegalDocumentWithGemini(rawInput) {
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const groqModel = resolveGroqProofreadModel();
  const geminiModel = resolveGeminiProofreadModel();

  if (!groqKey && !geminiKey) {
    return {
      ok: false,
      httpStatus: 503,
      errorCode: 'MISSING_API_KEY',
      configError: true,
      envVar: 'GROQ_API_KEY',
      provider: 'none',
      fallbackUsed: false,
      model: groqModel,
      attempts: 0,
      retryable: false,
      providerErrors: [],
      error: 'Neither GROQ_API_KEY nor GEMINI_API_KEY is configured on the server.'
    };
  }

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      provider: 'none',
      fallbackUsed: false,
      model: groqKey ? groqModel : geminiModel,
      attempts: 0,
      retryable: false,
      providerErrors: [],
      error: 'Request body must be a JSON object.'
    };
  }

  const rawByteLen = Buffer.byteLength(JSON.stringify(rawInput), 'utf8');
  if (rawByteLen > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      httpStatus: 413,
      errorCode: 'PAYLOAD_TOO_LARGE',
      provider: 'none',
      fallbackUsed: false,
      model: groqKey ? groqModel : geminiModel,
      attempts: 0,
      retryable: false,
      providerErrors: [],
      error: `Payload exceeds maximum supported size (${Math.round(MAX_PAYLOAD_BYTES / 1024)} KB).`
    };
  }

  const sanitized = sanitizeInputForPrompt(rawInput);
  if (!sanitized.docType && sanitized.parties.length === 0 && sanitized.fields.length === 0 && sanitized.customNotes.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      provider: 'none',
      fallbackUsed: false,
      model: groqKey ? groqModel : geminiModel,
      attempts: 0,
      retryable: false,
      providerErrors: [],
      error: 'At least docType and non-empty parties, fields, or customNotes are required.'
    };
  }

  const payloadHash = crypto
    .createHash('sha256')
    .update(stableStringify({ v: HASH_SCHEMA_VERSION, ...sanitized }))
    .digest('hex')
    .slice(0, 32);

  const previousMistakes = Array.isArray(rawInput.previousMistakes)
    ? rawInput.previousMistakes
        .filter((m) => m && typeof m === 'object' && m.label && m.originalValue)
        .slice(0, 20)
    : [];

  // Mask all sensitive PII with double-bracket placeholders [[...]] BEFORE calling any AI provider
  const { maskedPayload, maskContext } = maskSensitiveDataForAi(sanitized);

  const mistakeCorrectionBlock =
    previousMistakes.length > 0
      ? `\n\nCORRECTION REQUIRED FROM PREVIOUS ATTEMPT — FIX THESE EXACT ERRORS:\n${previousMistakes
          .map(
            (m, i) =>
              `${i + 1}. Field "${String(m.label)}": You MUST preserve the exact placeholder/value "${maskContext.scrubText(
                String(m.originalValue)
              )}" (previously returned/missing: "${maskContext.scrubText(String(m.aiValue || ''))}").`
          )
          .join('\n')}`
      : '';

  const userPrompt = `Proofread and polish the following legal document data strictly following every copy-editing rule. Every [[...]] double-bracket token is a protected placeholder — keep EVERY [[...]] token 100% verbatim in the exact right position without altering or removing its brackets.${mistakeCorrectionBlock}\n\nMasked Document Submission Data:\n${JSON.stringify(
    maskedPayload,
    null,
    2
  )}`;

  const providerErrors = [];
  let attempts = 0;

  // 1) Primary: Groq (single call, plus one auto-discovered fallback model via GET /models on MODEL_NOT_FOUND)
  let discoveredGroqModels = undefined;
  let groqModelsFetchStatus = undefined;
  if (groqKey) {
    attempts += 1;
    const groqRes = await callGroqProofread(groqKey, userPrompt, sanitized);
    if (Array.isArray(groqRes.availableGroqModels) && groqRes.availableGroqModels.length > 0) {
      discoveredGroqModels = groqRes.availableGroqModels;
    }
    if (groqRes.modelsFetchStatus !== undefined) {
      groqModelsFetchStatus = groqRes.modelsFetchStatus;
    }
    if (groqRes.ok) {
      const { restoredDoc, leftoverTokens } = restorePlaceholdersInDocument(groqRes.data, maskContext, sanitized);
      const dataVerification = verifyRestoredDocumentData(sanitized, restoredDoc, maskContext, leftoverTokens);
      return {
        ok: true,
        httpStatus: 200,
        data: {
          success: true,
          source: 'groq',
          provider: 'groq',
          fallbackUsed: false,
          mode: 'proofread',
          model: groqRes.model,
          ...(groqRes.autoSelectedModel ? { autoSelectedModel: true, requestedModel: groqRes.requestedModel } : {}),
          attempts,
          payloadHash,
          formattedAt: new Date().toISOString(),
          maskedTokenCount: maskContext.tokenCount,
          dataVerification,
          ...restoredDoc
        }
      };
    }
    providerErrors.push({
      provider: 'groq',
      model: groqRes.model,
      ...(groqRes.requestedModel && groqRes.requestedModel !== groqRes.model ? { requestedModel: groqRes.requestedModel } : {}),
      httpStatus: groqRes.httpStatus,
      ...(groqRes.rawHttpStatus ? { rawHttpStatus: groqRes.rawHttpStatus } : {}),
      ...(groqRes.rawErrorType ? { rawErrorType: groqRes.rawErrorType } : {}),
      ...(groqRes.rawErrorCode ? { rawErrorCode: groqRes.rawErrorCode } : {}),
      ...(groqRes.rawErrorBody ? { rawErrorBody: groqRes.rawErrorBody } : {}),
      ...(groqRes.modelsFetchStatus !== undefined ? { modelsFetchStatus: groqRes.modelsFetchStatus } : {}),
      ...(discoveredGroqModels ? { availableGroqModels: discoveredGroqModels } : {}),
      errorCode: groqRes.errorCode,
      ...(groqRes.configError ? { configError: true, envVar: groqRes.envVar } : {}),
      retryable: Boolean(groqRes.retryable),
      error: groqRes.error
    });
    console.warn('[POST /api/proofread] Primary provider (Groq) failed; attempting Gemini fallback if configured:', {
      httpStatus: groqRes.httpStatus,
      rawHttpStatus: groqRes.rawHttpStatus,
      errorCode: groqRes.errorCode,
      ...(groqRes.configError ? { configError: true, envVar: groqRes.envVar } : {}),
      requestedModel: groqRes.requestedModel || groqRes.model,
      model: groqRes.model,
      ...(groqRes.rawErrorBody ? { rawErrorBody: groqRes.rawErrorBody } : {}),
      ...(discoveredGroqModels ? { availableGroqModels: discoveredGroqModels } : {}),
      hasGeminiFallback: Boolean(geminiKey),
      geminiFallbackModel: geminiModel
    });
  } else {
    providerErrors.push({
      provider: 'groq',
      model: groqModel,
      httpStatus: 503,
      errorCode: 'MISSING_API_KEY',
      configError: true,
      envVar: 'GROQ_API_KEY',
      retryable: false,
      error: 'GROQ_API_KEY is not configured.'
    });
  }

  // 2) Fallback: Gemini (single key, single attempt, lightweight default gemini-helium, no 3-key failover loop)
  if (geminiKey) {
    attempts += 1;
    const geminiRes = await callGeminiProofread(geminiKey, userPrompt, sanitized);
    if (geminiRes.ok) {
      const { restoredDoc, leftoverTokens } = restorePlaceholdersInDocument(geminiRes.data, maskContext, sanitized);
      const dataVerification = verifyRestoredDocumentData(sanitized, restoredDoc, maskContext, leftoverTokens);
      return {
        ok: true,
        httpStatus: 200,
        data: {
          success: true,
          source: 'gemini',
          provider: 'gemini',
          fallbackUsed: Boolean(groqKey),
          mode: 'proofread',
          model: geminiRes.model,
          ...(discoveredGroqModels ? { availableGroqModels: discoveredGroqModels } : {}),
          attempts,
          payloadHash,
          formattedAt: new Date().toISOString(),
          maskedTokenCount: maskContext.tokenCount,
          dataVerification,
          ...restoredDoc
        }
      };
    }
    providerErrors.push({
      provider: 'gemini',
      model: geminiRes.model,
      httpStatus: geminiRes.httpStatus,
      errorCode: geminiRes.errorCode,
      ...(geminiRes.configError ? { configError: true, envVar: geminiRes.envVar } : {}),
      retryable: Boolean(geminiRes.retryable),
      error: geminiRes.error
    });
  } else {
    providerErrors.push({
      provider: 'gemini',
      model: geminiModel,
      httpStatus: 503,
      errorCode: 'MISSING_API_KEY',
      configError: true,
      envVar: 'GEMINI_API_KEY',
      retryable: false,
      error: 'GEMINI_API_KEY is not configured.'
    });
  }

  const lastRealErr =
    [...providerErrors].reverse().find((pe) => pe.errorCode !== 'MISSING_API_KEY') ||
    providerErrors[providerErrors.length - 1];
  const anyRetryable = providerErrors.some((pe) => pe.retryable);
  const anyConfigError = providerErrors.some((pe) => pe.configError && pe.errorCode !== 'MISSING_API_KEY');
  const isModelConfigFailure = lastRealErr?.errorCode === 'MODEL_NOT_FOUND';
  const summaryParts = providerErrors
    .filter((pe) => pe.errorCode !== 'MISSING_API_KEY' || providerErrors.length === 1)
    .map((pe) => `${pe.provider.toUpperCase()}: ${pe.error}`);

  return {
    ok: false,
    httpStatus: isModelConfigFailure ? 500 : (lastRealErr?.httpStatus || 502),
    errorCode: lastRealErr?.errorCode || 'ALL_PROVIDERS_FAILED',
    ...(anyConfigError || isModelConfigFailure ? { configError: true, envVar: lastRealErr?.envVar } : {}),
    ...(discoveredGroqModels ? { availableGroqModels: discoveredGroqModels } : {}),
    ...(groqModelsFetchStatus !== undefined ? { modelsFetchStatus: groqModelsFetchStatus } : {}),
    provider: 'none',
    fallbackUsed: Boolean(groqKey && geminiKey),
    model: lastRealErr?.model || geminiModel,
    attempts,
    retryable: isModelConfigFailure ? false : anyRetryable,
    providerErrors,
    error: summaryParts.join(' | ') || 'AI proofreading failed on all configured providers. Raw draft kept safe.'
  };
}

export const proofreadLegalDocumentWithFailover = proofreadLegalDocumentWithGemini;


