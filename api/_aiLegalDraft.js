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

const DEFAULT_GEMINI_TIMEOUT_MS = 30000;
const CURRENT_AI_DRAFT_VERSION = 11;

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
    /platform\s+neutrality/i.test(s) ||
    /agreed\s*(?:&|and)\s*confirmed\s*:\s*platform\s*(?:neutrality|disclaimer|immunity|intermediary)/i.test(s) ||
    /intermediary\s*(?:safe\s+harbor|disclaimer|immunity|clause)/i.test(s) ||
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
    nk === 'proofsummary' ||
    nk === 'showstatus' ||
    nk === 'showstatusbox' ||
    nk === 'submissionkind' ||
    nk === 'submissiontype' ||
    nk === 'submissionmode' ||
    nk === 'submissionoverview' ||
    nk === 'recommendedminimumstampduty' ||
    nk === 'recommendedminimumstatestampduty' ||
    nk === 'recommendedstampduty' ||
    nk === 'minimumstampduty' ||
    nk === 'minimumstatestampduty' ||
    nk === 'witnessaddon' ||
    nk === 'witnessfee' ||
    nk === 'witnessprice' ||
    nk === 'witnesscharge' ||
    nk === 'withwitnesssign' ||
    nk === 'withwitnesses' ||
    nk === 'addon' ||
    nk === 'addons' ||
    nk === 'addonfee' ||
    nk === 'addonprice' ||
    nk === 'optionaladdon' ||
    nk === 'deliveryfee' ||
    nk === 'deliverycharge' ||
    nk === 'handlingfee' ||
    nk === 'subtotal' ||
    nk === 'grandtotal' ||
    nk === 'finalamount' ||
    nk === 'discountamount' ||
    nk === 'totalpayablepostdelivery' ||
    nk === 'totalpayablepostdeliveryinr' ||
    nk === 'totalpayableamount' ||
    nk === 'totalamountpayable' ||
    nk === 'totalamountpayableinr' ||
    nk === 'billingamount' ||
    nk === 'invoicetotal' ||
    nk === 'cot_har' ||
    nk.startsWith('cothar')
  ) {
    return true;
  }
  return /^covenant\d*$/i.test(nk) || /^checkbox\d+$/i.test(nk);
}

function stripInlinePricingTags(text) {
  return String(text || '')
    .replace(/\(\s*\+?\s*(?:₹|rs\.?|inr)\s*\d[\d,.]*(?:\s*(?:optional|extra|add[\s-]*on|fee|charge))?\s*\)/gi, '')
    .replace(/\+\s*(?:₹|rs\.?|inr)\s*\d[\d,.]*\s*(?:optional|extra|add[\s-]*on)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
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
  if (/^show\s*status(?:\s*box)?\s*:/i.test(s) || /^show\s*status(?:\s*box)?$/i.test(s)) return true;
  if (
    /total\s*payable\s*post[\s-]*delivery/i.test(s) ||
    /with\s+witness\s+sign\s*\(\s*\+?\s*(?:₹|rs\.?)/i.test(s) ||
    /recommended\s+minimum\s+(?:state\s+)?stamp\s*duty/i.test(s) ||
    /\bmandatory\s+yes\s*49\b/i.test(s) ||
    /\bsubmission\s*kind\s*:/i.test(s) ||
    /\+\s*(?:₹|rs\.?)\s*49\s*optional\b/i.test(s)
  ) {
    return true;
  }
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

const MONTHS_IST_FORMATTER =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      })
    : null;

function getTodayDDMMYYYY() {
  try {
    if (MONTHS_IST_FORMATTER) {
      const formatted = MONTHS_IST_FORMATTER.format(new Date());
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(formatted)) return formatted;
    }
  } catch {}
  const now = new Date();
  const istMs = now.getTime() + 330 * 60 * 1000;
  const d = new Date(istMs);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCFullYear())}`;
}

function toValidDateParts(yearNum, monthNum, dayNum) {
  if (yearNum < 1900 || yearNum > 2100 || monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return '';
  return `${String(dayNum).padStart(2, '0')}/${String(monthNum).padStart(2, '0')}/${String(yearNum)}`;
}

function formatDateDDMMYYYY(val) {
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    try {
      if (MONTHS_IST_FORMATTER) {
        const formatted = MONTHS_IST_FORMATTER.format(val);
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(formatted)) return formatted;
      }
    } catch {}
    return toValidDateParts(val.getFullYear(), val.getMonth() + 1, val.getDate());
  }
  const s = String(val ?? '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i);
  if (isoMatch) return toValidDateParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  const dmyMatch = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) return toValidDateParts(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  return '';
}

function normalizeDatesInProse(text) {
  let s = String(text || '');
  if (!s) return '';
  s = s.replace(
    /(?<![A-Za-z0-9-])(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?(?![A-Za-z0-9-])/g,
    (full, y, m, d) => toValidDateParts(Number(y), Number(m), Number(d)) || full
  );
  s = s.replace(
    /(?<![A-Za-z0-9-])(\d{1,2})-(\d{1,2})-(\d{4})(?![A-Za-z0-9-])/g,
    (full, d, m, y) => toValidDateParts(Number(y), Number(m), Number(d)) || full
  );
  return s;
}

function dedupeLocationRepeats(text) {
  let s = String(text || '');
  if (!s) return '';
  return s
    .replace(/\b([A-Za-z][A-Za-z\s]{1,32}?)\s*,\s*\1\b/gi, '$1')
    .replace(/\b([A-Za-z][A-Za-z\s]{1,32}?)\s*\(\s*\1\s*\)/gi, '$1')
    .replace(/\b([A-Za-z][A-Za-z\s]{1,32}?)\s*[-–—]\s*\1\b/gi, '$1');
}

function formatPlaceAndState(place, state, mode = 'comma') {
  const cleanPlace = cleanLegalProseText(String(place || ''));
  const cleanState = cleanLegalProseText(String(state || ''));
  if (!cleanPlace && !cleanState) return 'New Delhi';
  if (!cleanPlace) return cleanState;
  if (!cleanState) return cleanPlace;
  const np = normKey(cleanPlace);
  const ns = normKey(cleanState);
  if (np === ns || np.includes(ns) || (np === 'newdelhi' && ns === 'delhi')) return cleanPlace;
  if (ns.includes(np)) return cleanState;
  return mode === 'paren' ? `${cleanPlace} (${cleanState})` : `${cleanPlace}, ${cleanState}`;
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
    .replace(/^(?:Covenant|Affirmation|Clause)\s*\d+\s*:\s*/i, '');
  s = s.replace(/\btopic\s*:\s*([^,;]+?)\s*,\s*answer\s*:\s*([^;\n]+)/gi, (_m, topic, ans) => {
    const t = String(topic || '').trim();
    const a = String(ans || '').trim();
    if (!a || /^(filled|confirmed|yes|true|checked|ticked|is\s*above\s*18)$/i.test(a)) return t;
    if (isMissingPlaceholderValue(a)) return '';
    return `${t}: ${a}`;
  });
  s = stripInlineMissingFragments(s);
  s = dedupeLocationRepeats(normalizeDatesInProse(s));
  s = s
    .replace(/\(\s+/g, '(')
    .replace(/\[\s+/g, '[')
    .replace(/\s+([.,;:)\]])/g, '$1')
    .replace(/,(?=[A-Za-z(])/g, ', ')
    .replace(/;(?=\S)/g, '; ')
    .replace(/\s{2,}/g, ' ')
    .replace(/([.,;])\s*\1+/g, '$1')
    .replace(/^[.,;:\s-]+/, '')
    .trim();
  if (!s || isBannedNoiseText(s)) return '';
  return s;
}

const UPPERCASE_ACRONYMS = new Set([
  'PAN', 'GST', 'GSTIN', 'IMEI', 'DOB', 'PIN', 'IFSC', 'UPI', 'UTR',
  'RTO', 'RC', 'NOC', 'NDA', 'ITR', 'FIR', 'NCR', 'LLP', 'OPC',
  'MSME', 'FSSAI', 'KYC', 'OTP', 'EMI', 'TAN', 'CIN', 'DIN', 'HSN',
  'SAC', 'RAM', 'ROM', 'SSD', 'HDD', 'CPU', 'GPU', 'USB', 'LED', 'OLED',
  'AMOLED', 'TV', 'AC', 'UIDAI', 'PVC', 'PVT', 'LTD', 'HUF', 'POA', 'UT', 'NCT', 'ID',
  'BNC', 'SBI', 'PNB', 'HDFC', 'ICICI', 'BOB', 'BOI', 'RBI', 'SEBI',
  'CBSE', 'ICSE', 'ISC', 'IGNOU', 'NIOS', 'NTA', 'UPSC', 'SSC', 'IBPS',
  'IIT', 'IIM', 'NIT', 'IIIT', 'AIIMS', 'BHU', 'JNU', 'AMU', 'AKTU', 'UPTU',
  'KVS', 'NVS', 'DPS', 'GIC', 'GGIC', 'ITI', 'NCC', 'NSS', 'UGC', 'AICTE',
  'LIC', 'ESIC', 'EPFO', 'NHAI', 'PWD', 'BSNL', 'MTNL', 'DL', 'RML',
  'SDM', 'BDO', 'DM', 'SSP', 'SHO', 'DSP', 'CBI', 'CID',
  'MBA', 'BBA', 'BCA', 'MCA', 'LLB', 'LLM', 'MBBS', 'BDS', 'BTECH', 'MTECH', 'BSC', 'MSC', 'BCOM', 'MCOM', 'PHD'
]);

const LOWERCASE_CONSONANT_WORDS = new Set([
  'by', 'my', 'fly', 'try', 'dry', 'cry', 'why', 'shy', 'sky', 'fry', 'ply', 'spy', 'sly', 'sty',
  'gym', 'lynx', 'myth', 'sync', 'hymn', 'cyst', 'crypt', 'glyph', 'lymph', 'nymph', 'pygmy',
  'mr', 'ms', 'mrs', 'dr', 'st', 'nd', 'rd', 'th', 'vs', 'km', 'kg', 'gm', 'mg', 'ml', 'rs',
  'yr', 'yrs', 'no', 'nos', 'pt', 'pvt', 'ltd', 'sq', 'ft'
]);

const INDIAN_STATES_AND_UTS_NORMS = new Set([
  'andhrapradesh', 'arunachalpradesh', 'assam', 'bihar', 'chhattisgarh', 'chattisgarh',
  'goa', 'gujarat', 'haryana', 'himachalpradesh', 'jharkhand', 'karnataka', 'kerala',
  'madhyapradesh', 'maharashtra', 'manipur', 'meghalaya', 'mizoram', 'nagaland',
  'odisha', 'orissa', 'punjab', 'rajasthan', 'sikkim', 'tamilnadu', 'telangana',
  'tripura', 'uttarpradesh', 'uttarakhand', 'uttaranchal', 'westbengal',
  'andamanandnicobarislands', 'chandigarh', 'dadraandnagarhavelianddamananddiu',
  'dadraandnagarhaveli', 'damananddiu', 'delhi', 'newdelhi', 'nctofdelhi', 'nctdelhi',
  'jammuandkashmir', 'jammukashmir', 'ladakh', 'lakshadweep', 'puducherry', 'pondicherry'
]);

const PLACE_INSTITUTION_HEADWORDS = new Set([
  'college', 'university', 'institute', 'school', 'academy', 'polytechnic',
  'hospital', 'clinic', 'station', 'junction', 'airport', 'terminal', 'stand',
  'bank', 'branch', 'court', 'tehsil', 'district', 'collectorate',
  'nagar', 'colony', 'vihar', 'enclave', 'extension', 'market', 'bazar', 'bazaar',
  'chowk', 'chauraha', 'crossing', 'marg', 'gali', 'mohalla', 'road', 'highway',
  'sector', 'phase', 'garden', 'park', 'mandir', 'temple', 'masjid', 'gurudwara',
  'church', 'tower', 'plaza', 'mall', 'complex', 'bhawan', 'bhavan', 'sadan',
  'niwas', 'department', 'ministry', 'authority', 'board', 'council', 'commission'
]);

const PRE_HEADWORD_STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'at', 'on', 'to', 'for', 'by', 'from', 'with',
  'and', 'or', 'nor', 'but', 'as', 'per', 'via', 'this', 'that', 'these', 'those',
  'my', 'our', 'your', 'his', 'her', 'their', 'its', 'any', 'every', 'each', 'some',
  'such', 'said', 'nearest', 'local', 'concerned', 'issuing', 'original', 'duplicate',
  'near', 'opposite', 'behind', 'beside', 'inside', 'outside', 'towards', 'before', 'after',
  'into', 'onto', 'upon', 'under', 'over', 'above', 'below', 'between', 'among', 'through',
  'during', 'since', 'until', 'without', 'within', 'about', 'around', 'against', 'regarding',
  'including', 'submission', 'verification', 'application', 'purpose', 'reason', 'details',
  'document', 'certificate', 'report', 'affidavit', 'is', 'was', 'are', 'were', 'has', 'have',
  'had', 'submitted', 'issued', 'lost', 'misplaced', 'found', 'stolen', 'picked', 'taken'
]);

const POST_HEADWORD_TRIGGERS = new Set([
  'station', 'junction', 'airport', 'stand', 'tehsil', 'district', 'sector', 'phase', 'ward', 'block', 'branch'
]);

const POST_HEADWORD_STOPWORDS = new Set([
  'in', 'at', 'on', 'near', 'for', 'of', 'to', 'by', 'from', 'with', 'and', 'or',
  'the', 'a', 'an', 'was', 'is', 'were', 'are', 'has', 'had', 'have', 'been',
  'which', 'where', 'when', 'that', 'there', 'here', 'today', 'yesterday', 'earlier',
  'while', 'during', 'outside', 'inside', 'master', 'premises', 'area', 'limit', 'limits',
  'complaint', 'report', 'case', 'diary', 'office', 'authority', 'authorities', 'officials',
  'verified', 'confirmed', 'recorded', 'executed', 'registered', 'dated', 'located', 'situated'
]);

const LOWERCASE_CONNECTORS = new Set([
  'of', 'and', 'or', 'for', 'the', 'in', 'at', 'to', 'on', 'by', 'from', 'with', 'as', 'per', 'via', 'a', 'an'
]);

const COMMON_TYPO_REPLACEMENTS = [
  [/\bthife\b/gi, 'thief'],
  [/\btheif\b/gi, 'thief'],
  [/\bpokit\b/gi, 'pocket'],
  [/\bpockit\b/gi, 'pocket'],
  [/\bpocket\s+cut\b/gi, 'pocket was picked'],
  [/\bcut\s+my\s+pocket\b/gi, 'picked my pocket'],
  [/\bmy\s+pocket\s+was\s+cut\b/gi, 'my pocket was picked'],
  [/(?<!\ba\s)\bthief\s+picked\s+my\s+pocket\b/gi, 'a thief picked my pocket'],
  [/\b(\d[\d,]*)\s+cash\b/gi, '₹$1 in cash'],
  [/\band\s+(?:pan|pen)\s+lost\b/gi, 'along with my PAN Card were lost'],
  [/\b(?:pan|pen)\s*crd\b/gi, 'PAN Card'],
  [/\bpen\s*card\b/gi, 'PAN Card'],
  [/\bpen\s*(?:no\.?|number)\b/gi, 'PAN Number'],
  [/\bpancard\b/gi, 'PAN Card'],
  [/\bpan\s+card\b/gi, 'PAN Card'],
  [/\bpan\s*(?:no\.?|number)\b/gi, 'PAN Number'],
  [/\bpan\b/gi, 'PAN'],
  [/\b(?:adhar|aadhar|adhaar|addhar|aadhaar)\s*crd\b/gi, 'Aadhaar Card'],
  [/\b(?:adhar|aadhar|adhaar|addhar|aadhaar)\s*card\b/gi, 'Aadhaar Card'],
  [/\b(?:adhar|aadhar|adhaar|addhar)\b/gi, 'Aadhaar'],
  [/\bvoter\s*(?:id\s*)?crd\b/gi, 'Voter ID Card'],
  [/\bcrd\b/gi, 'Card'],
  [/\bgstin\b/gi, 'GSTIN'],
  [/\bgst\b/gi, 'GST'],
  [/\bimei\b/gi, 'IMEI'],
  [/\bdob\b/gi, 'DOB'],
  [/\bpin\s*code\b/gi, 'PIN Code'],
  [/\bpincode\b/gi, 'PIN Code'],
  [/\bifsc\b/gi, 'IFSC'],
  [/\bupi\b/gi, 'UPI'],
  [/\butr\b/gi, 'UTR'],
  [/\brto\b/gi, 'RTO'],
  [/\brc\b/gi, 'RC'],
  [/\bnoc\b/gi, 'NOC'],
  [/\bnda\b/gi, 'NDA'],
  [/\bitr\b/gi, 'ITR'],
  [/\bfir\b/gi, 'FIR'],
  [/\bncr\b/gi, 'NCR'],
  [/\bllp\b/gi, 'LLP'],
  [/\bopc\b/gi, 'OPC'],
  [/\bmsme\b/gi, 'MSME'],
  [/\bfssai\b/gi, 'FSSAI'],
  [/\bkyc\b/gi, 'KYC'],
  [/\bemi\b/gi, 'EMI'],
  [/\bduplicat\b/gi, 'duplicate'],
  [/\bdublicate\b/gi, 'duplicate'],
  [/\borigional\b/gi, 'original'],
  [/\borignal\b/gi, 'original'],
  [/\b(?:documnet|documet|doucment|doccument)\b/gi, 'document'],
  [/\b(?:certficate|cerificate|certificat|certfcte)\b/gi, 'certificate'],
  [/\b(?:affidavite|afidavit|affidevit)\b/gi, 'affidavit'],
  [/\b(?:agrement|agreemnt|aggreement|agreemnet)\b/gi, 'agreement'],
  [/\b(?:decration|declartion|decleration)\b/gi, 'declaration'],
  [/\b(?:scholarsip|scholership)\b/gi, 'scholarship'],
  [/\b(?:recived|recieved|receved)\b/gi, 'received'],
  [/\b(?:submision|submisson|submisston)\b/gi, 'submission'],
  [/\bsubmited\b/gi, 'submitted'],
  [/\bsubmiting\b/gi, 'submitting'],
  [/\b(?:spesially|specally)\b/gi, 'specially'],
  [/\bespeically\b/gi, 'especially'],
  [/\b(?:specificaly|specilically|specificly)\b/gi, 'specifically'],
  [/\bwitneses\b/gi, 'witnesses'],
  [/\bwitneseth\b/gi, 'witnesseth'],
  [/\bwitnes\b/gi, 'witness'],
  [/\b(?:devide|divice)\b/gi, 'device'],
  [/\b(?:warrenty|warenty)\b/gi, 'warranty'],
  [/\b(?:accesories|acessories|accessoris)\b/gi, 'accessories'],
  [/\b(?:conditon|condtion)\b/gi, 'condition'],
  [/\b(?:purchse|purchas|parchase)\b/gi, 'purchase'],
  [/\b(?:ammount|amout)\b/gi, 'amount'],
  [/\b(?:tranfer|transfar)\b/gi, 'transfer'],
  [/\bpermanant\b/gi, 'permanent'],
  [/\b(?:temparary|temperory)\b/gi, 'temporary'],
  [/\bseperate\b/gi, 'separate'],
  [/\b(?:adress|addres)\b/gi, 'address'],
  [/\b(?:maintanance|maintainance)\b/gi, 'maintenance'],
  [/\b(?:liabilty|liablity)\b/gi, 'liability'],
  [/\bresponsibilty\b/gi, 'responsibility'],
  [/\b(?:stollen|stolan)\b/gi, 'stolen'],
  [/\b(?:misplased|misplced)\b/gi, 'misplaced'],
  [/\b(?:identty|identiy)\b/gi, 'identity'],
  [/\b(?:verifcation|verificaton)\b/gi, 'verification'],
  [/\b(?:albari|almarah|almeera|almira)\b/gi, 'Almirah'],
  [/\bt\.?\s*v\.?(?=\s|,|\.|;|$)/gi, 'TV'],
  [/\b(\d+)\s+day\b(?!\s*(?:of|by|notice|period|grace))/gi, (_m, n) => (Number(n) === 1 ? `${n} Day` : `${n} Days`)],
  [/\b(\d+)\s+month\b(?!\s*(?:rent|notice|lock|agreement|tenure))/gi, (_m, n) => (Number(n) === 1 ? `${n} Month` : `${n} Months`)],
  [/\blate\s+payment\s+fees?\s+applies\b/gi, 'late payment fees apply'],
  [/\bvisite\s+rulls?\b/gi, 'visitor policy'],
  [/\bno\s+allowed\s+relatives\s+more\s+visit\s+in\s+one\s+day\s+one\s+day\s+max\s+visit\s+(\d+)\s+times?\.?/gi, 'Relative visits are restricted to a maximum of $1 visits per day.'],
  [/\bthe\s+who\s+will\s+pay\s*[—–\-:]?\s*/gi, 'Payment responsibility for '],
  [/\b(single|double|wooden|king|queen|sofa|box)\s+bad\b/gi, '$1 Bed'],
  [/\bbad\s+(?=(?:with\s+mattress|frame|set|almirah|almira|table|chair|sofa|ac|tv|fridge|fan|cooler|curtain|cupboard|wardrobe))/gi, 'Bed '],
  [/(?<=,\s*)\bbad\b(?=\s*(?:,|\.|;|$))/gi, 'Bed'],
  [/\b(?:autherized|authorisd|autorized)\b/gi, 'authorized'],
  [/\b(?:bussiness|busines)\b/gi, 'business'],
  [/\baccomodation\b/gi, 'accommodation'],
  [/\bcommision\b/gi, 'commission'],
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
  [/\bi\s+have\s+sale\b/gi, 'I have sold'],
  [/\bi\s+am\s+sell\b/gi, 'I am selling'],
  [/\bdont\b/gi, 'do not'],
  [/\bdidnt\b/gi, 'did not'],
  [/\bcant\b/gi, 'cannot'],
  [/\bwont\b/gi, 'will not'],
  [/\bisnt\b/gi, 'is not'],
  [/\barent\b/gi, 'are not'],
  [/\bwasnt\b/gi, 'was not'],
  [/\bwerent\b/gi, 'were not'],
  [/\bhasnt\b/gi, 'has not'],
  [/\bhavent\b/gi, 'have not'],
  [/\buse\s+py\b/gi, 'use for'],
  [/\bpy\b/gi, 'for'],
  [/\bplz\b/gi, 'please'],
  [/\bbcz\b/gi, 'because'],
  [/\bbcoz\b/gi, 'because'],
  [/\bdept\b/gi, 'Department'],
  [/\bschool\s+use\s+for\s+pan\s+card\s+for\s+scholarship\b/gi, 'school scholarship documentation and PAN Card verification'],
  [/\byes,\s*searched\s*thoroughly\s*but\s*no\s*police\s*complaint\s*yet\b/gi, 'conducted a thorough search, though no formal police complaint has been lodged thus far'],
  [/\bno\s*police\s*complaint\s*yet\b/gi, 'no formal police complaint has been lodged thus far'],
];

function preserveAcronymsCase(text) {
  return String(text || '').replace(/\b([A-Za-z]{2,8})\b/g, (word) => {
    const upper = word.toUpperCase();
    const lower = word.toLowerCase();
    if (UPPERCASE_ACRONYMS.has(upper)) return upper;
    if (upper === 'AADHAAR') return 'Aadhaar';
    if (upper === 'IPHONE') return 'iPhone';
    if (upper === 'IPAD') return 'iPad';
    if (upper === 'MACBOOK') return 'MacBook';
    if (/^[bcdfghjklmnpqrstvwxz]{2,4}$/.test(lower) && !LOWERCASE_CONSONANT_WORDS.has(lower)) {
      return upper;
    }
    return word;
  });
}

function capitalizeWordPreserveAcronym(word) {
  if (!word) return word;
  const cleanAlpha = word.replace(/[^A-Za-z]/g, '');
  if (!cleanAlpha) return word;
  const upper = cleanAlpha.toUpperCase();
  const lower = cleanAlpha.toLowerCase();
  if (UPPERCASE_ACRONYMS.has(upper)) return word.toUpperCase();
  if (upper === 'AADHAAR') return 'Aadhaar';
  if (upper === 'IPHONE') return 'iPhone';
  if (upper === 'IPAD') return 'iPad';
  if (upper === 'MACBOOK') return 'MacBook';
  if (/^[bcdfghjklmnpqrstvwxz]{2,4}$/.test(lower) && !LOWERCASE_CONSONANT_WORDS.has(lower)) {
    return word.toUpperCase();
  }
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function capitalizePlacesAndInstitutions(raw) {
  const s = String(raw || '');
  if (!s) return '';
  const tokens = s.split(/(\s+|[,;()]+)/);
  const wordIndices = [];
  for (let i = 0; i < tokens.length; i++) {
    if (/[A-Za-z]/.test(tokens[i]) && !/^[\s,;()]+$/.test(tokens[i])) {
      wordIndices.push(i);
    }
  }
  for (let pos = 0; pos < wordIndices.length; pos++) {
    const idx = wordIndices[pos];
    const tok = tokens[idx];
    const cleanAlpha = tok.replace(/[^A-Za-z]/g, '');
    const lower = cleanAlpha.toLowerCase();
    if (PLACE_INSTITUTION_HEADWORDS.has(lower)) {
      const prevIdx = pos > 0 ? wordIndices[pos - 1] : -1;
      const prevLower = prevIdx >= 0 ? tokens[prevIdx].replace(/[^A-Za-z]/g, '').toLowerCase() : '';
      const hasPreName = prevIdx >= 0 && !PRE_HEADWORD_STOPWORDS.has(prevLower);
      const nextIdx = pos + 1 < wordIndices.length ? wordIndices[pos + 1] : -1;
      const nextLower = nextIdx >= 0 ? tokens[nextIdx].replace(/[^A-Za-z]/g, '').toLowerCase() : '';
      const hasPostTriggerName =
        POST_HEADWORD_TRIGGERS.has(lower) && nextIdx >= 0 && !POST_HEADWORD_STOPWORDS.has(nextLower);
      if (hasPreName || hasPostTriggerName) {
        tokens[idx] = capitalizeWordPreserveAcronym(tok);
        if (hasPreName) {
          tokens[prevIdx] = capitalizeWordPreserveAcronym(tokens[prevIdx]);
          if (pos > 1) {
            const prev2Idx = wordIndices[pos - 2];
            const prev2Lower = tokens[prev2Idx].replace(/[^A-Za-z]/g, '').toLowerCase();
            if (!PRE_HEADWORD_STOPWORDS.has(prev2Lower) && tokens[prev2Idx].length >= 2) {
              tokens[prev2Idx] = capitalizeWordPreserveAcronym(tokens[prev2Idx]);
            }
          }
        }
        if (hasPostTriggerName) {
          tokens[nextIdx] = capitalizeWordPreserveAcronym(tokens[nextIdx]);
        }
      }
    }
  }
  return preserveAcronymsCase(tokens.join(''));
}

function formatPersonProperName(raw) {
  const s = cleanLegalProseText(raw);
  if (!s) return '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^https?:\/\//i.test(s)) return s;
  const words = s.split(/\s+/).filter(Boolean);
  return words.map((w, idx) => {
    const cleanAlpha = w.replace(/[^A-Za-z]/g, '');
    const upper = cleanAlpha.toUpperCase();
    if (new Set(['PVT', 'LTD', 'LLP', 'OPC', 'HUF', 'POA', 'BNC', 'SBI', 'PNB', 'HDFC', 'ICICI', 'RBI', 'GST', 'PAN', 'UIDAI']).has(upper)) {
      return w.toUpperCase();
    }
    if (upper === 'IPHONE') return 'iPhone';
    if (upper === 'IPAD') return 'iPad';
    if (upper === 'MACBOOK') return 'MacBook';
    if (/^(s\/o|d\/o|w\/o|c\/o)$/i.test(w)) return w.charAt(0).toUpperCase() + '/' + w.charAt(2).toLowerCase();
    if (/^m\/s$/i.test(w)) return 'M/s';
    const lower = w.toLowerCase();
    if (idx > 0 && LOWERCASE_CONNECTORS.has(lower)) return lower;
    if (w === lower || (w === w.toUpperCase() && cleanAlpha.length > 3)) {
      return lower.replace(/(^|[-'/])([a-z])/g, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);
    }
    return w;
  }).join(' ');
}

function isIndianStateSegment(seg) {
  const n = normKey(seg);
  return Boolean(n && INDIAN_STATES_AND_UTS_NORMS.has(n));
}

function reorderIndianAddressHierarchy(rawAddr) {
  let s = String(rawAddr || '').trim();
  if (!s) return '';
  let extractedPin = '';
  const pinMatch = s.match(/(?:[-–—,]\s*)?(?:pin\s*(?:code)?\s*[:.\-]?\s*)?(\b\d{6}\b)\s*$/i);
  if (pinMatch) {
    extractedPin = pinMatch[1];
    s = s.slice(0, pinMatch.index).replace(/[,\s-]+$/g, '').trim();
  }
  const rawSegments = s.split(',').map((p) => p.replace(/^[,\s-]+|[,\s]+$/g, '').trim()).filter(Boolean);
  const nonStateSegments = [];
  const stateSegments = [];
  const countrySegments = [];
  const seenNorm = new Set();
  for (const seg of rawSegments) {
    const n = normKey(seg);
    if (!n || seenNorm.has(n)) continue;
    seenNorm.add(n);
    if (n === 'india') countrySegments.push('India');
    else if (isIndianStateSegment(seg)) stateSegments.push(seg);
    else nonStateSegments.push(seg);
  }
  let out = [...nonStateSegments, ...stateSegments, ...countrySegments].join(', ').replace(/,\s*,+/g, ', ').trim();
  if (extractedPin && !normKey(out).includes(extractedPin)) {
    out = out ? `${out} - ${extractedPin}` : extractedPin;
  }
  return out;
}

function polishAddressLine(raw) {
  let s = cleanLegalProseText(raw);
  if (!s) return '';
  s = reorderIndianAddressHierarchy(dedupeLocationRepeats(s));
  s = s.split(/(\s+|,\s*)/).map((part, idx) => {
    if (!part || /^\s+$|^,\s*$/.test(part)) return part;
    const cleanAlpha = part.replace(/[^A-Za-z]/g, '');
    if (!cleanAlpha) return part;
    const upper = cleanAlpha.toUpperCase();
    if (new Set(['NCR', 'DL', 'UP', 'MP', 'HP', 'UK', 'UT', 'PIN', 'BNC', 'PWD', 'NHAI']).has(upper)) return part.toUpperCase();
    if (idx > 0 && LOWERCASE_CONNECTORS.has(part.toLowerCase())) return part.toLowerCase();
    if (part === part.toLowerCase() || (part === part.toUpperCase() && cleanAlpha.length > 3)) {
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    }
    return part;
  }).join('');
  return s.replace(/\s{2,}/g, ' ').replace(/\s+([,])/g, '$1').trim();
}

function polishUserSubmittedProse(rawText) {
  let s = stripInlinePricingTags(cleanLegalProseText(rawText));
  if (!s) return '';
  const formattedDate = formatDateDDMMYYYY(s);
  if (formattedDate) return formattedDate;
  if (/^[A-Z0-9\-\/]+$/.test(s) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^https?:\/\//i.test(s)) return s;
  for (const [pattern, replacement] of COMMON_TYPO_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  s = capitalizePlacesAndInstitutions(
    preserveAcronymsCase(
      dedupeLocationRepeats(normalizeDatesInProse(s))
        .replace(/\bi\b/g, 'I')
        .replace(/\(\s+/g, '(')
        .replace(/\[\s+/g, '[')
        .replace(/\s+([.,;:)\]])/g, '$1')
        .replace(/,(?=[A-Za-z(])/g, ', ')
        .replace(/;(?=\S)/g, '; ')
        .replace(/(:)(?!\/\/|\d{2}\b)(?=[A-Za-z(₹])/g, '$1 ')
        .replace(/\.([A-Z][a-z]{2,})/g, '. $1')
        .replace(/([.?!]\s+)([a-z])/g, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`)
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
  );
  if (s && /^[a-z]/.test(s) && !/^(?:iPhone|iPad|iOS|macOS|eBay)\b/.test(s)) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

function polishParticularValue(label, rawText) {
  const s = cleanLegalProseText(rawText);
  if (!s) return '';
  if (/^[A-Z0-9\-\/]+$/.test(s) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^https?:\/\//i.test(s)) return s;
  const formattedDate = formatDateDDMMYYYY(s);
  if (formattedDate) return formattedDate;
  const lblLower = String(label || '').toLowerCase();
  if (/\b(?:pan|aadhaar|aadhar|gstin|cin|llpin|tan|imei|serial|chassis|engine|registration|folio|passport|voter|dl|licence|license|account|ifsc|utr|phone|mobile|tel|email|pin\s*code|pincode)\b/i.test(lblLower)) {
    return s;
  }
  if (/\b(?:address|residential|permanent|premises|property\s*location|site\s*address|location|place|city|town|district|state|venue|handover|colony|locality)\b/i.test(lblLower)) {
    return polishAddressLine(s);
  }
  if (/\b(?:father|mother|husband|spouse|witness|signatory|deponent|applicant|seller|buyer|purchaser|landlord|tenant|lessor|lessee)\b/i.test(lblLower) || /\bname\b/i.test(lblLower)) {
    return formatPersonProperName(s);
  }
  return polishUserSubmittedProse(s);
}

function isGenericRolePlaceholderName(val) {
  const s = String(val ?? '').trim();
  if (!s) return true;
  return /^(?:first\s*party|second\s*party|seller|buyer|purchaser|tenant|lessee|landlord|lessor|deponent|declarant|executant|acceptor|vendor|client|service\s*provider|disclosing\s*party|receiving\s*party|partner|witness(?:\s*\d+)?|authorized\s*signatory|not\s*provided|n\/?a)$/i.test(s);
}

function resolveWitnessSelection(orderLike, submittedWitnesses = []) {
  const o = (orderLike && typeof orderLike === 'object') ? orderLike : {};
  const raw = (o.rawPayload && typeof o.rawPayload === 'object')
    ? o.rawPayload
    : (o.raw_payload && typeof o.raw_payload === 'object')
      ? o.raw_payload
      : o;
  const orig = (raw.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object') ? raw.originalReceivedPayload : {};
  const ld = (o.legalData && typeof o.legalData === 'object') ? o.legalData : {};
  const blocks = (raw.Blocks || raw.blocks || orig.Blocks || orig.blocks || o.Blocks || o.blocks || {});
  const b5 = (blocks.block5_witness_verification_and_meta || {});
  const formData = (raw.formData || raw.fields || raw.answers || {});

  const optOutFlags = [
    ld.noWitness, ld.noWitnesses, ld.skipWitnesses, ld.withoutWitnesses,
    raw.noWitness, raw.noWitnesses, raw.skipWitnesses, raw.withoutWitnesses,
    b5.noWitness, b5.noWitnesses, formData.noWitness, formData.noWitnesses
  ];
  if (optOutFlags.some((v) => v === true || /^(?:true|yes)$/i.test(String(v || '').trim()))) {
    return { includeWitnesses: false, explicitlyOptedOut: true, explicitlyOptedIn: false };
  }

  const boolOrStrCandidates = [
    ld.includeWitnesses,
    raw.includeWitnesses, raw.addWitnesses, raw.withWitnesses, raw.wantWitnesses,
    raw.needWitnesses, raw.requireWitnesses, raw.witnessRequired, raw.witnessOption, raw.witnessSelection,
    b5.includeWitnesses, b5.addWitnesses, b5.withWitnesses, b5.witnessRequired, b5.witnessOption,
    formData.includeWitnesses, formData.addWitnesses, formData.withWitnesses, formData.witnessRequired, formData.witnessOption,
    orig.includeWitnesses, orig.addWitnesses, orig.withWitnesses, orig.witnessRequired
  ];

  let explicitlyOptedOut = false;
  let explicitlyOptedIn = false;
  for (const val of boolOrStrCandidates) {
    if (val === undefined || val === null || val === '') continue;
    if (val === false) {
      explicitlyOptedOut = true;
      break;
    }
    if (val === true) {
      explicitlyOptedIn = true;
      continue;
    }
    const s = String(val).trim().toLowerCase();
    if (/^(?:no|false|none|without\s*witness(?:es)?|no\s*witness(?:es)?|skip|not\s*required|opt\s*out)$/i.test(s)) {
      explicitlyOptedOut = true;
      break;
    }
    if (/(?:^|\b)(?:yes|true|with\s*witness(?:es)?|include|required|opt\s*in)\b/i.test(s) && !/without\s*witness/i.test(s)) {
      explicitlyOptedIn = true;
    }
  }
  if (explicitlyOptedOut) {
    return { includeWitnesses: false, explicitlyOptedOut: true, explicitlyOptedIn: false };
  }
  const hasSubmitted = Array.isArray(submittedWitnesses) && submittedWitnesses.length > 0;
  return {
    includeWitnesses: hasSubmitted || explicitlyOptedIn,
    explicitlyOptedOut: false,
    explicitlyOptedIn
  };
}

function stripJsonCodeFences(raw) {
  const s = String(raw || '').trim();
  if (!s) return '{}';
  const fenced = s.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) return s.slice(firstBrace, lastBrace + 1);
  return s;
}

function classifyGeminiError(err) {
  const msg = String(err?.message || err || 'Gemini legal drafting call failed');
  const status = Number(err?.status || err?.statusCode || 0);
  if (status === 429 || /\b429\b|rate\s*limit|resource_exhausted|quota/i.test(msg)) {
    return { code: 'RATE_LIMITED', message: msg, retryable: true };
  }
  if (/timed?\s*out|timeout|etimedout|deadline/i.test(msg)) {
    return { code: 'TIMEOUT', message: msg, retryable: true };
  }
  if (status === 502 || status === 503 || status === 504 || /\b(?:502|503|504)\b|unavailable|overloaded|econnreset|socket|fetch\s*failed|network/i.test(msg)) {
    return { code: 'UPSTREAM_ERROR', message: msg, retryable: true };
  }
  if (/json|parse|unexpected\s*token/i.test(msg)) {
    return { code: 'PARSE_ERROR', message: msg, retryable: true };
  }
  return { code: 'UPSTREAM_ERROR', message: msg, retryable: false };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isGenericBoilerplateClauses(clauses) {
  if (!Array.isArray(clauses) || clauses.length === 0) return false;
  const joined = clauses.map((c) => `${String(c?.title || '')} ${String(c?.body || '')}`).join(' ');
  return (
    /\ba\s+certain\s+original\s+document\b/i.test(joined) ||
    /\ba\s+certain\s+(?:document|instrument|property)\b/i.test(joined) ||
    /\boriginal\s+official\s+document\b/i.test(joined) ||
    /\bused\s+legal\s+document\b/i.test(joined) ||
    /platform\s+neutrality|agreed\s*(?:&|and)\s*confirmed\s*:\s*platform/i.test(joined) ||
    /\[(?:insert|specify|enter|your)[^\]]*\]/i.test(joined)
  );
}

function shouldDiscardPrebuiltPreamble(preambleText, authoritativeDob, boilerplateClausesDetected, expectedHints = {}) {
  const text = normalizeDatesInProse(String(preambleText || '').trim());
  if (!text) return false;
  if (/\ba\s+certain\s+original\s+document\b/i.test(text)) return true;
  if (boilerplateClausesDetected) return true;
  if (/\baged\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/i.test(text)) return true;

  const textNorm = normKey(text);
  const relClean = cleanLegalProseText(String(expectedHints?.relativeName || ''));
  if (relClean && relClean.length >= 3) {
    const relNorm = normKey(relClean);
    if (relNorm && !textNorm.includes(relNorm)) return true;
  }
  const addrClean = cleanLegalProseText(String(expectedHints?.address || ''));
  if (addrClean && (/[0-9,]/.test(addrClean) || addrClean.length > 22)) {
    const hasDetailedPin = addrClean.match(/\b\d{6}\b/)?.[0];
    if (hasDetailedPin && !text.includes(hasDetailedPin)) return true;
    const addrTokens = addrClean.split(/[\s,.\-]+/).map((t) => normKey(t)).filter((t) => t.length >= 4);
    const localTokens = addrTokens.slice(0, Math.max(1, addrTokens.length - 2));
    if (localTokens.length > 0 && !localTokens.some((tok) => textNorm.includes(tok))) return true;
  }

  const rawDob = String(authoritativeDob || '').trim();
  const expectedDob = formatDateDDMMYYYY(rawDob) || rawDob;
  if (expectedDob) {
    const dobYearMatch = expectedDob.match(/\b(19\d{2}|20\d{2})\b/);
    if (dobYearMatch) {
      const expectedYear = dobYearMatch[1];
      if (!text.includes(expectedDob) && !text.includes(expectedYear)) return true;
    } else if (/^\d{1,3}$/.test(expectedDob)) {
      const hasDobContext = /\b(?:aged|dob|date\s*of\s*birth|birth|जन्म)\b/i.test(text);
      if (hasDobContext && !text.includes(expectedDob)) return true;
    }
  }
  return false;
}

const SPLIT_ADDRESS_LABEL_NORMS = new Set([
  'houseno', 'houseflatno', 'flatno', 'doorno', 'plotno', 'buildingname', 'apartment',
  'street', 'streetname', 'road', 'roadname', 'lane', 'landmark', 'nearby',
  'area', 'locality', 'colony', 'sector', 'village', 'tehsil', 'taluka',
  'city', 'town', 'district', 'citydistrict', 'pincode', 'pin', 'postalcode', 'zipcode',
  'residentialaddress', 'permanentaddress', 'currentaddress', 'fulladdress', 'address'
]);

const SPLIT_ADDRESS_SLOT_PATTERNS = [
  { slot: 'pincode', re: /\b(?:pin\s*code|pincode|postal\s*code|zip\s*code|zip)\b|^pin$/i },
  { slot: 'line1', re: /\b(?:house|flat|apartment|apt|door|plot|building|bldg|tower|floor|room|shop|unit|suite|khasra|khatauni|address\s*line\s*1)\b/i },
  { slot: 'street', re: /\b(?:street|road|lane|marg|gali|chowk|avenue|highway|sector\s*road|address\s*line\s*2)\b/i },
  { slot: 'landmark', re: /\b(?:landmark|near\s*by|opposite|adj(?:acent)?)\b/i },
  { slot: 'locality', re: /\b(?:locality|area|colony|sector|phase|ward|mohalla|nagar|vihar|enclave|village|gram|post\s*office|tehsil|taluka|block|sub\s*district)\b/i },
  { slot: 'city', re: /\b(?:city|town|district|dist|municipality)\b/i },
  { slot: 'state', re: /\b(?:state|state\s*\/?\s*ut|province)\b/i }
];

function entrySignature(entry) {
  return `${normKey(entry.key || entry.question)}::${normKey(entry.answer)}`;
}

function isCurrencyOrNonAddressValue(val) {
  const s = String(val || '').trim();
  if (!s) return true;
  if (/^(?:₹|rs\.?|inr)\s*\d[\d,.]*(?:\s*\/-)?$/i.test(s)) return true;
  if (/^\d{1,5}(?:\.\d+)?$/.test(s)) return true;
  return false;
}

function classifyAddressEntry(entry) {
  if (!entry || entry.kind !== 'field' || isMissingPlaceholderValue(entry.answer)) return null;
  const combined = `${entry.key || ''} ${entry.question || ''}`;
  const pageCtx = `${entry.pageTitle || ''} ${entry.key || ''} ${entry.question || ''}`.toLowerCase();
  if (
    /\b(?:lost|loss|incident|birth|execution|verification|jurisdiction|police\s*station|newspaper|court|stamp|duty|rent|deposit|maintenance|price|amount|payable|total|fee|charge|addon|add-on|tenure|duration|period|notice|lock[\s-]*in|sq\.?\s*ft|square\s*feet|carpet\s*area|built[\s-]*up|furnish|witness\s*(?:option|addon|fee|sign)|submission|show\s*status|purpose\s*of\s*tenancy|utility|electricity|water\s*bill|visitor|late\s*fee|interest|percentage|percent)\b/i.test(
      combined
    )
  ) {
    return null;
  }
  if (isCurrencyOrNonAddressValue(entry.answer)) return null;
  let slot = null;
  if (/\b(?:full\s*address|residential\s*address|permanent\s*address|current\s*address|registered\s*address|premises\s*address|property\s*address|correspondence\s*address)\b|^address$/i.test(combined.trim())) {
    slot = 'full';
  } else {
    for (const pat of SPLIT_ADDRESS_SLOT_PATTERNS) {
      if (pat.re.test(combined)) {
        slot = pat.slot;
        break;
      }
    }
  }
  if (!slot) return null;
  let scope = 'party1';
  if (/\bwitness\s*2\b/i.test(pageCtx)) scope = 'witness2';
  else if (/\bwitness(?:\s*1)?\b/i.test(pageCtx)) scope = 'witness1';
  else if (/\b(?:property|premises|rented|leased|shop|office|commercial|business|site|registered\s*office|scheduled)\b/i.test(pageCtx)) {
    scope = 'premises';
  } else if (/\b(?:party\s*2|second\s*party|tenant|lessee|buyer|purchaser|receiving\s*party|counterparty|vendor|service\s*provider)\b/i.test(pageCtx)) {
    scope = 'party2';
  }
  return { scope, slot };
}

function mergeAddressSegments(parts, pincode) {
  const cleanCandidates = [];
  let detectedPin = String(pincode || '').replace(/[^0-9A-Za-z-]/g, '').trim();
  for (const p of parts || []) {
    let val = cleanLegalProseText(String(p || '').replace(/^[,\s-]+|[,\s]+$/g, ''));
    val = val.replace(/^(?:(?:₹|rs\.?|inr)\s*\d[\d,.]*(?:\s*\/-)?\s*[,;\-–—]+\s*)+/i, '').trim();
    if (!val || isMissingPlaceholderValue(val) || isCurrencyOrNonAddressValue(val)) continue;
    const pinMatch = val.match(/(?:[-–—,]\s*)?(?:pin\s*(?:code)?\s*[:.\-]?\s*)?(\b\d{6}\b)\s*$/i);
    if (pinMatch) {
      if (!detectedPin) detectedPin = pinMatch[1];
      const stripped = val.slice(0, pinMatch.index).replace(/[,\s-]+$/g, '').trim();
      if (stripped) val = stripped;
    }
    if (val) cleanCandidates.push(val);
  }
  const nonStateCandidates = cleanCandidates.filter((c) => !isIndianStateSegment(c));
  const stateCandidates = cleanCandidates.filter((c) => isIndianStateSegment(c));
  const prioritizedNonState = nonStateCandidates
    .map((val, idx) => ({
      val,
      idx,
      rich: (val.match(/,/g) || []).length >= 2 || (/[0-9]/.test(val) && /,/.test(val)) ? 2 : /[,0-9]/.test(val) ? 1 : 0
    }))
    .sort((a, b) => {
      if (a.rich !== b.rich) return b.rich - a.rich;
      if (a.rich > 0 && b.val.length !== a.val.length) return b.val.length - a.val.length;
      return a.idx - b.idx;
    })
    .map((x) => x.val);
  const cleanParts = [];
  const seenLower = new Set();
  for (const val of [...prioritizedNonState, ...stateCandidates]) {
    const normVal = normKey(val);
    if (!normVal || seenLower.has(normVal)) continue;
    if (cleanParts.some((prev) => normKey(prev).includes(normVal))) continue;
    seenLower.add(normVal);
    cleanParts.push(val);
  }
  let combined = reorderIndianAddressHierarchy(cleanParts.join(', ').replace(/,\s*,+/g, ', ').trim());
  if (detectedPin && detectedPin.length >= 4 && !normKey(combined).includes(normKey(detectedPin))) {
    combined = combined ? `${combined} - ${detectedPin}` : detectedPin;
  }
  return combined;
}

function assembleSplitAddresses(entries) {
  const makeBucket = () => ({ line1: [], street: [], landmark: [], locality: [], city: [], state: [], sigs: [], nonStateCount: 0 });
  const pushUniquePart = (arr, val) => {
    const nv = normKey(val);
    if (!nv) return;
    if (!arr.some((x) => normKey(x) === nv)) arr.push(val);
  };
  const buckets = {
    party1: makeBucket(),
    party2: makeBucket(),
    premises: makeBucket(),
    witness1: makeBucket(),
    witness2: makeBucket()
  };
  for (const entry of entries || []) {
    const cls = classifyAddressEntry(entry);
    if (!cls) continue;
    const b = buckets[cls.scope];
    const ans = cleanLegalProseText(entry.answer);
    if (!ans || isMissingPlaceholderValue(ans)) continue;
    if (cls.slot === 'full') {
      if (!b.full || ans.length > b.full.length) b.full = ans;
    } else if (cls.slot === 'pincode') {
      if (!b.pincode) b.pincode = ans;
    } else if (cls.slot === 'landmark') {
      const lm = /^(?:near|opp(?:osite)?|behind|adj(?:acent)?|beside)\b/i.test(ans) ? ans : `Near ${ans}`;
      pushUniquePart(b.landmark, lm);
    } else {
      pushUniquePart(b[cls.slot], ans);
    }
    b.sigs.push(entrySignature(entry));
    if (cls.slot !== 'state') b.nonStateCount += 1;
  }
  const consumedEntrySignatures = new Set();
  const finalizeBucket = (b) => {
    if (!b.full && b.nonStateCount === 0) return { fullAddress: '', pincode: '' };
    const orderedParts = b.full
      ? [b.full, ...b.line1, ...b.street, ...b.landmark, ...b.locality, ...b.city, ...b.state]
      : [...b.line1, ...b.street, ...b.landmark, ...b.locality, ...b.city, ...b.state];
    const fullAddress = mergeAddressSegments(orderedParts, b.pincode);
    if (fullAddress) b.sigs.forEach((sig) => consumedEntrySignatures.add(sig));
    return { fullAddress, pincode: b.pincode || '' };
  };
  const p1 = finalizeBucket(buckets.party1);
  const p2 = finalizeBucket(buckets.party2);
  const prem = finalizeBucket(buckets.premises);
  const w1 = finalizeBucket(buckets.witness1);
  const w2 = finalizeBucket(buckets.witness2);
  const assembledList = [];
  if (p1.fullAddress) assembledList.push({ scope: 'First Party / Deponent Residential Address', fullAddress: p1.fullAddress });
  if (p2.fullAddress) assembledList.push({ scope: 'Second Party Address', fullAddress: p2.fullAddress });
  if (prem.fullAddress) assembledList.push({ scope: 'Premises / Property Address', fullAddress: prem.fullAddress });
  if (w1.fullAddress) assembledList.push({ scope: 'Witness 1 Address', fullAddress: w1.fullAddress });
  if (w2.fullAddress) assembledList.push({ scope: 'Witness 2 Address', fullAddress: w2.fullAddress });
  return {
    party1FullAddress: p1.fullAddress,
    party1Pincode: p1.pincode,
    party2FullAddress: p2.fullAddress,
    party2Pincode: p2.pincode,
    premisesFullAddress: prem.fullAddress,
    witness1Address: w1.fullAddress,
    witness2Address: w2.fullAddress,
    assembledList,
    consumedEntrySignatures
  };
}

function findAuthoritativeViewField(entries, keyPatterns) {
  for (const pat of keyPatterns || []) {
    const found = (entries || []).find((e) => e.kind === 'field' && (pat.test(e.key || '') || pat.test(e.question || '')));
    if (found && found.answer && !isMissingPlaceholderValue(found.answer)) return String(found.answer).trim();
  }
  return '';
}

function stripQuestionPromptPrefix(rawQ) {
  return cleanLegalProseText(rawQ)
    .replace(/^(?:please\s+)?(?:enter|specify|provide|select|mention|state|write|give|fill)\s+(?:the\s+|your\s+)?/i, '')
    .replace(/^(?:what|which)\s+(?:is|are|was|were)\s+(?:the\s+|your\s+)?/i, '')
    .replace(/^(?:details?|particulars?|description)\s+of\s+(?:the\s+)?/i, '')
    .replace(/^(?:whether|do\s+you|have\s+you|has\s+the|are\s+you|is\s+the|did\s+you|will\s+you|can\s+the)\s+/i, '')
    .replace(/\?+$/g, '')
    .trim();
}

function lowerFirst(str) {
  if (!str) return '';
  if (/^[A-Z]{2,}/.test(str)) return str;
  return str.charAt(0).toLowerCase() + str.slice(1);
}

function deriveClauseTopicTitle(text, category) {
  const lower = String(text || '').toLowerCase();
  if (/\b(18|majority|major|competent)\b/.test(lower)) return 'Age & Legal Competency';
  if (/\b(stolen|lawful\s*owner|clear\s*title|encumbrance|rightful)\b/.test(lower)) return 'Ownership & Clear Title';
  if (/\b(inspect|condition|working|as-is)\b/.test(lower)) return 'Inspection & Condition';
  if (/\b(data\s*privacy|personal\s*data|factory\s*reset|wipe)\b/.test(lower)) return 'Data Privacy & Erasure';
  if (/\b(jurisdiction|governing\s*law|dispute|courts?)\b/.test(lower)) return 'Governing Law & Jurisdiction';
  if (/\b(true|correct|knowledge|conceal|truth)\b/.test(lower)) return 'Truth & Non-Concealment';
  if (/\b(indemnif|liab|harm|risk)\b/.test(lower)) return 'Risk & Indemnification';
  return category === 'affidavit' ? 'Solemn Affirmation' : category === 'noc' ? 'Condition of No Objection' : 'Covenant';
}

function synthesizeNaturalClauseFromEntry(entry, category) {
  const isAff = category === 'affidavit';
  const isNoc = category === 'noc';
  const lead = isAff ? 'That ' : '';
  if (entry.kind === 'declaration') {
    const cleanQ = polishUserSubmittedProse(entry.question);
    if (!cleanQ) return null;
    const body = isAff && !/^(that|i)\b/i.test(cleanQ) ? `That ${lowerFirst(cleanQ)}` : cleanQ;
    return { title: deriveClauseTopicTitle(cleanQ, category), body: /[.।]$/.test(body) ? body : `${body}.` };
  }
  const topicClean = stripQuestionPromptPrefix(entry.question) || cleanLegalProseText(entry.question);
  const ans = polishUserSubmittedProse(entry.answer);
  if (!topicClean || !ans) return null;
  const titleCaseTopic = topicClean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  const topicLower = lowerFirst(topicClean);
  if (/^(yes|confirmed|true)$/i.test(ans)) {
    return { title: titleCaseTopic, body: `${lead}it is hereby affirmed and confirmed that ${topicLower} applies and stands verified in the affirmative.` };
  }
  if (/^(no|false)$/i.test(ans)) {
    return { title: titleCaseTopic, body: `${lead}it is expressly declared that ${topicLower} is not applicable ("No") as per true facts.` };
  }
  const wordCount = ans.split(/\s+/).filter(Boolean).length;
  const hasClauseVerb = /\b(is|are|was|were|has|have|had|shall|will|agreed|lost|paid|residing|born|working|studying|carried|executed|authorized|undertake|declare)\b/i.test(ans);
  if (wordCount >= 5 && hasClauseVerb) {
    const body = isAff
      ? (/^(that|i)\b/i.test(ans) ? ans : `That for ${topicLower}, ${lowerFirst(ans)}`)
      : (isNoc ? `I confirm that for ${topicLower}, ${lowerFirst(ans)}` : ans);
    return { title: titleCaseTopic, body: /[.।]$/.test(body) ? body : `${body}.` };
  }
  if (/\b(?:purpose|reason|cause|ground|objective|intention)\b/i.test(topicClean)) {
    return { title: titleCaseTopic, body: `${lead}the ${topicLower} is expressly stated to be ${lowerFirst(ans)}.` };
  }
  if (/\b(?:date|period|duration|tenure|year|month|day|gap|validity|effective)\b/i.test(topicClean)) {
    return { title: titleCaseTopic, body: `${lead}the ${topicLower} is duly recorded as ${ans}.` };
  }
  if (/\b(?:amount|fee|price|rent|deposit|income|turnover|salary|value|consideration|compensation|sum|cost)\b/i.test(topicClean)) {
    return { title: titleCaseTopic, body: `${lead}the ${topicLower} stands fixed and recorded at ${ans}.` };
  }
  if (/\b(?:institution|school|college|university|company|employer|organization|organisation|bank|department|office|authority)\b/i.test(topicClean)) {
    return { title: titleCaseTopic, body: `${lead}the concerned ${topicLower} is ${ans}.` };
  }
  if (/\b(?:number|no|id|registration|serial|imei|chassis|engine|account|ifsc|license|licence|certificate|reference)\b/i.test(topicClean)) {
    return { title: titleCaseTopic, body: `${lead}the ${topicLower} bears reference/particulars ${ans}.` };
  }
  if (/^who\s+will\s+pay\b/i.test(topicClean)) {
    const item = topicClean.replace(/^who\s+will\s+pay\s*[—–\-:]?\s*/i, '').trim() || 'applicable charges';
    return {
      title: `Payment of ${item}`,
      body: `${lead}charges towards ${lowerFirst(item)} shall be borne and paid by the ${ans}.`
    };
  }
  if (/\b(?:visitor|visite)\s*(?:rule|rull|policy)\b/i.test(topicClean)) {
    return {
      title: 'Visitor Policy & House Rules',
      body: `${lead}with respect to visitors and guests, ${/^[A-Z]/.test(ans) ? lowerFirst(ans) : ans}`
    };
  }
  const body = isAff
    ? `That the ${topicLower} stands recorded on oath as ${ans}.`
    : isNoc
    ? `That the ${topicLower} is confirmed as ${ans}.`
    : `${topicClean.charAt(0).toUpperCase()}${topicClean.slice(1)}: ${ans}.`;
  return { title: titleCaseTopic, body };
}

function syncVerificationClauseCount(verificationClause, totalClauses, category, verificationPlace, stateName, verificationDate) {
  if (category !== 'affidavit' && category !== 'declaration') return '';
  const n = Math.max(1, Math.floor(totalClauses || 1));
  const raw = cleanLegalProseText(verificationClause);
  const formattedVerDate = formatDateDDMMYYYY(verificationDate) || normalizeDatesInProse(verificationDate) || getTodayDDMMYYYY();
  if (!raw) {
    if (category === 'affidavit') {
      const placePart = formatPlaceAndState(verificationPlace, stateName, 'comma');
      const paraRef = n === 1 ? 'paragraph 1' : `paragraphs 1 to ${n}`;
      return `VERIFICATION: Verified at ${placePart || 'the place of execution'} on this ${formattedVerDate} that the contents of ${paraRef} of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom.`;
    }
    return '';
  }
  let synced = normalizeDatesInProse(raw).replace(
    /\b(paragraphs?|paras?|clauses?)\s*(\d+)\s*(?:to|[-–—])\s*\d+\b/gi,
    (_m, word, startNum) => (n === 1 ? `${word.replace(/s$/i, '')} 1` : `${word} ${startNum} to ${n}`)
  );
  if (n > 1) {
    synced = synced.replace(/\b(paragraph|para|clause)\s+1\b(?!\s*(?:to|[-–—]))/gi, (_m, w) => `${w}s 1 to ${n}`);
  }
  if (category === 'affidavit' && !/^verification\s*:/i.test(synced)) {
    synced = `VERIFICATION: ${synced}`;
  }
  return synced;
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

  if (/\b(noc|no\s*objection|no-objection|consent\s*letter)\b/i.test(titleParts)) return 'noc';
  if (/\b(affidavit|sworn\s*statement|deponent|on\s*oath)\b/i.test(titleParts)) return 'affidavit';
  if (
    /\b(declaration|consent\s*form|consent\s*agreement|video\s*release|audio\s*release|release\s*form|self[\s-]declaration|proprietorship\s*declaration|undertaking|indemnity\s*bond|authority\s*letter)\b/i.test(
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
    /\b(agreement|contract|lease|rent|leave\s*and\s*license|nda|non-disclosure|freelancer|vendor|sponsorship|co-founder|cofounder|sale|purchase|mou|memorandum|partnership\s*deed|power\s*of\s*attorney)\b/i.test(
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

const GENERIC_DOC_TYPE_VALUES = /^(?:affidavit|noc|agreement|declaration|deed|legal|custom_document|residential|commercial)$/i;
const VAGUE_ORIGINAL_DOC_RE = /\b(?:my|the\s+(?:said|aforesaid|above\s*mentioned)|a\s+certain|the|said)\s+(?:original|lost|misplaced|missing)\s+(?:official\s+)?document(?!\s+(?:affidavit|form|application|complaint|report|number|details|notice|declaration))\b|\bthe\s+(?:said|aforesaid)\s+document(?!\s+(?:affidavit|form|application|complaint|report|number|details|notice|declaration))\b|\boriginal\s+official\s+document\b/gi;

function extractSubmittedDocumentSubject(entries, hints) {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const findDocNameVal = (patterns) => {
    for (const pat of patterns) {
      const found = safeEntries.find(
        (e) =>
          e.kind === 'field' &&
          (pat.test(e.key || '') || pat.test(e.question || '')) &&
          !isMissingPlaceholderValue(e.answer) &&
          !GENERIC_DOC_TYPE_VALUES.test(String(e.answer).trim())
      );
      if (found) return String(found.answer).trim();
    }
    return '';
  };

  let rawDocName = findDocNameVal([
    /lostdocumentname/i, /lost\s*document\s*name/i, /name\s*of\s*(?:the\s*)?lost\s*document/i,
    /which\s*document/i, /document\s*(?:lost|misplaced|missing)/i, /^lost\s*document$/i,
    /^missing\s*document$/i, /original\s*document\s*(?:name|type)?/i,
    /lost\s*(?:item|certificate|card|record)(?:\s*name|\s*type)?/i,
    /^(?:document|certificate|id|card)\s*(?:name|type)$/i,
    /lostdocname|missingdocument|documentname|docname|certificatename/i
  ]);

  let rawDocNumber = findAuthoritativeViewField(safeEntries, [
    /lostdocumentnumber/i, /lost\s*document\s*(?:number|no\.?|id|ref)/i,
    /lost.*document.*(?:no|num|number)/i, /lostdoc(?:num|no)/i,
    /^(?:document|certificate|roll|registration|policy|folio|serial|reference|passport|licence|license|rc|dl|card)\s*(?:number|no\.?|id)$/i,
    /\b(?:document|certificate|roll|registration)\s*(?:number|no\.?)\b/i,
    /documentnumber|docnumber|docno|certificatenumber|rollnumber|registrationnumber|cardnumber/i
  ]);

  const rawDocDetails = polishUserSubmittedProse(
    findAuthoritativeViewField(safeEntries, [
      /lostdocumentdetails/i, /lost\s*document\s*details/i, /particulars\s*of\s*(?:the\s*)?(?:lost\s*)?document/i
    ])
  );

  let docName = polishUserSubmittedProse(rawDocName);
  let docNumber = String(rawDocNumber || '').trim();
  const combinedHintText = `${docName} ${rawDocDetails} ${hints?.docTitle || ''}`;
  if (!docName && rawDocDetails) {
    const knownDocMatch = rawDocDetails.match(/\b(PAN\s*Card|Aadhaar\s*Card|Voter\s*ID|Driving\s*Licen[cs]e|Passport|Mark\s*sheet|Degree\s*Certificate|Share\s*Certificate|Sale\s*Deed|Registration\s*Certificate|RC\s*Book)\b/i);
    if (knownDocMatch) docName = polishUserSubmittedProse(knownDocMatch[1]);
  }
  if (!docNumber && /\bpan\b/i.test(combinedHintText)) {
    docNumber = findAuthoritativeViewField(safeEntries, [/\bpan\s*(?:card\s*)?(?:number|no\.?)\b/i, /^pan$/i, /^pannumber$/i]) || String(hints?.pan || '').trim();
  }
  if (!docNumber && /\b(?:aadhaar|aadhar)\b/i.test(combinedHintText)) {
    docNumber = findAuthoritativeViewField(safeEntries, [/\b(?:aadhaar|aadhar)\s*(?:card\s*)?(?:number|no\.?)\b/i, /^aadhaar$/i, /^aadhaarnumber$/i]) || String(hints?.aadhaar || '').trim();
  }
  if (!docNumber && rawDocDetails) {
    const codeMatch = rawDocDetails.match(/\b([A-Z]{5}\d{4}[A-Z]|[A-Z]{2,5}[0-9A-Z/-]{4,})\b/);
    if (codeMatch) docNumber = codeMatch[1];
  }
  docName = docName.replace(/^(?:my|the|said)\s+/i, '').replace(/^original\s+/i, '').trim();
  return { docName, docNumber, docDetails: rawDocDetails };
}

function refineClausesWithDocumentSpecifics(clauses, entries, hints) {
  if (!Array.isArray(clauses) || clauses.length === 0) return [];
  const { docName, docNumber } = extractSubmittedDocumentSubject(entries, hints);
  if (!docName && !docNumber) return clauses;

  const docNameNorm = normKey(docName);
  const docNumNorm = normKey(docNumber);
  let introducedFirst = clauses.some((c) => {
    const n = normKey(`${c.title || ''} ${c.body || ''}`);
    return (!docNameNorm || n.includes(docNameNorm)) && (!docNumNorm || n.includes(docNumNorm));
  });

  const buildReplacement = (matchedPhrase, clauseAlreadyHasNum) => {
    const lower = String(matchedPhrase || '').toLowerCase();
    const prefix = lower.startsWith('my ') ? 'my original ' : 'the said original ';
    const labelPart = docName || 'document';
    const includeNumber = Boolean(docNumber && !clauseAlreadyHasNum);
    const numSuffix = includeNumber
      ? introducedFirst
        ? ` (No. ${docNumber})`
        : ` (bearing Document No. ${docNumber})`
      : '';
    introducedFirst = true;
    return `${prefix}${labelPart}${numSuffix}`;
  };

  return clauses.map((c) => {
    const body = String(c.body || '');
    const clauseNorm = normKey(body);
    const hasName = Boolean(docNameNorm && clauseNorm.includes(docNameNorm));
    const hasNum = Boolean(docNumNorm && clauseNorm.includes(docNumNorm));

    if ((hasName && (hasNum || !docNumber)) || !VAGUE_ORIGINAL_DOC_RE.test(body)) {
      VAGUE_ORIGINAL_DOC_RE.lastIndex = 0;
      return c;
    }
    VAGUE_ORIGINAL_DOC_RE.lastIndex = 0;

    let updatedBody = body.replace(VAGUE_ORIGINAL_DOC_RE, (match) => buildReplacement(match, hasNum));
    if (docNumber) {
      const escapedNum = docNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      updatedBody = updatedBody.replace(
        new RegExp(`\\((?:bearing\\s+Document\\s+)?No\\.\\s+${escapedNum}\\)\\s*(?:\\(\\s*(?:bearing\\s+)?(?:Document(?:\\/Reference)?\\s*)?No\\.?\\s*${escapedNum}\\s*\\)|bearing\\s+Document(?:\\/Reference)?\\s*No\\.?\\s*${escapedNum})`, 'gi'),
        `bearing Document/Reference No. ${docNumber}`
      );
    }

    return {
      ...c,
      body: updatedBody.replace(/\s{2,}/g, ' ').trim()
    };
  });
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

function stripLeadingClauseNumber(txt) {
  let out = String(txt || '').trim();
  for (let k = 0; k < 4; k++) {
    const next = out
      .replace(/^\s*(?:(?:clause|covenant|affirmation|para(?:graph)?|point|item)\s*)?\d+\s*[.):\-–—]+\s*/i, '')
      .replace(/^\s*(?:clause|covenant|affirmation|para(?:graph)?|point|item)\s*\d+\b\s*:?\s*/i, '')
      .trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

const STAMP_OR_HEADER_LEAK_TITLE_RE =
  /^(?:stamp\s*duty\s*(?:paid\s*by|amount|value|mode|option)|stamp\s*paper\s*(?:value|amount|mode|option)|e[\s-]*stamp\s*(?:value|mode)|state\s*\/?\s*union\s*territory|document\s*category|total\s*price|total\s*payable(?:\s*post[\s-]*delivery(?:\s*\(inr\))?)?|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|witness\s*add[\s-]*on|with\s*witness\s*sign(?:\s*\([^)]*\))?|submission\s*kind|show\s*status|order\s*id|submitted\s*(?:date|time|timestamp))$/i;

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
    if (
      isBannedNoiseText(rawBody) ||
      /total\s*(?:amount\s*)?payable\s*post[\s-]*delivery|with\s*witness\s*sign|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|submission\s*kind|\+\s*(?:₹|rs\.?)\s*49\s*optional|\bmandatory\s+yes\s*49\b/i.test(`${rawTitle} ${rawBody}`)
    ) {
      continue;
    }

    let cleanBody = stripLeadingClauseNumber(polishUserSubmittedProse(rawBody));
    let cleanTitle = stripLeadingClauseNumber(polishUserSubmittedProse(rawTitle));

    cleanBody = cleanBody
      .replace(/^the\s+who\s+will\s+pay\s*[—–\-:]?\s*/i, 'Payment responsibility for ')
      .replace(/\s+is\s+specifically\s+agreed\s+and\s+recorded\s+as\s+/gi, ': ')
      .trim();

    if (!cleanBody || isBannedNoiseText(cleanBody)) continue;
    if (isBannedNoiseKey(cleanTitle) || STAMP_OR_HEADER_LEAK_TITLE_RE.test(cleanTitle)) {
      if (
        STAMP_OR_HEADER_LEAK_TITLE_RE.test(cleanTitle) ||
        /^(?:that\s+)?(?:the\s+)?stamp\s*(?:duty|paper)\s*(?:paid\s*by|value|amount|mode)\b/i.test(cleanBody)
      ) {
        continue;
      }
      cleanTitle = '';
    }
    if (/^(?:that\s+)?(?:the\s+)?stamp\s*duty\s*(?:paid\s*by|is\s+paid\s+by)\b/i.test(cleanBody)) continue;
    if (/^(?:total\s*payable|with\s+witness\s+sign|recommended\s+minimum\s+(?:state\s+)?stamp\s*duty|submission\s*kind)/i.test(cleanBody)) continue;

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

function sanitizePayloadForAi(input, depth = 0, insideFormBlock = false) {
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
    const mapped = input.slice(0, 60).map((item) => sanitizePayloadForAi(item, depth + 1, insideFormBlock)).filter((v) => !isEmptyVal(v));
    return mapped.length > 0 ? mapped : undefined;
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (v === undefined || v === null || v === '') continue;
      const nk = normKey(k);
      if (AI_SKIP_KEYS.has(nk) || (nk !== 'answer' && isBannedNoiseKey(k))) continue;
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

  const addrCls = classifyAddressEntry(entry);
  if (addrCls && (searchableNorm.includes(aNorm) || (polishedNorm && searchableNorm.includes(polishedNorm)))) {
    return true;
  }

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
    const aCleanRaw = cleanLegalProseText(normalizedBool) || normalizedBool;
    const aClean = formatDateDDMMYYYY(aCleanRaw) || normalizeDatesInProse(aCleanRaw);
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
      const inspectNode = (node, depth = 0) => {
        if (!node || typeof node !== 'object' || depth > 4) return;
        if (Array.isArray(node)) {
          node.forEach((f) => {
            if (!f || typeof f !== 'object') return;
            const rawKey = String(f.key || f.fieldKey || f.name || f.id || '');
            const q = String(f.question || f.label || f.fieldLabel || f.topic || f.title || f.name || f.key || '');
            const v = f.answer ?? f.value ?? f.fieldValue ?? f.selectedValue ?? f.response;
            if (q && v !== undefined && v !== null) {
              if (typeof v === 'object') {
                inspectNode(v, depth + 1);
              } else {
                const strVal = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
                pushCleanEntry(secName || `Page ${pages.length + 1}`, rawKey, q, strVal, entries);
              }
            } else {
              inspectNode(f, depth + 1);
            }
          });
        } else {
          if (node.question || node.label || node.fieldLabel || node.topic) {
            const rawKey = String(node.key || node.fieldKey || node.name || node.id || '');
            const q = String(node.question || node.label || node.fieldLabel || node.topic || node.title || '');
            const v = node.answer ?? node.value ?? node.fieldValue ?? node.selectedValue ?? node.response;
            if (q && v !== undefined && v !== null && typeof v !== 'object') {
              const strVal = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
              pushCleanEntry(secName || `Page ${pages.length + 1}`, rawKey, q, strVal, entries);
              return;
            }
          }
          for (const [k, v] of Object.entries(node)) {
            const nk = normKey(k);
            if (AI_SKIP_KEYS.has(nk) || (nk !== 'answer' && isBannedNoiseKey(k)) || ['title', 'heading', 'sectionname', 'pagetitle', 'sectiontitle', 'proofdocument', 'stampdata', 'esignstatus'].includes(nk)) continue;
            if (v && typeof v === 'object') {
              inspectNode(v, depth + 1);
            } else if (v !== null && v !== undefined) {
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
  const pickWitnessFlat = (idx, suffixes) => {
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

function buildCategoryBlueprintInstruction(category) {
  switch (category) {
    case 'affidavit':
      return `MANDATORY INSTRUMENT CATEGORY: SWORN AFFIDAVIT (Strictly Unilateral — NEVER use Agreement / Bilateral formatting)
- Dynamically infer the exact Indian Affidavit style directly from the form title and submitted View pages (Name Change, Address Proof, DOB Correction, Educational Gap, Lost Document, Income/Residence, Anti-Ragging, Single Girl Child, Signature Mismatch, General Sworn Affidavit).
- documentTitle: Formal uppercase Affidavit title reflecting the exact submitted purpose.
- statutoryArticle: Relevant Indian statute/reference if applicable (e.g., "Indian Oaths Act, 1969 • Art. 4 Indian Stamp Act").
- preambleText: Authentic first-person Deponent opening weaving ALL non-empty personal/identity fields and complete assembled residential address with EXACT character-for-character DOB/Age/PAN/Aadhaar fidelity: "I, [Full Name], [S/o|D/o|W/o Father/Husband Name], [Date of Birth / aged ...], [residing at complete assembled address], do hereby solemnly affirm and declare on oath at [Place], [State] on this [Date] as under:"
- recital: "" (or concise 1-line background only if needed).
- operativeHeading: "SOLEMN STATEMENTS ON OATH:"
- clauses: Crisp numbered first-person paragraphs ("1.", "2."...) starting naturally with "That I ..." / "That ..." weaving 100% of every non-empty substantive View detail into formal, spotless Indian legal English.
  • FORBIDDEN: NEVER write robotic lines ("That regarding [Field], it is affirmed/confirmed that..."), vague placeholders ("a certain original document"), or unedited typos/Hinglish!
- particularsTable: Concise 4 to 7 short core factual pairs ONLY (never repeat Deponent Name/DOB/Father/Address/Verification City, never dump split address pieces like "House No"/"Street"/"City"/"PIN", and never put long narrative paragraphs inside table cells).
- verificationClause: MANDATORY — "VERIFICATION: Verified at [City/Place] on this [Date] that the contents of paragraphs 1 to [N] of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom." where [N] EXACTLY equals the count of clauses generated.
- closingStatement: "Solemnly affirmed and signed by the Deponent at [Place] on [Date]."
- includeSecondParty MUST be false.`;
    case 'noc':
      return `MANDATORY INSTRUMENT CATEGORY: NO OBJECTION CERTIFICATE (NOC)
- Dynamically adapt to the exact Indian NOC format submitted (Landlord NOC for GST / Trade License / Business Registration, Owner NOC for Vehicle / Property / Utility Meter / Passport / Society, Employer/Parent NOC).
- documentTitle: Specific uppercase NOC title reflecting exact submitted purpose.
- preambleText: Formal opening weaving ALL non-empty issuer/assembled premises/applicant fields: "TO WHOMSOEVER IT MAY CONCERN — I, [Owner Name], owner/lawful holder of premises situated at [Complete Assembled Address], do hereby state and confirm that I have no objection to [Applicant/Business Name] using the said premises for [Purpose]..."
- operativeHeading: "TERMS & CONDITIONS OF NO OBJECTION:"
- clauses: Spotless numbered conditions & validity clauses weaving 100% of every non-empty submitted View detail in polished formal legal English.
- particularsTable: Concise 4 to 7 short factual rows (never duplicate Preamble/Verification fields or split address parts).
- verificationClause: "".
- includeSecondParty MUST be false.`;
    case 'declaration':
      return `MANDATORY INSTRUMENT CATEGORY: STATUTORY DECLARATION / CONSENT / RELEASE FORM
- Dynamically adapt to the exact instrument (Sole Proprietorship Declaration, Old Vehicle Sale & Purchase Declaration, Self-Declaration, Video / Audio / Media Consent & Release Form, Indemnity Undertaking, Custom Declaration).
- documentTitle: Formal uppercase Declaration / Release title matching exact transaction.
- preambleText: Authoritative Declarant opening weaving ALL submitted non-empty identifiers and assembled address with exact date/DOB/ID fidelity.
- operativeHeading: "NOW THIS DECLARATION RECORDS AND CONFIRMS AS FOLLOWS:"
- clauses: Crisp, polished operative paragraphs capturing 100% of every submitted View detail across ALL pages in spotless legal English.
- particularsTable: Concise 4 to 7 short factual rows (never duplicate Party fields, split address pieces, or long narrative paragraphs).`;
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
  • RENT / LEASE / LEAVE & LICENSE CONSISTENCY: Use consistent terminology throughout ("LANDLORD / LESSOR" & "TENANT / LESSEE" for Rent/Lease/Tenancy; use "LICENSOR" & "LICENSEE" ONLY if explicitly Leave and License). NEVER mix OWNER, LESSOR, LESSEE, and LICENSEE in the same agreement!
  • DISTINGUISH DATES CLEARLY: Clearly state Agreement/Execution Date separately from Tenancy Commencement Date and Tenure.
  • CRITICAL AGREEMENT ACCURACY: NEVER write vague phrases like "the used Legal Document — [Model]"! Always state the exact item/device/category (e.g., "the used Mobile Phone / Gadget — Samsung A03 (IMEI / Serial No.: ...)").
  • NATURAL PROSE (NO RAW FORM DUMPS): Fix furnishing/rule typos cleanly ("Bad" -> "Bed", "Albari" -> "Almirah", "T.V" -> "TV", "5 Day" -> "5 Days", "late Payment Fees applies" -> "late payment fees apply", informal visitor rules -> crisp formal Visitor Policy clause). NEVER write "The who Will Pay — ...", "is specifically agreed and recorded as", or raw "Purpose of Tenancy (Specific)" dumps.
  • ZERO PRICING / PLATFORM / ADD-ON LEAKS: NEVER include "Total Payable Post-Delivery (INR)", "total price", "With Witness Sign (+₹49 Optional)", "Mandatory Yes 49+", "submissionKind", "Recommended Minimum State Stamp Duty", "showStatus", or platform disclaimers anywhere.
- particularsTable: Concise 5 to 8 short factual rows for key commercial/asset/property terms, furnishings, fixtures, and boundaries (never duplicate Party details, split address pieces, pricing/add-on meta, or long narrative paragraphs).
- verificationClause: "".
- includeSecondParty MUST be true.
- closingStatement: Set to "IN WITNESS WHEREOF, the First Party and the Second Party have executed and signed this Agreement at [Place] on [Date]." by default; ONLY append "in the presence of the witnesses named below" when includeWitnesses is explicitly TRUE.`;
  }
}

export async function structureLegalDraftWithGemini(orderData, options = {}) {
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
    return { aiFormatted: false, orderData, error: 'Invalid orderData payload.', errorCode: 'INVALID_INPUT' };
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
  const stateName = formatPersonProperName(cleanLegalProseText(String(orderData.legalData?.state || orderData.state || 'Delhi'))) || 'Delhi';
  const rawVerPlace =
    findAuthoritativeViewField(allViewEntries, [/verification\s*(?:city|place)/i]) ||
    cleanLegalProseText(String(orderData.legalData?.executionPlace || ''));
  const verificationPlace = formatPersonProperName(rawVerPlace) || stateName || 'New Delhi';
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
   - ALWAYS name the exact submitted document, asset, device category, model, vehicle, property, or reference number directly inside numbered clauses (NEVER write "the used Legal Document" or "my original document").
   - STRICTLY BANNED: NEVER write robotic filler ("That regarding [Field]..."), platform neutrality/disclaimer text inside Payment Mode or clauses, or double numbering ("1. 1.").
3. INDIAN ADDRESS ORDER, ZERO DUPLICATE CITY/STATE & STRICT DD/MM/YYYY DATES (CRITICAL):
   - ALWAYS preserve permanent residential address spelling verbatim while ordering Indian address hierarchy naturally: House/Locality, City, State - PIN (e.g., "Mainpuri, Uttar Pradesh - 205001", NEVER "Uttar Pradesh, Mainpuri - 205001").
   - NEVER repeat a city or state name twice (NEVER output "Uttar Pradesh, Uttar Pradesh", "Uttar Pradesh (Uttar Pradesh)", or "New Delhi, New Delhi"!). Use the exact formatted execution location \`${formattedExecLoc}\` when city equals state.
   - Format EVERY calendar date strictly as DD/MM/YYYY (day first, then month, then 4-digit year, e.g., 14/12/2026) across preambleText, verificationClause, closingStatement, clauses, and particularsTable. NEVER output YYYY-MM-DD dates anywhere.
4. SPLIT-ADDRESS ASSEMBLY (CRITICAL):
   - Use the consolidated full address(es) from \`assembledAddresses\` cleanly in Preamble / Party Introductions / Scheduled Premises / Witness blocks.
   - NEVER dump separate address parts ("House No", "Street", "Locality", "PIN Code") as leftover rows in \`particularsTable\` or extra clauses!
5. EXACT FACTUAL CONSISTENCY & VERIFICATION SYNC:
   - \`completeViewFormPages\` is the authoritative source of truth. Copy EVERY Date of Birth (in DD/MM/YYYY), date, year, document number, PAN, Aadhaar, phone, ₹ amount, and location CHARACTER-FOR-CHARACTER identically everywhere.
   - In \`verificationClause\` (for Affidavits/Verified Declarations), ensure "paragraphs 1 to [N]" matches the EXACT final count of items in your \`clauses\` array.
6. CONCISE SCHEDULE & CLEAN OUTPUT:
   - Keep \`particularsTable\` concise (4 to 8 short key-value factual rows max so it fits cleanly without spilling). Put furnishings/fixtures/boundaries concisely inside \`particularsTable\` (Schedule) and narrative covenants inside numbered \`clauses\`.
   - NEVER output "Not Provided", "Not Applicable", "N/A", "TBD", "Unknown", "None", "Nil", "____", "[Insert ...]", raw metadata flags ("(Mandatory)", "Ticked (Checked)", "Terms Responses", "Is Above18", "Page Number", "Section Title", "Total Price", "Total Payable Post-Delivery", "+₹49 Optional", "With Witness Sign", "Recommended Minimum State Stamp Duty", "Mandatory Yes 49", "submissionKind", "showStatus", "cot_har_..."), invented ₹500 stamp duty, or platform indemnity / Platform Neutrality text.
   - ALWAYS capitalize personal names properly (e.g., "vignesh kumar" -> "Vignesh Kumar", "ankit" -> "Ankit", "ramesh" -> "Ramesh") while preserving exact user spelling.
   - NEVER prepend currency values (like "₹100, ") to any address.
7. STRUCTURAL FLAGS:
   - WITNESSES: \`includeWitnesses\` MUST be ${presence.witnessSelection.includeWitnesses ? 'TRUE (include ALL submitted or opted-in witnesses cleanly, including father/husband name, phone, email, address, profession if given)' : 'FALSE — witnesses were NOT selected/submitted. Set includeWitnesses = false and DO NOT mention witnesses or write "in the presence of the witnesses named below" in closingStatement or anywhere else'}.
   - SECOND PARTY: \`hasSubmittedSecondParty\` is ${presence.hasSubmittedSecondParty ? 'TRUE' : presence.docCategory === 'agreement' ? 'TRUE (bilateral agreement: treat as First Party and Second Party)' : 'FALSE (set includeSecondParty = false and never write Second Party)'}.
   - PROPERTY TERMS: \`hasSubmittedPropertyTerms\` is ${presence.hasSubmittedPropertyTerms ? 'TRUE' : 'FALSE (set includePropertySchedule = false)'}.`;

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

  const prompt = `Draft the complete, contradiction-free, court-ready Indian ${presence.docCategory.toUpperCase()} document in structured JSON. Format ALL dates strictly as DD/MM/YYYY, explicitly name exact submitted documents/assets and their ID numbers inside clauses (never vague "my original document"), rewrite rough user inputs into spotless legal English, use \`assembledAddresses\` intact (never fragment House/City/PIN rows), keep dates/DOBs/IDs 100% consistent, match Verification paragraph count to final clauses count, and weave 100% of \`completeViewFormPages\` cleanly:\n\n${JSON.stringify(promptPayload, null, 2)}`;

  const timeoutMs = Math.max(3000, Number(options.timeoutMs) || DEFAULT_GEMINI_TIMEOUT_MS);
  const modelsToTry = options.singleAttempt ? ['gemini-4-hydrogen'] : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const overallDeadline = Date.now() + timeoutMs;

  let parsedResult = null;
  let usedModel = '';
  let lastError = '';
  let lastErrorCode = 'UPSTREAM_ERROR';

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

      let timer;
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

        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Gemini legal drafting timed out after ${callRemaining}ms`)), callRemaining);
        });

        const response = await Promise.race([apiPromise, timeoutPromise]);
        const rawText = stripJsonCodeFences(response?.text || '{}');
        const candidateParsed = JSON.parse(rawText);
        const candidateClauses = deduplicateAndCleanClauses(
          Array.isArray(candidateParsed?.clauses)
            ? candidateParsed.clauses.map((c, idx) => ({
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
      } catch (err) {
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
    const aiClauses = parsed.__cleanedClauses;

    const cleanedParticulars = Array.isArray(parsed.particularsTable)
      ? parsed.particularsTable
          .filter((r) => r && r.label && r.value && !isMissingPlaceholderValue(r.value))
          .map((r) => {
            const lbl = cleanLegalProseText(String(r.label));
            return {
              label: lbl,
              value: polishParticularValue(lbl, String(r.value)),
            };
          })
          .filter((r) => {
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

    const p1Hints = existingLegal.party1 || orderData.party1 || {};
    const expectedAddrHint = mergeAddressSegments([p1Hints.address, p1Hints.fullAddress, assembledAddrs.party1FullAddress], p1Hints.pincode || assembledAddrs.party1Pincode);
    let cleanPreamble = polishUserSubmittedProse(String(parsed.preambleText || ''));
    if (shouldDiscardPrebuiltPreamble(cleanPreamble, viewDobOrAge, false, {
      relativeName: p1Hints.relativeName || p1Hints.fatherName || p1Hints.fatherHusbandName,
      address: expectedAddrHint,
      fullName: p1Hints.fullName || orderData.clientName
    })) {
      cleanPreamble = '';
    }

    const cleanRecital = polishUserSubmittedProse(String(parsed.recital || ''));
    const cleanOpHeading = cleanLegalProseText(String(parsed.operativeHeading || ''));
    const rawVerification =
      presence.docCategory === 'affidavit' || presence.docCategory === 'declaration'
        ? polishUserSubmittedProse(String(parsed.verificationClause || ''))
        : '';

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

    const extraDeclClauses = [];
    const seenTableLabels = new Set(cleanedParticulars.map((r) => normKey(r.label)));

    const CORE_HEADER_SKIP_NORMS = new Set([
      'state', 'stateut', 'stateorut', 'jurisdictionstate', 'documentcategory',
      'stampdutyvalue', 'stampdutyamount', 'stamppapervalue', 'stampvalue', 'stampamount', 'stampduty',
      'stampdutypaidby', 'stamppaidby', 'dutypaidby', 'costpaidby', 'stamppapermode', 'stamppaperoverride',
      'executiondate', 'executionplace', 'executioncity', 'executionstate',
      'verificationcity', 'verificationstate', 'verificationplace', 'verificationdate',
      'fullname', 'name', 'fatherhusbandname', 'fatherorhusbandname', 'fathername', 'husbandname', 'relativename',
      'age', 'dob', 'dateofbirth', 'birthdate', 'ageordob', 'deponentdob', 'pan', 'pannumber', 'aadhaar', 'aadhaarnumber',
      'phone', 'mobile', 'mobilenumber', 'contactnumber', 'email', 'emailaddress',
      'address', 'fulladdress', 'residentialaddress', 'permanentaddress', 'currentaddress', 'pincode', 'city', 'entitytype'
    ]);

    for (const entry of allViewEntries) {
      if (assembledAddrs.consumedEntrySignatures.has(entrySignature(entry))) continue;
      if (CORE_HEADER_SKIP_NORMS.has(normKey(entry.key)) || CORE_HEADER_SKIP_NORMS.has(normKey(entry.question))) continue;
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

    const nextLegalData = {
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
        clausesCount: finalClauses.length,
      },
    };
  } catch (parseErr) {
    return {
      aiFormatted: false,
      orderData,
      error: 'Failed to parse Gemini legal draft response: ' + (parseErr?.message || 'Invalid JSON'),
      errorCode: 'PARSE_ERROR',
    };
  }
}
