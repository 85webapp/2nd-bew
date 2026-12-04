/**
 * Vercel Serverless Shared Module: _aiLegalDraft.js
 * Prefix `_` prevents Vercel from exposing this file as a public route.
 * Uses @google/genai (gemini-4-hydrogen) strictly with process.env.GEMINI_API_KEY
 * - Routes strictly by document category: 'agreement' | 'affidavit' | 'noc' | 'declaration'
 * - Strips UI/form metadata, broken covenant flags, raw order IDs, and platform indemnity disclaimers
 * - Deduplicates overlapping covenants and generates clean, court-ready Indian legal prose
 */

import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_GEMINI_TIMEOUT_MS = 16000;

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

function normKey(k) {
  return String(k || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function isEmptyVal(val) {
  if (val === undefined || val === null) return true;
  if (typeof val === 'string') {
    const t = val.trim();
    return !t || /^(not provided|not filled|n\/a|na|null|undefined|-+|_+)$/i.test(t);
  }
  if (Array.isArray(val)) return val.length === 0 || val.every(isEmptyVal);
  if (typeof val === 'object') return Object.values(val).length === 0 || Object.values(val).every(isEmptyVal);
  return false;
}

function isPlaceholderWitness(val) {
  const s = String(val ?? '').trim();
  if (!s) return true;
  return /^(_+|-+|witness\s*\d*\s*:?\s*_+|address\s*:?\s*_+|none|no|na|n\/a|not provided|not applicable|nil|null|undefined)$/i.test(s);
}

function isPlatformIndemnityText(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return (
    /cotrix\s+tax\s*&?\s*compliance/i.test(s) ||
    /important\s+legal\s+notice\s*&?\s*user\s+indemnity/i.test(s) ||
    /group\s+immunity/i.test(s) ||
    /platform\s+neutrality\s*(?:&|and)?\s*intermediary/i.test(s) ||
    /intermediary\s+safe\s+harbor/i.test(s) ||
    /clickwrap/i.test(s) ||
    /\bip\s*address\s*:/i.test(s) ||
    /\buser[\s-]*agent\s*:/i.test(s) ||
    /\brecord[\s_]*hash\s*:/i.test(s) ||
    /\bconsent[\s_]*id\s*:/i.test(s) ||
    /\bnotice[\s_]*version\s*:/i.test(s)
  );
}

function isBannedNoiseKey(key) {
  const nk = normKey(key);
  if (!nk) return true;
  if (
    nk === 'pagenumber' ||
    nk === 'sectiontitle' ||
    nk === 'totalamountpayablepostdelivery' ||
    nk === 'isabove18' ||
    nk === 'above18' ||
    nk === 'filled' ||
    nk === 'confirmed' ||
    nk === 'answer' ||
    nk === 'ticked' ||
    nk === 'checked' ||
    nk === 'selected' ||
    nk === 'termsresponses' ||
    nk === 'stepnumber' ||
    nk === 'stepindex' ||
    nk === 'blockindex' ||
    nk === 'orderid' ||
    nk === 'docketid' ||
    nk === 'documentid' ||
    nk === 'draftreferenceid' ||
    nk === 'formtype' ||
    nk === 'documenttype' ||
    nk === 'availableoptions' ||
    nk === 'consentproof' ||
    nk === 'proofofdocument' ||
    nk === 'proofsummary'
  ) {
    return true;
  }
  return /^covenant\d*$/i.test(nk) || /^checkbox\d+$/i.test(nk);
}

function isBannedNoiseText(text) {
  const s = String(text || '').trim();
  if (!s) return true;
  if (isPlatformIndemnityText(s)) return true;
  if (
    /^(is\s*above\s*18|above\s*18|filled|confirmed|answer|ticked|checked|unchecked|not\s*ticked|mandatory|optional|yes|no|true|false|n\/a|na|-+|_+)$/i.test(
      s.replace(/^(covenant|affirmation)\s*\d*\s*:\s*/i, '').trim()
    )
  ) {
    return true;
  }
  if (/^order\s*:\s*cot_har_/i.test(s) || /^cot_har_[a-z0-9_-]+$/i.test(s)) return true;
  if (/^page\s*number\s*:\s*\d*$/i.test(s) || /^section\s*title\s*:/i.test(s)) return true;
  return false;
}

function cleanLegalProseText(rawText) {
  let s = String(rawText || '').trim();
  if (!s) return '';
  s = s
    .replace(/\(\s*(?:Mandatory|Optional)\s*\)/gi, '')
    .replace(/\b(?:Not\s*)?Ticked\s*\((?:Checked|Unchecked)\)/gi, '')
    .replace(/\[(?:✓|✔|x|X|\s)\]\s*/g, '')
    .replace(/\bTerms\s+Responses\s*\(\d+\)\s*:\s*/gi, '')
    .replace(/\b(?:Page\s*Number\s*:\s*\d+|Section\s*Title\s*:\s*[^\n;•.]*)/gi, '')
    .replace(/\bTotal\s*Amount\s*Payable\s*Post[\s-]*Delivery\s*:?\s*[^\n;•.]*/gi, '')
    .replace(/\bOrder\s*:\s*cot_har_[a-zA-Z0-9_-]+/gi, '')
    .replace(/\bcot_har_[a-zA-Z0-9_-]+/gi, '')
    .replace(/^(?:Covenant|Affirmation|Clause)\s*\d+\s*:\s*/i, '')
    .replace(/\btopic\s*:\s*([^,;]+?)\s*,\s*answer\s*:\s*([^;\n]+)/gi, (_m, topic, ans) => {
      const t = String(topic || '').trim();
      const a = String(ans || '').trim();
      if (!a || /^(filled|confirmed|yes|true|checked|ticked|is\s*above\s*18)$/i.test(a)) return t;
      return `${t}: ${a}`;
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/^[.,;:\s-]+/, '')
    .trim();
  if (!s || isBannedNoiseText(s)) return '';
  return s;
}

function classifyDocumentCategory(orderData, hasSecondParty) {
  const ld = orderData?.legalData || {};
  const titleParts = [
    ld.documentTitle,
    orderData?.formName,
    orderData?.documentTitle,
    ld.documentType,
    orderData?.formType,
    orderData?.docType,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/\b(noc|no\s*objection|no-objection)\b/i.test(titleParts)) return 'noc';
  if (/\b(affidavit|sworn\s*statement|deponent|on\s*oath)\b/i.test(titleParts)) return 'affidavit';
  if (
    /\b(declaration|consent\s*form|consent\s*agreement|video\s*release|audio\s*release|release\s*form|self[\s-]declaration|proprietorship\s*declaration)\b/i.test(
      titleParts
    ) &&
    !/\b(rent\s*agreement|lease\s*agreement|service\s*agreement|vendor\s*agreement|nda|non-disclosure)\b/i.test(titleParts)
  ) {
    return 'declaration';
  }
  const style = String(ld.instrumentStyle || '').toLowerCase().trim();
  if (style === 'noc' || style === 'affidavit' || style === 'declaration') return style;
  if (style === 'agreement' || style === 'bilateral_agreement' || style === 'deed') return 'agreement';
  if (
    /\b(agreement|contract|lease|rent|leave\s*and\s*license|nda|non-disclosure|freelancer|vendor|sponsorship|co-founder|cofounder|sale|purchase|mou|memorandum|partnership\s*deed)\b/i.test(
      titleParts
    )
  ) {
    return 'agreement';
  }
  if (ld.affidavitDetails && typeof ld.affidavitDetails === 'object' && Object.values(ld.affidavitDetails).some((v) => v && String(v).trim() !== '')) {
    return 'affidavit';
  }
  return hasSecondParty ? 'agreement' : 'declaration';
}

function tokenJaccard(a, b) {
  const wordsA = new Set(a.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
  const wordsB = new Set(b.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let inter = 0;
  wordsA.forEach((w) => {
    if (wordsB.has(w)) inter += 1;
  });
  return inter / (wordsA.size + wordsB.size - inter);
}

function deduplicateAndCleanClauses(rawClauses) {
  const cleanedList = [];
  const seenBuckets = new Set();
  const seenNormalizedBodies = [];

  for (const c of rawClauses || []) {
    if (!c) continue;
    const rawTitle = String(c.title || '').trim();
    const rawBody = String(c.body || '').trim();
    if (isPlatformIndemnityText(rawTitle) || isPlatformIndemnityText(rawBody)) continue;
    if (isBannedNoiseKey(rawTitle) && isBannedNoiseText(rawBody)) continue;

    const cleanBody = cleanLegalProseText(rawBody);
    let cleanTitle = cleanLegalProseText(rawTitle)
      .replace(/^Covenant\s*\d+\s*:?\s*/i, '')
      .replace(/^Affirmation\s*\d+\s*:?\s*/i, '')
      .trim();

    if (!cleanBody || isBannedNoiseText(cleanBody)) continue;
    if (isBannedNoiseKey(cleanTitle)) cleanTitle = '';

    const normBody = normKey(cleanBody);
    if (!normBody || normBody.length < 10) continue;
    if (seenNormalizedBodies.some((prev) => prev === normBody || tokenJaccard(prev, cleanBody) >= 0.78)) continue;

    const lower = `${cleanTitle} ${cleanBody}`.toLowerCase();
    let bucket = null;
    if (/\b(above\s*18|18\s*years|age\s*of\s*majority|major\s+and\s+competent)\b/.test(lower)) bucket = 'age_majority';
    else if (/\b(stolen|lawful\s*owner|clear\s*title|free\s*from\s*(?:all\s*)?encumbrance|rightful\s*owner)\b/.test(lower)) bucket = 'ownership';
    else if (/\b(inspected|physical\s*inspection|verified\s*the\s*condition|as-is-where-is|working\s*condition)\b/.test(lower)) bucket = 'inspection';
    else if (/\b(data\s*privacy|personal\s*data|factory\s*reset|wipe|erased\s*all\s*data)\b/.test(lower)) bucket = 'data_privacy';
    else if (/\b(governing\s*law|exclusive\s*jurisdiction|competent\s*courts)\b/.test(lower)) bucket = 'governing_law';

    if (bucket) {
      if (seenBuckets.has(bucket)) continue;
      seenBuckets.add(bucket);
    }

    seenNormalizedBodies.push(cleanBody);
    cleanedList.push({
      id: String(c.id || `clause-${cleanedList.length + 1}`),
      title: cleanTitle || `Clause ${cleanedList.length + 1}`,
      body: cleanBody.endsWith('.') || cleanBody.endsWith('।') ? cleanBody : `${cleanBody}.`,
    });
  }
  return cleanedList;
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

function sanitizePayloadForAi(input, depth = 0, insideFormBlock = false) {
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
    const mapped = input.slice(0, 50).map((item) => sanitizePayloadForAi(item, depth + 1, insideFormBlock)).filter((v) => !isEmptyVal(v));
    return mapped.length > 0 ? mapped : undefined;
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (v === undefined || v === null || v === '') continue;
      const nk = normKey(k);
      if (AI_SKIP_KEYS.has(nk) || isBannedNoiseKey(k)) continue;
      if (nk === 'proofdocument' && v && typeof v === 'object') continue;
      if (!insideFormBlock && AI_ROOT_CONSENT_BOX_KEYS.has(nk)) continue;

      if (nk === 'termsresponses' && Array.isArray(v)) {
        const cleanedTerms = v
          .map((item) => {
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
        const mainOnly = {};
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
      if (!isEmptyVal(cleaned)) out[k] = cleaned;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  return input;
}

function extractAiPresenceAndContext(orderData) {
  const confirmedDeclarations = [];
  const seenDecl = new Set();
  const addDecl = (text) => {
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

  const witnesses = [];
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

  const scanConfirmedBoxes = (node, depth = 0) => {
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

  const docCategory = classifyDocumentCategory(orderData, hasSubmittedSecondParty);

  return {
    docCategory,
    hasSubmittedWitnesses: witnesses.length > 0,
    submittedWitnesses: witnesses,
    hasSubmittedSecondParty: docCategory === 'affidavit' || docCategory === 'noc' ? false : hasSubmittedSecondParty,
    hasSubmittedPropertyTerms,
    confirmedDeclarations,
  };
}

function buildCategoryBlueprintInstruction(category) {
  switch (category) {
    case 'affidavit':
      return `MANDATORY TEMPLATE CATEGORY: AFFIDAVIT (Strictly Unilateral Sworn Statement — NEVER use a bilateral Agreement template)
- documentTitle: Formal uppercase Affidavit title.
- preambleText: First-person Deponent introduction: "I, [Full Name], S/o | D/o | W/o [Father/Husband Name], aged [Age], residing at [Full Address], do hereby solemnly affirm and declare on oath as under:"
- recital: Concise purpose background or "".
- operativeHeading: "SOLEMN STATEMENTS ON OATH:"
- clauses: Numbered first-person paragraphs ("1.", "2.", "3."...) starting with "That ..." covering every submitted fact.
- verificationClause: MANDATORY — "VERIFICATION: Verified at [City/Place] on this [Date] that the contents of paragraphs 1 to [N] of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom."
- includeSecondParty MUST be false.`;
    case 'noc':
      return `MANDATORY TEMPLATE CATEGORY: NO OBJECTION CERTIFICATE (NOC)
- documentTitle: "NO OBJECTION CERTIFICATE" (or specific title).
- preambleText: "TO WHOMSOEVER IT MAY CONCERN — I, [Owner Name], owner/lawful holder of premises situated at [Address], do hereby state and confirm that I have no objection to [Applicant/Business Name] using the said premises for [Purpose]..."
- operativeHeading: "TERMS & CONDITIONS OF NO OBJECTION:"
- clauses: 4 to 7 clean conditions & validity clauses.
- verificationClause: "".
- includeSecondParty MUST be false.`;
    case 'declaration':
      return `MANDATORY TEMPLATE CATEGORY: DECLARATION / CONSENT / RELEASE FORM
- documentTitle: Formal uppercase Declaration / Release title.
- preambleText: Formal Declarant opening.
- operativeHeading: "NOW THIS DECLARATION RECORDS AND CONFIRMS AS FOLLOWS:"
- clauses: 5 to 8 crisp operative paragraphs.`;
    case 'agreement':
    default:
      return `MANDATORY TEMPLATE CATEGORY: LEGAL AGREEMENT
- documentTitle: Formal uppercase Agreement title matching exact transaction.
- preambleText: Execution header naming Place, Date, Stamp Duty, Paid By, and BETWEEN First Party AND Second Party with full details.
- recital: Clean "WHEREAS" recitals explaining the transaction.
- operativeHeading: "NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:"
- clauses: 6 to 9 substantive numbered legal clauses (Subject Matter & Particulars, Consideration & Payment Terms, Condition/Inspection/Warranties, Handover/Risk/Liability, Termination/Default, Governing Law & Jurisdiction) — NEVER repeat the same covenant twice.
- particularsTable: Clean array of { label, value } pairs ONLY for tangible asset/gadget/vehicle/property/financial particulars.
- verificationClause: "".`;
  }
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

  const systemInstruction = `You are a Senior Advocate & Legal Draftsman in India preparing an authentic, court/notary-ready Indian legal instrument.

${categoryBlueprint}

STRICT NEGATIVE RULES:
1. NEVER output "(Mandatory)", "(Optional)", "Ticked (Checked)", "Not Ticked (Unchecked)", "Terms Responses", "Covenant 37", "Is Above18", "Filled", "Confirmed", "Answer", "Page Number", "Section Title", "Total Amount Payable Post-Delivery", or "Order: cot_har_...".
2. NEVER include platform clickwrap indemnity ("Cotrix Tax & Compliance Group Immunity", "Important Legal Notice & User Indemnity", IP address, User-Agent) inside the customer document.
3. NEVER repeat the same covenant twice. Deduplicate overlapping confirmations into single crisp legal sentences.
4. NEVER invent placeholders ("____", "N/A", "Not Provided").
5. WITNESSES: \`hasSubmittedWitnesses\` is ${presence.hasSubmittedWitnesses ? 'TRUE' : 'FALSE (set includeWitnesses = false and omit witnesses completely)'}.
   SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : 'FALSE (set includeSecondParty = false and never write Second Party)'}.
   PROPERTY TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE (set includePropertySchedule = false)'}.`;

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

  const prompt = `Draft the complete, court-ready Indian ${presence.docCategory.toUpperCase()} document in structured JSON using strictly the submitted data below:\n\n${JSON.stringify(promptPayload, null, 2)}`;

  const timeoutMs = Math.max(2500, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  const overallDeadline = Date.now() + timeoutMs;
  let response = null;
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
              instrumentStyle: { type: Type.STRING },
              includeSecondParty: { type: Type.BOOLEAN },
              includePropertySchedule: { type: Type.BOOLEAN },
              includeWitnesses: { type: Type.BOOLEAN },
              preambleText: { type: Type.STRING },
              recital: { type: Type.STRING },
              operativeHeading: { type: Type.STRING },
              particularsTable: {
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
    const rawAiClauses = Array.isArray(parsed.clauses)
      ? parsed.clauses.map((c, idx) => ({
          id: `ai-clause-${idx + 1}`,
          title: String(c?.title || `Clause ${idx + 1}`).trim(),
          body: String(c?.body || '').trim(),
        }))
      : [];
    const aiClauses = deduplicateAndCleanClauses(rawAiClauses);

    const cleanedParticulars = Array.isArray(parsed.particularsTable)
      ? parsed.particularsTable
          .filter((r) => r && r.label && r.value)
          .map((r) => ({
            label: cleanLegalProseText(String(r.label)),
            value: cleanLegalProseText(String(r.value)),
          }))
          .filter((r) => Boolean(r.label && r.value && !isBannedNoiseKey(r.label) && !isBannedNoiseText(r.value) && !isPlatformIndemnityText(r.value)))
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

    const nextLegalData = {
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

    const enrichedOrderData = {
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
  } catch (parseErr) {
    return {
      aiFormatted: false,
      orderData,
      error: 'Failed to parse Gemini legal draft response: ' + (parseErr?.message || 'Invalid JSON'),
    };
  }
}
