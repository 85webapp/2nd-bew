/**
 * Vercel Serverless Shared Module: _aiLegalDraft.js
 * Prefix `_` prevents Vercel from exposing this file as a public route.
 * Uses @google/genai (gemini-4-hydrogen, fallback gemini-3.5-flash-lite) strictly with process.env.GEMINI_API_KEY
 * - Extracts complete View Q&A / qaDocument edits + all submitted payload pages/blocks
 * - Routes strictly by document category: 'agreement' | 'affidavit' | 'noc' | 'declaration'
 * - Strips UI/form metadata, broken covenant flags, raw order IDs, platform indemnity, and missing-field text
 * - Generates instrument-specific, spotless, court-ready Indian legal prose with ZERO placeholders
 */

import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_GEMINI_TIMEOUT_MS = 28000;
const CURRENT_AI_DRAFT_VERSION = 4;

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

function isMissingPlaceholderValue(val) {
  if (val === undefined || val === null) return true;
  if (typeof val === 'boolean') return false;
  if (typeof val === 'number') return !Number.isFinite(val);
  if (Array.isArray(val)) return val.length === 0 || val.every(isMissingPlaceholderValue);
  if (typeof val === 'object') {
    const vals = Object.values(val);
    return vals.length === 0 || vals.every(isMissingPlaceholderValue);
  }
  const s = String(val).trim();
  if (!s) return true;
  if (/^[-–—_.•*]+$/.test(s)) return true;
  if (/^\[(?:insert|enter|specify|provide|your|to\s*be\s*(?:filled|decided|provided)|date|name|address|signature|blank|none|n\/a|\.\.\.)[^\]]*\]$/i.test(s)) {
    return true;
  }
  return /^(not\s*(?:provided|filled|available|mentioned|specified|applicable|entered|submitted|known|disclosed|given)|n\/?a|nil|none|null|undefined|tbd|to\s*be\s*(?:decided|filled|confirmed|provided)|unknown|empty|blank)$/i.test(
    s
  );
}

function isEmptyVal(val) {
  return isMissingPlaceholderValue(val);
}

function isPlaceholderWitness(val) {
  const s = String(val ?? '').trim();
  if (!s || isMissingPlaceholderValue(s)) return true;
  return /^(witness\s*\d*\s*:?\s*_+|address\s*:?\s*_+|no)$/i.test(s);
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
    nk === 'totalprice' ||
    nk === 'totalamount' ||
    nk === 'payableamount' ||
    nk === 'orderamount' ||
    nk === 'platformfee' ||
    nk === 'servicefee' ||
    nk === 'conveniencefee' ||
    nk === 'totalpayable' ||
    nk === 'amountpaid' ||
    nk === 'paymentamount' ||
    nk === 'paymentstatus' ||
    nk === 'paymentid' ||
    nk === 'submitteddate' ||
    nk === 'submittedtime' ||
    nk === 'submittedtimestampiso' ||
    nk === 'submittedtimestampist' ||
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
  if (isMissingPlaceholderValue(s)) return true;
  if (
    /^(is\s*above\s*18|above\s*18|filled|confirmed|answer|ticked|checked|unchecked|not\s*ticked|mandatory|optional|n\/a|na|-+|_+)$/i.test(
      s.replace(/^(covenant|affirmation)\s*\d*\s*:\s*/i, '').trim()
    )
  ) {
    return true;
  }
  if (/^order\s*:\s*cot_har_/i.test(s) || /^cot_har_[a-z0-9_-]+$/i.test(s)) return true;
  if (/^page\s*number\s*:\s*\d*$/i.test(s) || /^section\s*title\s*:/i.test(s)) return true;
  return false;
}

const MISSING_TOKEN_RE = '(?:Not\\s*(?:Provided|Filled|Available|Mentioned|Specified|Applicable|Submitted|Entered|Known|Disclosed)|N\\/A|To\\s*Be\\s*(?:Decided|Filled|Confirmed)|TBD|____+)';

function stripInlineMissingFragments(text) {
  let s = String(text || '');
  if (!s) return '';
  s = s.replace(/\[(?:insert|enter|specify|provide|your|to\s*be\s*(?:filled|decided|provided)|blank|_+|\.\.\.)[^\]]*\]/gi, '');
  s = s.replace(
    new RegExp(`\\(\\s*(?:Mob(?:ile)?|Phone|Tel|Telephone|Email|E-mail|PAN|Aadhaar(?:\\s*No\\.?)?|PIN|GSTIN|Age|DOB|Witness(?:\\s*\\d+)?)\\s*[:.\\-]?\\s*${MISSING_TOKEN_RE}\\s*\\)`, 'gi'),
    ''
  );
  s = s.replace(
    new RegExp(
      `(?:,\\s*)?\\b(?:bearing|holding|having|with)?\\s*(?:PAN(?:\\s*(?:No\\.?|Number|Card))?|Aadhaar(?:\\s*(?:No\\.?|Number))?|Mob(?:ile)?(?:\\s*No\\.?)?|Phone(?:\\s*No\\.?)?|Telephone|Email(?:\\s*ID)?|PIN(?:\\s*Code)?|GSTIN|Father(?:'s)?(?:\\s*\\/\\s*Husband(?:'s)?)?\\s*Name|Husband(?:'s)?\\s*Name|S\\/o|D\\/o|W\\/o|Second\\s*Party|Witness(?:\\s*\\d+)?)\\s*[:.\\-]?\\s*${MISSING_TOKEN_RE}\\b`,
      'gi'
    ),
    ''
  );
  s = s
    .replace(new RegExp(`(?:,\\s*)?\\bresiding\\s+at\\s+${MISSING_TOKEN_RE}\\b`, 'gi'), '')
    .replace(new RegExp(`(?:,\\s*)?\\baged\\s+(?:about\\s+)?${MISSING_TOKEN_RE}(?:\\s*years?)?\\b`, 'gi'), '')
    .replace(new RegExp(`\\(\\s*${MISSING_TOKEN_RE}\\s*\\)`, 'gi'), '')
    .replace(/\b_{3,}\b/g, '');
  s = s
    .replace(/\(\s*[,;:\-]*\s*\)/g, '')
    .replace(/,\s*,+/g, ',')
    .replace(/\s*,\s*([.;:])/g, '$1')
    .replace(/\b(S\/o|D\/o|W\/o)\s*(?=[,.;]|$)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s;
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
      if (isMissingPlaceholderValue(a)) return '';
      return `${t}: ${a}`;
    });
  s = stripInlineMissingFragments(s);
  s = s
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/([.,;])\s*\1+/g, '$1')
    .replace(/^[.,;:\s-]+/, '')
    .trim();
  if (!s || isBannedNoiseText(s)) return '';
  return s;
}

const COMMON_TYPO_REPLACEMENTS = [
  [/\bthife\b/gi, 'thief'],
  [/\btheif\b/gi, 'thief'],
  [/\bpokit\b/gi, 'pocket'],
  [/\bpockit\b/gi, 'pocket'],
  [/\bpocket\s+cut\b/gi, 'pocket was picked'],
  [/\bcut\s+my\s+pocket\b/gi, 'picked my pocket'],
  [/\bmy\s+pocket\s+was\s+cut\b/gi, 'my pocket was picked'],
  [/\bpancard\b/gi, 'PAN Card'],
  [/\bpan\s+card\b/gi, 'PAN Card'],
  [/\badhar\b/gi, 'Aadhaar'],
  [/\baadhar\b/gi, 'Aadhaar'],
  [/\badhaar\b/gi, 'Aadhaar'],
  [/\bduplicat\b/gi, 'duplicate'],
  [/\borigional\b/gi, 'original'],
  [/\bdocumnet\b/gi, 'document'],
  [/\bdocumet\b/gi, 'document'],
  [/\bcertficate\b/gi, 'certificate'],
  [/\bcerificate\b/gi, 'certificate'],
  [/\baffidavite\b/gi, 'affidavit'],
  [/\bscholarsip\b/gi, 'scholarship'],
  [/\bscholership\b/gi, 'scholarship'],
  [/\brecived\b/gi, 'received'],
  [/\brecieved\b/gi, 'received'],
  [/\bstatin\b/gi, 'station'],
  [/\bstasion\b/gi, 'station'],
  [/\bcomplent\b/gi, 'complaint'],
  [/\bcompalint\b/gi, 'complaint'],
  [/\bpolic\b/gi, 'police'],
  [/\bgoverment\b/gi, 'government'],
  [/\bgovt\b/gi, 'Government'],
  [/\bsecurty\b/gi, 'security'],
  [/\bperpos\b/gi, 'purpose'],
  [/\bpurpos\b/gi, 'purpose'],
  [/\bmony\b/gi, 'money'],
  [/\brupes\b/gi, 'rupees'],
  [/\brs\.?\s*(\d)/gi, '₹$1'],
  [/\buse\s+py\b/gi, 'use for'],
  [/\bpy\b/gi, 'for'],
  [/\bplz\b/gi, 'please'],
  [/\bbcz\b/gi, 'because'],
  [/\bbcoz\b/gi, 'because'],
  [/\bdept\b/gi, 'Department'],
  [/\bschool\s+use\s+for\s+pan\s+card\s+for\s+scholarship\b/gi, 'school scholarship documentation and PAN Card verification'],
  [/\byes,\s*searched\s*thoroughly\s*but\s*no\s*police\s*complaint\s*yet\b/gi, 'searched thoroughly, though no formal police complaint has been lodged thus far'],
  [/\bno\s*police\s*complaint\s*yet\b/gi, 'no formal police complaint has been lodged thus far'],
];

function polishUserSubmittedProse(rawText) {
  let s = cleanLegalProseText(rawText);
  if (!s) return '';
  if (/^[A-Z0-9\-\/]+$/.test(s) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s;
  for (const [pattern, replacement] of COMMON_TYPO_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  s = s.replace(/\bi\b/g, 'I').replace(/\s{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
  if (s && /^[a-z]/.test(s)) s = s.charAt(0).toUpperCase() + s.slice(1);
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
  'pagenumber', 'sectiontitle', 'totalamountpayablepostdelivery', 'totalprice', 'totalamount',
  'payableamount', 'orderamount', 'platformfee', 'servicefee', 'conveniencefee', 'totalpayable',
  'amountpaid', 'paymentamount', 'paymentstatus', 'paymentid', 'submitteddate', 'submittedtime',
  'submittedtimestampiso', 'submittedtimestampist', 'isabove18', 'above18',
  'filled', 'confirmed', 'answer', 'ticked', 'checked', 'selected', 'optionalfields',
  'requiredfields', 'mandatoryfields', 'fieldschema', 'fieldsmetadata', 'uischema',
  'qadocument', 'originalreceivedpayload', 'uploadedfiles', 'mediaurls'
].map(normKey));

const AI_ROOT_CONSENT_BOX_KEYS = new Set(['checkbox1', 'checkbox2', 'checkbox3', 'checkbox4', 'checkbox5']);

function sanitizePayloadForAi(input, depth = 0, insideFormBlock = false) {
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
    const mapped = input.slice(0, 60).map((item) => sanitizePayloadForAi(item, depth + 1, insideFormBlock)).filter((v) => !isEmptyVal(v));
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
            if (ans && !isBannedNoiseText(ans) && !isMissingPlaceholderValue(ans)) return { topic, detail: ans };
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

const VIEW_CORE_PERSON_PROP_NORMS = new Set([
  'fullname', 'name', 'firstpartyname', 'party1name', 'landlordname', 'lessorname',
  'deponentname', 'ownername', 'sellername', 'clientname', 'disclosingpartyname',
  'secondpartyname', 'secondpartyfullname', 'party2name', 'tenantname', 'lesseename',
  'buyername', 'receivingpartyname', 'serviceprovidername', 'vendorname', 'applicantname',
  'fatherhusbandname', 'fathername', 'husbandname', 'relativename', 'relationshiptype',
  'fatherorhusbandname', 'fatherhusbandspousename',
  'age', 'dob', 'dateofbirth', 'birthdate', 'ageordob', 'agedob', 'deponentdob',
  'pan', 'pannumber', 'pancard', 'aadhaar', 'aadhaarnumber', 'aadhaarlast4',
  'phone', 'mobile', 'mobilenumber', 'phonenumber', 'contactnumber', 'email', 'emailid', 'emailaddress',
  'address', 'fulladdress', 'residentialaddress', 'permanentaddress', 'currentaddress', 'pincode',
  'state', 'stateut', 'stampdutyvalue', 'stampdutyamount', 'stamppapervalue',
  'stampdutypaidby', 'stamppapermode', 'executiondate', 'executionplace',
  'verificationcity', 'verificationstate', 'verificationplace', 'verificationdate',
  'verificationcitycityplace', 'verificationcitystateut',
  'monthlyrent', 'rentamount', 'monthlyrentorconsideration', 'securitydeposit',
  'depositamount', 'propertyaddress', 'scheduledpremises', 'premisesaddress',
  'lockinperiod', 'lockinperiodmonths', 'noticeperiod', 'noticeperioddays',
  'agreementdurationmonths', 'leasetenure', 'leaseduration', 'leasecommencementdate',
  'leaseenddate', 'maintenancecharges', 'utilitychargesborneby', 'witnesses',
  'witness1', 'witness2', 'witness1name', 'witness2name', 'witness1address', 'witness2address'
]);

const COVERAGE_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'enter', 'select', 'name',
  'details', 'detail', 'date', 'type', 'any', 'are', 'you', 'your', 'has', 'have',
  'does', 'will', 'was', 'were', 'been', 'being', 'into', 'upon', 'about', 'there',
  'their', 'they', 'them', 'what', 'when', 'where', 'which', 'whom', 'whose', 'also',
  'other', 'such', 'more', 'some', 'only', 'very', 'just', 'like', 'said', 'hereby'
]);

function isViewEntryCoveredInText(entry, searchableText, searchableNorm) {
  const qNorm = normKey(entry.question);
  const kNorm = normKey(entry.key || entry.question);
  if (entry.kind === 'declaration') {
    if (searchableNorm.includes(qNorm)) return true;
    return tokenJaccard(entry.question, searchableText) >= 0.4;
  }
  const polishedAns = polishUserSubmittedProse(entry.answer);
  const aNorm = normKey(entry.answer);
  const polishedNorm = normKey(polishedAns);
  if (!aNorm) return true;

  const isCoreMappedKey = VIEW_CORE_PERSON_PROP_NORMS.has(kNorm) || VIEW_CORE_PERSON_PROP_NORMS.has(qNorm);
  if (isCoreMappedKey) {
    if (searchableNorm.includes(aNorm) || (polishedNorm && searchableNorm.includes(polishedNorm))) return true;
    const coreAnchors = (entry.answer.match(/\d{2,}/g) || []).filter(Boolean);
    if (coreAnchors.length > 0 && coreAnchors.every((num) => searchableNorm.includes(num))) return true;
  }

  const qKeywords = entry.question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !COVERAGE_STOP_WORDS.has(w));

  if (searchableNorm.includes(aNorm) || (polishedNorm && polishedNorm.length >= 4 && searchableNorm.includes(polishedNorm))) {
    if (aNorm.length >= 10 || isCoreMappedKey || qKeywords.length === 0) return true;
    if (qKeywords.some((kw) => searchableNorm.includes(kw))) return true;
  }

  const answerTokens = polishedAns
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !COVERAGE_STOP_WORDS.has(w));
  const idAndNumberAnchors = (entry.answer.match(/[A-Z0-9]{4,}|\d{2,}/g) || [])
    .map((tok) => normKey(tok))
    .filter((tok) => tok.length >= 2);

  if (answerTokens.length >= 3 || entry.answer.length >= 24) {
    const anchorsPresent = idAndNumberAnchors.every((anc) => searchableNorm.includes(anc));
    if (anchorsPresent) {
      const matchedAnsWords = answerTokens.filter((w) => searchableNorm.includes(w)).length;
      const ansRatio = answerTokens.length > 0 ? matchedAnsWords / answerTokens.length : 1;
      if (ansRatio >= 0.45 || (idAndNumberAnchors.length > 0 && matchedAnsWords >= 1)) return true;
      if (qKeywords.some((kw) => searchableNorm.includes(kw)) && matchedAnsWords >= 1) return true;
    }
  }

  if (!searchableNorm.includes(aNorm) && (!polishedNorm || !searchableNorm.includes(polishedNorm))) return false;
  if (isCoreMappedKey) return true;
  if (qKeywords.length >= 2) {
    const matched = qKeywords.filter((kw) => searchableNorm.includes(kw)).length;
    return matched >= Math.min(2, qKeywords.length);
  }
  return qKeywords.some((kw) => searchableNorm.includes(kw));
}

/**
 * Extracts View Q&A pages (from saved `qaDocument` edits or all submitted `pages`/`Blocks`/`Sections`/`formData`)
 * so serverless AI receives 100% of View screen details cleanly.
 */
function buildCompleteViewPagesForAi(orderData) {
  const pages = [];
  const allEntries = [];
  const seenSig = new Set();
  const raw = orderData?.rawPayload && typeof orderData.rawPayload === 'object' ? orderData.rawPayload : orderData;
  const qaDoc = raw?.qaDocument || orderData?.qaDocument;

  const pushCleanEntry = (pageTitle, rawKey, rawQ, rawAns, entries) => {
    const q = cleanLegalProseText(String(rawQ || ''));
    const rawA = String(rawAns ?? '').trim();
    if (!q || !rawA) return;
    if (isBannedNoiseKey(rawKey) || isBannedNoiseKey(q) || isPlatformIndemnityText(q) || isPlatformIndemnityText(rawA)) return;
    if (isMissingPlaceholderValue(rawA)) return;
    if (/^(?:not\s*ticked\s*\(unchecked\)|unchecked|not\s*ticked)$/i.test(rawA)) return;

    if (/^(?:ticked\s*\(checked\)|checked|ticked|confirmed|filled)$/i.test(rawA)) {
      if (q.length >= 14 && !/^(?:is\s*above\s*18|above\s*18)$/i.test(q)) {
        const sig = `decl::${normKey(q)}`;
        if (!seenSig.has(sig)) {
          seenSig.add(sig);
          allEntries.push({ kind: 'declaration', pageTitle, key: rawKey || q, question: q, answer: 'Confirmed' });
          entries.push({ question: q, answer: 'Confirmed' });
        }
      }
      return;
    }

    const normalizedBool = /^true$/i.test(rawA) ? 'Yes' : /^false$/i.test(rawA) ? 'No' : rawA;
    const aClean = cleanLegalProseText(normalizedBool) || normalizedBool;
    if (!aClean || isMissingPlaceholderValue(aClean) || isBannedNoiseText(aClean)) return;
    const sig = `field::${normKey(q)}::${normKey(aClean)}`;
    if (seenSig.has(sig)) return;
    seenSig.add(sig);
    allEntries.push({ kind: 'field', pageTitle, key: rawKey || q, question: q, answer: aClean });
    entries.push({ question: q, answer: aClean });
  };

  if (qaDoc && Array.isArray(qaDoc.sections)) {
    for (const sec of qaDoc.sections) {
      if (!sec || typeof sec !== 'object') continue;
      const title = String(sec.title || '').trim();
      const nk = normKey(title);
      if (nk === 'submissionoverview' || /proof|consent/i.test(title)) continue;
      const isOrderMeta = nk === 'orderformdetails' || nk === 'orderandformdetails' || nk === 'orderdetails' || nk === 'ordersummary';
      const entries = [];
      for (const it of sec.items || []) {
        if (!it || typeof it !== 'object') continue;
        if (isOrderMeta && normKey(it.question || '') === 'date') continue;
        pushCleanEntry(title, String(it.key || it.question || ''), it.question, it.answer, entries);
      }
      if (entries.length > 0) pages.push({ page: title, entries });
    }
    if (pages.length > 0) return { pages, allEntries };
  }

  const orig = raw?.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object' ? raw.originalReceivedPayload : {};
  const pageSources = [
    raw?.pages, raw?.formPages, raw?.wizardPages,
    orig?.pages, orig?.formPages, orig?.wizardPages,
    raw?.documentSections?.['Main Document']?.Blocks, raw?.documentSections?.['Main Document']?.blocks,
    raw?.Blocks, raw?.blocks, orig?.Blocks, orig?.blocks,
    raw?.Sections, raw?.sections, orig?.Sections, orig?.sections,
    raw?.formData, raw?.fields, raw?.answers, raw?.extraFields,
    orig?.formData, orig?.fields, orig?.answers, orig?.extraFields
  ].filter(Boolean);

  for (const src of pageSources) {
    const arr = Array.isArray(src)
      ? src
      : (typeof src === 'object'
          ? (Object.values(src).some((v) => v && typeof v === 'object' && !Array.isArray(v))
              ? Object.entries(src).map(([k, v]) => (v && typeof v === 'object' ? { sectionName: k, ...v } : { [k]: v }))
              : [{ sectionName: 'Submitted Particulars', ...src }])
          : []);
    for (const blk of arr) {
      if (!blk || typeof blk !== 'object') continue;
      const secName = String(blk.pageTitle || blk.sectionTitle || blk.title || blk.heading || blk.sectionName || blk.name || '').trim();
      if (/proof|consent|available\s*options|submission\s*overview/i.test(secName)) continue;
      const entries = [];
      const inspectNode = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach((f) => {
            if (!f || typeof f !== 'object') return;
            const rawKey = String(f.key || f.fieldKey || f.name || f.id || '');
            const q = String(f.question || f.label || f.fieldLabel || f.topic || f.title || f.name || f.key || '');
            const v = f.answer ?? f.value ?? f.fieldValue ?? f.selectedValue ?? f.response;
            if (q && v !== undefined) {
              const strVal = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
              pushCleanEntry(secName || `Page ${pages.length + 1}`, rawKey, q, strVal, entries);
            }
          });
        } else {
          for (const [k, v] of Object.entries(node)) {
            const nk = normKey(k);
            if (AI_SKIP_KEYS.has(nk) || isBannedNoiseKey(k) || ['title', 'heading', 'sectionname', 'pagetitle', 'sectiontitle'].includes(nk)) continue;
            if (['fields', 'items', 'rows', 'questions', 'qa', 'entries', 'inputs'].includes(nk)) {
              inspectNode(v);
            } else if (v !== null && v !== undefined && typeof v !== 'object') {
              const q = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
              const strVal = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
              pushCleanEntry(secName || `Page ${pages.length + 1}`, k, q, strVal, entries);
            }
          }
        }
      };
      inspectNode(blk);
      if (entries.length > 0) {
        pages.push({ page: secName || `Page ${pages.length + 1}`, entries });
      }
    }
  }

  return { pages, allEntries };
}

function extractAiPresenceAndContext(orderData) {
  const confirmedDeclarations = [];
  const seenDecl = new Set();
  const addDecl = (text) => {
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

  const witnesses = [];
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
      return `MANDATORY INSTRUMENT CATEGORY: SWORN AFFIDAVIT (Strictly Unilateral — NEVER use Agreement / Bilateral formatting)
- Select the exact Indian Affidavit style matching the submitted topic (Name Change, Address Proof, DOB Correction, Educational Gap, Lost Document, Income/Residence, Anti-Ragging, First/Single Child, General Sworn Affidavit).
- documentTitle: Formal uppercase Affidavit title matching the exact purpose.
- preambleText: Authentic first-person Deponent opening weaving ALL non-empty submitted personal/identity fields with EXACT character-for-character DOB/Age/PAN/Aadhaar/Address fidelity: "I, [Full Name], [S/o|D/o|W/o Father/Husband Name], [Date of Birth / aged ...], [residing at ...], do hereby solemnly affirm and declare on oath at [Place], [State] on this [Date] as under:"
- recital: Concise 1-line purpose background or "".
- operativeHeading: "SOLEMN STATEMENTS ON OATH:"
- clauses: Crisp numbered first-person paragraphs ("1.", "2."...) starting with "That I ..." / "That ..." weaving 100% of every non-empty submitted View detail into formal, spotless legal English. FORBIDDEN to write vague boilerplate like "a certain original document" — ALWAYS weave the exact submitted document/item name, document number, date, place, polished circumstances, police status, and submitting authority/purpose!
- particularsTable: Concise 4 to 7 short core factual pairs ONLY (never repeat Deponent Name/DOB/Father/Address/Verification City or dump long narrative paragraphs in table cells).
- verificationClause: MANDATORY — "VERIFICATION: Verified at [City/Place] on this [Date] that the contents of paragraphs 1 to [N] of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom."
- includeSecondParty MUST be false.`;
    case 'noc':
      return `MANDATORY INSTRUMENT CATEGORY: NO OBJECTION CERTIFICATE (NOC)
- documentTitle: Specific uppercase NOC title (e.g., "LANDLORD NO OBJECTION CERTIFICATE FOR BUSINESS & GST REGISTRATION").
- preambleText: Formal opening weaving ALL non-empty issuer/premises/applicant details: "TO WHOMSOEVER IT MAY CONCERN — I, [Owner Name], owner/lawful holder of premises situated at [Address], do hereby state and confirm that I have no objection to [Applicant/Business Name] using the said premises for [Purpose]..."
- operativeHeading: "TERMS & CONDITIONS OF NO OBJECTION:"
- clauses: Clean, spotless numbered conditions & validity clauses incorporating 100% of every non-empty submitted View detail in formal legal English.
- particularsTable: Concise 4 to 7 short factual rows (no duplicate Preamble/Verification fields or long paragraphs).
- verificationClause: "".
- includeSecondParty MUST be false.`;
    case 'declaration':
      return `MANDATORY INSTRUMENT CATEGORY: DECLARATION / CONSENT / RELEASE FORM
- documentTitle: Formal uppercase Declaration / Release title matching the exact transaction.
- preambleText: Authoritative Declarant opening weaving ALL submitted non-empty identifiers with exact date/DOB/ID fidelity.
- operativeHeading: "NOW THIS DECLARATION RECORDS AND CONFIRMS AS FOLLOWS:"
- clauses: Crisp, polished operative paragraphs capturing 100% of every submitted View detail across ALL pages in spotless legal English.
- particularsTable: Concise 4 to 7 short factual rows (no duplicate Preamble/Verification fields or long paragraphs).`;
    case 'agreement':
    default:
      return `MANDATORY INSTRUMENT CATEGORY: FORMAL INDIAN LEGAL AGREEMENT / DEED
- Match the exact instrument style (Rent/Lease, Sale/Gadget/Vehicle, NDA, Service/Freelancer/Vendor, Partnership/MOU/Sponsorship).
- documentTitle: Formal uppercase Agreement title matching exact transaction.
- preambleText: Formal execution header naming Place, Date, Stamp Duty (only if > 0), Paid By (only if submitted), and Parties cleanly.
- recital: Clean "WHEREAS" recitals explaining the transaction using verified submitted facts.
- operativeHeading: "NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:"
- clauses: Generate ALL necessary numbered legal clauses weaving 100% of EVERY single non-empty detail across Page 1..N into spotless formal Indian legal English (no raw typos or unformatted slang).
- particularsTable: Concise 5 to 8 short factual rows for key commercial/asset/property particulars (no duplicate Party details or long narrative paragraphs).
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

  const systemInstruction = `You are a Senior Advocate & Conveyancing Counsel in India preparing an authentic, spotless, court/notary-ready Indian legal instrument.

${categoryBlueprint}

MANDATORY DATA COMPLETENESS, PROSE POLISHING & ZERO-CONTRADICTION RULES:
1. REWRITE & POLISH USER INPUTS (NO RAW TYPOS OR SLANG):
   - Users frequently submit rough English, spelling errors, or Hinglish phrases (e.g., "thife cut my pokit and my 2000 cash and pan lost", "School use py pan card for scholarship", "no police complaint yet").
   - You MUST rewrite all narrative text into grammatically spotless, authoritative Indian legal English with clean sentence case and punctuation. NEVER copy spelling typos or broken phrasing verbatim!
2. EXACT FACTUAL CONSISTENCY & ZERO CONTRADICTIONS:
   - \`completeViewFormPages\` is the single authoritative source of truth. Copy EVERY Date of Birth, date, year, document number, PAN, Aadhaar, phone, ₹ amount, and location CHARACTER-FOR-CHARACTER identically everywhere in the document (NEVER write 2008 in one place and 2009 in another!).
   - Synthesize related facts logically without contradiction.
3. ZERO GENERIC TEMPLATE PLACEHOLDERS & ZERO MISSING TOKENS:
   - FORBIDDEN to write generic phrases like "a certain original document" when real document details exist! Weave exact submitted names, numbers, dates, and places directly into operative clauses.
   - NEVER output "Not Provided", "Not Applicable", "Not Mentioned", "Not Specified", "Not Available", "N/A", "TBD", "Unknown", "None", "Nil", "____", or "[Insert ...]". Omit missing fields seamlessly.
   - NEVER emit raw metadata flags ("(Mandatory)", "(Optional)", "Ticked (Checked)", "Terms Responses", "Covenant 37", "Is Above18", "Filled", "Confirmed", "Page Number", "Section Title", "Total Price", "cot_har_...") or platform indemnity text.
4. ZERO OMISSION WITHOUT TABLE BLOAT:
   - Cover 100% of every non-empty detail across ALL pages in \`completeViewFormPages\` (omitting ONLY Proof logs, customer billing Total Price, and missing fields).
   - Keep \`particularsTable\` concise (4 to 8 short key-value factual rows max so it fits cleanly without splitting into "Schedule Particulars (Continued)"). Put narrative descriptions inside numbered \`clauses\`.
5. STRUCTURAL FLAGS:
   - WITNESSES: \`hasSubmittedWitnesses\` is ${presence.hasSubmittedWitnesses ? 'TRUE' : 'FALSE (set includeWitnesses = false and omit witnesses completely)'}.
   - SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : 'FALSE (set includeSecondParty = false and never write Second Party)'}.
   - PROPERTY TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE (set includePropertySchedule = false)'}.`;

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

  const prompt = `Draft the complete, contradiction-free, court-ready Indian ${presence.docCategory.toUpperCase()} document in structured JSON. Polish any user spelling/grammar errors into formal legal English while keeping ALL exact dates, DOBs, numbers, IDs, amounts, and places 100% identical across all sections, weaving 100% of \`completeViewFormPages\` cleanly (concise 4-8 row particularsTable + full fact-woven clauses):\n\n${JSON.stringify(promptPayload, null, 2)}`;

  const timeoutMs = Math.max(2500, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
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
          .filter((r) => r && r.label && r.value && !isMissingPlaceholderValue(r.value))
          .map((r) => ({
            label: cleanLegalProseText(String(r.label)),
            value: cleanLegalProseText(String(r.value)),
          }))
          .filter((r) => Boolean(r.label && r.value && !isMissingPlaceholderValue(r.value) && !isBannedNoiseKey(r.label) && !isBannedNoiseText(r.value) && !isPlatformIndemnityText(r.value)))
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

    const extraDeclClauses = [];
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

    const nextLegalData = {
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
