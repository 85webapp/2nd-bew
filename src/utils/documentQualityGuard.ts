/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Final Legal Document Quality & Auto-Polish Guard (ZERO AI, ZERO warnings)
 * Runs silently AFTER AI proofreading and fact restoration so every final
 * instrument (Agreements, Affidavits, NOCs, Sub-NOCs, Declarations) is spotless
 * and immediately ready to print/download/e-sign.
 *
 * Automatically fixes:
 * - Double consecutive words ("the the", "DEPONENT DEPONENT", "is is", etc.)
 * - Duplicate headings, roles, entityTypes, signatories, clauses, schedule rows,
 *   and witnesses
 * - Repeated back-to-back phrases/names inside party introductions & titles
 * - Double/nested brackets ((...)), [[...]], {{...}}, and broken punctuation
 * - Common legal/English spelling mistakes & typos (masking emails, URLs, PAN,
 *   Aadhaar, phone numbers, dates, and numeric IDs so facts are NEVER altered)
 * - Grammar slips (pluralization after numbers, a/an articles, standalone "i",
 *   common legal preposition/verb slips, acronym casing)
 * - Duplicate Indian state names ("Delhi, Delhi", "UP (UP)")
 * - Affidavit / Declaration verification paragraph counts matching final clauses
 */

import type { FormattedLegalA4Document } from './formatDocumentTypes';
import { collapseDuplicateParens, stripOuterParens } from './legalDocumentHelpers';

const LEGAL_TYPO_MAP: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:affidavid|afidavit|affidavite|affadavit)\b/gi, 'affidavit'],
  [/\b(?:agreemnt|aggrement|agrement|agreemet|aggriment)\b/gi, 'agreement'],
  [/\b(?:deponant|deponet|deponnent)\b/gi, 'deponent'],
  [/\b(?:landloard|landlrod|landord)\b/gi, 'landlord'],
  [/\b(?:tenent|tennat|teneant)\b/gi, 'tenant'],
  [/\b(?:lisence|liense|licencse)\b/gi, 'license'],
  [/\b(?:noitce|notic)\b/gi, 'notice'],
  [/\b(?:securty|secuirty|secuity)\b/gi, 'security'],
  [/\b(?:deposite|deopsit|depopsit)\b/gi, 'deposit'],
  [/\b(?:maintanance|maintenence|maintainance|maintance)\b/gi, 'maintenance'],
  [/\b(?:adress|addres|adres|adddress)\b/gi, 'address'],
  [/\b(?:recieve|recevie)\b/gi, 'receive'],
  [/\b(?:recieved|recevied)\b/gi, 'received'],
  [/\b(?:reciept|recipt)\b/gi, 'receipt'],
  [/\boccured\b/gi, 'occurred'],
  [/\boccassion\b/gi, 'occasion'],
  [/\bseperate\b/gi, 'separate'],
  [/\b(?:indemnfiy|indemify|indeminfy)\b/gi, 'indemnify'],
  [/\b(?:goverment|govermnet|govrnment)\b/gi, 'government'],
  [/\b(?:jurisdicion|jurisdiciton|juridiction)\b/gi, 'jurisdiction'],
  [/\b(?:verificaton|verifiction|varification)\b/gi, 'verification'],
  [/\b(?:decleration|declartion|declaraton)\b/gi, 'declaration'],
  [/\b(?:statment|statemnt|statemet)\b/gi, 'statement'],
  [/\b(?:signeture|signautre|signatue)\b/gi, 'signature'],
  [/\b(?:witnes|wittness|witenss)\b/gi, 'witness'],
  [/\b(?:premisis|premisses|premsies)\b/gi, 'premises'],
  [/\bboundry\b/gi, 'boundary'],
  [/\bboundries\b/gi, 'boundaries'],
  [/\b(?:albari|almara|almari)\b/gi, 'almirah'],
  [/\b(?:visite\s*rull|visite\s*rule|visit\s*rull|visiting\s*rull)\b/gi, 'visitor rule'],
  [/\bcommencment\b/gi, 'commencement'],
  [/\b(?:terminaton|terminaiton|termintion)\b/gi, 'termination'],
  [/\b(?:paraghraph|paragrah|pargraph|paragrph)\b/gi, 'paragraph'],
  [/\b(?:documnet|docuemnt|documet)\b/gi, 'document'],
  [/\b(?:certficate|certifcate|certificte)\b/gi, 'certificate'],
  [/\b(?:autherized|authorisd|autorized)\b/gi, 'authorized'],
  [/\b(?:resedential|residencial|residental)\b/gi, 'residential'],
  [/\b(?:commerical|commercal|comercial)\b/gi, 'commercial'],
  [/\b(?:electricty|eletricity|electrcity)\b/gi, 'electricity'],
  [/\b(?:furnture|funiture|furnituer)\b/gi, 'furniture'],
  [/\bequipement\b/gi, 'equipment'],
  [/\b(?:vehical|vechile|vehcile)\b/gi, 'vehicle'],
  [/\b(?:guarentee|garantee|guaranatee)\b/gi, 'guarantee'],
  [/\b(?:acknowlege|aknowledge|acknowedge)\b/gi, 'acknowledge'],
  [/\baccomodation\b/gi, 'accommodation'],
  [/\b(?:bussiness|buisness|busines)\b/gi, 'business'],
  [/\b(?:compnay|comapny|comany)\b/gi, 'company'],
  [/\b(?:propritor|propreitor|proprieter)\b/gi, 'proprietor'],
  [/\bsolemnely\b/gi, 'solemnly'],
  [/\b(?:affrim|afirm)\b/gi, 'affirm'],
  [/\b(?:trutful|turthful)\b/gi, 'truthful'],
  [/\b(?:knowlege|knowledg|knowldge)\b/gi, 'knowledge'],
  [/\b(?:belive|beleive)\b/gi, 'believe'],
  [/\bconserned\b/gi, 'concerned'],
  [/\bthier\b/gi, 'their'],
  [/\buntill\b/gi, 'until'],
  [/\brefered\b/gi, 'referred'],
  [/\btransfered\b/gi, 'transferred'],
  [/\bsubmited\b/gi, 'submitted'],
  [/\bexecutedd\b/gi, 'executed'],
  [/\b(?:neccessary|necesary|neccesary)\b/gi, 'necessary'],
  [/\b(?:responsibilty|responsiblity|responsability)\b/gi, 'responsibility'],
  [/\bobligaton\b/gi, 'obligation'],
  [/\bpenality\b/gi, 'penalty'],
  [/\b(?:liabilty|liablity)\b/gi, 'liability'],
  [/\bherebye\b/gi, 'hereby'],
  [/\b(?:wheras|whereass)\b/gi, 'whereas'],
  [/\btherfore\b/gi, 'therefore'],
  [/\b(?:includng|inlcuding)\b/gi, 'including'],
  [/\bexcpet\b/gi, 'except'],
  [/\bbehalfs\b/gi, 'behalf'],
  [/\bdamge\b/gi, 'damage'],
  [/\breapir\b/gi, 'repair'],
  [/\b(?:mounth|motnh)\b/gi, 'month'],
  [/\b(?:aadhar|adhar)\s+card\b/gi, 'Aadhaar Card'],
  [/\b(?:aadhar|adhar)\b/gi, 'Aadhaar'],
  [/\bpan\s+card\b/gi, 'PAN Card'],
  [/\bpin\s+code\b/gi, 'PIN Code'],
  [/\bt\.?v\.?(?=\s|,|\.|$)/gi, 'TV']
];

const UPPER_ACRONYMS: ReadonlyArray<string> = [
  'GSTIN', 'FSSAI', 'IFSC', 'IMEI', 'MSME', 'GST', 'CIN', 'DOB',
  'UPI', 'UTR', 'RTO', 'NOC', 'NDA', 'ITR', 'FIR', 'NCR', 'LLP',
  'OPC', 'EMI', 'KYC', 'PAN', 'RC'
];

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Delhi', 'New Delhi', 'Chandigarh', 'Puducherry', 'Jammu and Kashmir', 'Ladakh'
];

function preserveCase(original: string, replacement: string): string {
  if (!original) return replacement;
  if (original === original.toUpperCase() && original !== original.toLowerCase()) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && original.slice(1) === original.slice(1).toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function normAlphaNum(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const INDIVIDUAL_ENTITY_TYPE_RE =
  /^(?:individual|natural\s*person|person|self|single\s*individual|an?\s+individual)$/i;

/**
 * Returns true when an entityType represents a natural person / individual.
 * On legal instruments, Entity Type should only appear for non-individual entities
 * (Company, Firm, LLP, Proprietorship, Partnership, OPC, Trust, Society, HUF, etc.).
 */
export function isIndividualEntityType(val: string | undefined | null): boolean {
  const clean = stripOuterParens(String(val || '')).trim();
  if (!clean) return false;
  return INDIVIDUAL_ENTITY_TYPE_RE.test(clean);
}

const INTERNAL_TECH_LEAK_EXACT_NORMS = new Set([
  'datahash',
  'forhash',
  'payloadhash',
  'recordhash',
  'formatstatus',
  'formaterror',
  'formatattempts',
  'formatnextretryat',
  'formatteddoc',
  'formattedat',
  'aiformatted',
  'aiformattedat',
  'aimodel',
  'proofreadmeta',
  'autocorrectedcount',
  'autocorrecteditems',
  'remainingmistakes',
  'aivalue',
  'originalvalue',
  'fallbackused',
  'model',
  'provider',
  'source',
  'sourceproofofidentity',
  'canonicalattachments',
  'canonicalesign',
  'esignstatus',
  'signatureverified',
  'hmacverified',
  'hmac',
  'hmacsignature',
  'isdecrypted',
  'encryptedpayload',
  'encrypteddata',
  'ciphertext',
  'edithistory',
  'editreport',
  'auditlog',
  'partyblocks',
  'partyblock',
  'clausesproof',
  'clausesproofnumber',
  'scheduleitems',
  'executionblocks',
  'consentproof',
  'proofofdocument',
  'selectedplan',
  'showstatus',
  'showstatusbox',
  'submissionkind',
  'submissionoverview'
]);

const INTERNAL_TECH_LEAK_PATH_RE =
  /(?:^|[\s._\-\/])(?:data\s*hash|for\s*hash|payload\s*hash|format\s*status|format\s*error|format\s*attempts|format\s*next\s*retry|formatted\s*doc|formatted\s*at|proofread\s*meta|remaining\s*mistakes|auto\s*corrected|fallback\s*used|canonical\s*attachments|canonical\s*esign|esign\s*status|signature\s*verified|hmac\s*verified|encrypted\s*payload|edit\s*history|edit\s*report|audit\s*log|source\s*proof\s*of\s*identity|party\s*blocks?|execution\s*blocks?|schedule\s*items?|clauses\s*proof|consent\s*proof)(?:$|[\s._\-\/\d])/i;

const FLATTENED_INTERNAL_NORM_RE =
  /^(?:formatteddoc|proofreadmeta|remainingmistakes|autocorrecteditems|canonicalattachments|canonicalesign|edithistory|editreport|auditlog|partyblocks?|executionblocks?|scheduleitems?|clausesproof|consentproof|proofofdocument|ai(?:value|model|formatted))|remainingmistakesitem\d*|autocorrecteditemsitem\d*|formatteddocsections|partyblockitem\d*|clausesitem\d*(?:number|title|body)$|proofreadmeta.*(?:label|aivalue|originalvalue|reason|fieldkey|location)$/;

/**
 * Returns true for internal technical/AI/order-row metadata keys and flattened JSON paths
 * that belong strictly in Settings -> Data Folder and NEVER on a customer legal document.
 */
export function isInternalTechLeakKey(rawLabel: string | undefined | null): boolean {
  const s = String(rawLabel || '').trim();
  if (!s) return false;
  const nk = normAlphaNum(s);
  if (!nk) return false;
  if (INTERNAL_TECH_LEAK_EXACT_NORMS.has(nk)) return true;
  if (FLATTENED_INTERNAL_NORM_RE.test(nk)) return true;
  if (INTERNAL_TECH_LEAK_PATH_RE.test(s)) return true;
  // Catch flattened array/object item labels referencing internal fields like "... Item 1 Label" or "... Item 1 Ai Value"
  if (/\bitem\s*\d+\s*(?:label|ai\s*value|original\s*value|field\s*key|auto\s*corrected|number)\s*$/i.test(s)) {
    return true;
  }
  return false;
}

function wordSet(s: string): Set<string> {
  return new Set(
    String(s || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function maskSensitiveTokens(text: string): { masked: string; restore: (s: string) => string } {
  const tokens: string[] = [];
  const stash = (match: string) => {
    const id = `__QGMASK${tokens.length}__`;
    tokens.push(match);
    return id;
  };
  let masked = String(text || '');
  // Emails, URLs, PAN, Aadhaar, long digit IDs/phones, DD/MM/YYYY dates
  masked = masked.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, stash);
  masked = masked.replace(/https?:\/\/[^\s)]+/gi, stash);
  masked = masked.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, stash);
  masked = masked.replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g, stash);
  masked = masked.replace(/\b[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/g, stash);
  masked = masked.replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/g, stash);
  masked = masked.replace(/\b(?:\+91[\s-]?)?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, stash);
  masked = masked.replace(/\b\d{10,18}\b/g, stash);

  return {
    masked,
    restore: (s: string) => s.replace(/__QGMASK(\d+)__/g, (_m, idx) => tokens[Number(idx)] ?? '')
  };
}

/**
 * Cleans duplicate brackets, double words, awkward spacing, repeated punctuation,
 * duplicate Indian states, spelling typos, and common legal grammar slips without
 * touching emails, URLs, IDs, dates, or numbers.
 */
export function fixLegalProseQuality(
  rawText: string,
  options?: { ensurePeriod?: boolean; capitalizeStart?: boolean; fixTypos?: boolean; fixAcronyms?: boolean }
): string {
  const input = String(rawText || '').trim();
  if (!input) return '';

  const { masked, restore } = maskSensitiveTokens(input);
  let s = masked;

  // 1. Collapse double/nested brackets & leftover template delimiters
  s = collapseDuplicateParens(s)
    .replace(/\[\[\s*([^\[\]]+?)\s*\]\]/g, '[$1]')
    .replace(/\{\{\s*([^{}]+?)\s*\}\}/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/_{3,}/g, '');

  // 2. Fix spacing & duplicate punctuation
  s = s
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;:])\1+/g, '$1')
    .replace(/\.{2,}(?!\.)/g, '.')
    .replace(/,\s*\./g, '.')
    .replace(/;\s*\./g, '.')
    .replace(/\s*[-–—]\s*\./g, '.')
    .replace(/([,;:!?])(?=[A-Za-z])/g, '$1 ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');

  // 3. Collapse immediate duplicate consecutive words (e.g. "the the", "DEPONENT DEPONENT")
  let prev = '';
  let guard = 0;
  while (s !== prev && guard < 4) {
    prev = s;
    guard += 1;
    s = s.replace(/\b([A-Za-z]{1,20})\s+\1\b/gi, '$1');
    s = s.replace(/\b([A-Za-z]{2,}(?:\s+[A-Za-z]{2,}){1,2})\s*[,;:\-–—]\s+\1\b/gi, '$1');
  }

  // 4. Duplicate Indian state names ("Delhi, Delhi", "Uttar Pradesh (Uttar Pradesh)")
  for (const state of INDIAN_STATES) {
    const escaped = state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\b(${escaped})\\s*,\\s*${escaped}\\b`, 'gi'), '$1');
    s = s.replace(new RegExp(`\\b(${escaped})\\s*\\(\\s*${escaped}\\s*\\)`, 'gi'), '$1');
  }

  // 5. Spelling & typo fixes (strictly on non-masked prose)
  if (options?.fixTypos !== false) {
    for (const [re, replacement] of LEGAL_TYPO_MAP) {
      s = s.replace(re, (m) => {
        // Keep canonical casing for Aadhaar/PAN/PIN/TV replacements
        if (/^(?:Aadhaar|PAN|PIN|TV)/.test(replacement)) return replacement;
        return preserveCase(m, replacement);
      });
    }
  }

  // 6. Common English & Indian legal grammar fixes
  s = s
    // Pluralization after numbers > 1 (skip ordinals like "11th month" and hyphenated compounds like "5-day")
    .replace(
      /\b([2-9]|\d{2,})\s+(day|month|year|week|hour|rupee|copy|witness|page|party|item|installment)\b(?!-)/gi,
      (_m, num: string, unit: string) => {
        const lower = unit.toLowerCase();
        const plural =
          lower === 'copy'
            ? 'copies'
            : lower === 'party'
            ? 'parties'
            : lower === 'witness'
            ? 'witnesses'
            : `${lower}s`;
        return `${num} ${preserveCase(unit, plural)}`;
      }
    )
    // Singular after 1
    .replace(/\b1\s+(days|months|years|weeks|hours|rupees|copies|witnesses|pages|parties|items|installments)\b/gi, (_m, unit: string) => {
      const lower = unit.toLowerCase();
      const singular =
        lower === 'copies'
          ? 'copy'
          : lower === 'parties'
          ? 'party'
          : lower === 'witnesses'
          ? 'witness'
          : lower.slice(0, -1);
      return `1 ${preserveCase(unit, singular)}`;
    })
    // Article "a" -> "an" before clear vowel-sound legal nouns
    .replace(
      /\b(a)\s+(affidavit|agreement|individual|indian|undertaking|office|existing|authorized|amount|email|aadhaar|additional|annual|applicable|owner|occupant|employee|employer|entity|instrument|order|identity|item|emi)\b/gi,
      (_m, art: string, word: string) => `${art === 'A' ? 'An' : 'an'} ${word}`
    )
    // Standalone lowercase pronoun "i" -> "I" (avoid "(i)" roman numeral)
    .replace(/(^|[\s,;:–—])i(?=[\s,.;:!?])/g, '$1I')
    // Common legal verb / preposition / redundancy fixes
    .replace(/\blate\s+payment\s+fees\s+applies\b/gi, (m) => preserveCase(m, 'late payment fees apply'))
    .replace(/\b(does|shall|will|may)\s+not\s+has\b/gi, '$1 not have')
    .replace(/\bshall\s+be\s+pay\b/gi, 'shall be paid')
    .replace(/\bmust\s+be\s+submit\b/gi, 'must be submitted')
    .replace(/\bhas\s+been\s+sign\b/gi, 'has been signed')
    .replace(/\bhave\s+been\s+execute\b/gi, 'have been executed')
    .replace(/\bin\s+accordance\s+of\b/gi, 'in accordance with')
    .replace(/\bwith\s+respect\s+of\b/gi, 'with respect to')
    .replace(/\bon\s+the\s+behalf\s+of\b/gi, 'on behalf of')
    .replace(/\bagree\s+for\s+pay\b/gi, 'agree to pay')
    .replace(/\bliable\s+of\b/gi, 'liable for')
    .replace(/\bresponsible\s+of\b/gi, 'responsible for')
    .replace(/\bno\s+any\b/gi, 'no')
    .replace(/\bmore\s+better\b/gi, 'better')
    .replace(/\breturn\s+back\b/gi, 'return')
    .replace(/\brevert\s+back\b/gi, 'revert')
    .replace(/\brepeat\s+again\b/gi, 'repeat')
    .replace(/\bboth\s+of\s+the\s+two\b/gi, 'both')
    .replace(/\(\s*I\s*\)/g, '(i)'); // Restore lowercase roman numeral (i)

  // 7. Standard legal acronyms uppercase (prose safe — emails/IDs already masked)
  if (options?.fixAcronyms !== false) {
    for (const acr of UPPER_ACRONYMS) {
      s = s.replace(new RegExp(`\\b${acr}\\b`, 'gi'), acr);
    }
  }

  // 7b. Re-collapse duplicate consecutive words created after typo fixes (e.g. "affidavid affidavit" -> "affidavit")
  s = s.replace(/\b([A-Za-z]{1,20})\s+\1\b/gi, '$1');

  // 8. Final whitespace & punctuation sweep
  s = s
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[,\s;:–—-]+/, '')
    .trim();

  // Restore masked facts/emails/IDs untouched
  s = restore(s);

  // 9. Sentence capitalization
  if (options?.capitalizeStart) {
    s = s.replace(/^([a-z])/, (m) => m.toUpperCase());
    s = s.replace(/([.!?]\s+)([a-z])/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
  }

  // 10. Ensure clean ending period (strip dangling trailing comma/semicolon/dash first)
  if (options?.ensurePeriod && s && !/[.।?!:]$/.test(s)) {
    s = `${s.replace(/[,;\s–—-]+$/, '')}.`;
  }

  return s.trim();
}

function cleanRoleLabel(raw: string): string {
  const s = stripOuterParens(
    fixLegalProseQuality(raw, { ensurePeriod: false, capitalizeStart: false, fixTypos: true, fixAcronyms: true })
  );
  return s.replace(/\s{2,}/g, ' ').trim();
}

function dedupeDuplicateNamePrefix(name: string, intro: string): string {
  const cleanName = name.trim();
  let text = intro.trim();
  if (!cleanName || !text) return text;
  const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Collapse "Name, Name, ..." or "Name Name, ..."
  text = text.replace(new RegExp(`^(${escaped})\\s*[,;:\\-–—]?\\s+\\1(?=\\b|[,.;:])`, 'i'), '$1');
  // Collapse "Name, I, Name, ..." (if AI wrote "I, Rohan Sharma" and auto-restore prefixed "Rohan Sharma, ")
  text = text.replace(new RegExp(`^${escaped}\\s*,\\s*(I,\\s+${escaped}\\b)`, 'i'), '$1');
  return text;
}

const SCHEDULE_ALIAS_GROUPS: ReadonlyArray<RegExp> = [
  /^(?:first\s*party\s*)?(?:residential\s*|permanent\s*|present\s*)?address$/i,
  /^(?:first\s*party\s*)?(?:mobile|phone|contact)(?:\s*(?:number|no\.?))?$/i,
  /^(?:first\s*party\s*)?email(?:\s*(?:address|id))?$/i,
  /^(?:first\s*party\s*)?pan(?:\s*card)?(?:\s*(?:number|no\.?))?$/i,
  /^(?:first\s*party\s*)?aadhaar(?:\s*card)?(?:\s*(?:number|no\.?))?$/i,
  /^(?:first\s*party\s*)?pin(?:\s*code)?$/i,
  /^(?:first\s*party\s*)?(?:father|husband)(?:'?s)?(?:\s*\/\s*(?:father|husband)(?:'?s)?)?\s*name$/i,
  /^(?:first\s*party\s*)?mother(?:'?s)?\s*name$/i,
  /^(?:first\s*party\s*)?(?:date\s*of\s*birth|dob|d\.o\.b\.?)$/i,
  /^stamp\s*duty(?:\s*(?:amount|value))?$/i,
  /^execution\s*date$/i,
  /^second\s*party\s*(?:residential\s*|permanent\s*|present\s*)?address$/i,
  /^second\s*party\s*(?:mobile|phone|contact)(?:\s*(?:number|no\.?))?$/i,
  /^second\s*party\s*email(?:\s*(?:address|id))?$/i,
  /^second\s*party\s*pan(?:\s*card)?(?:\s*(?:number|no\.?))?$/i,
  /^second\s*party\s*aadhaar(?:\s*card)?(?:\s*(?:number|no\.?))?$/i
];

function getScheduleCanonicalBucket(label: string): string {
  const clean = label.trim();
  for (let i = 0; i < SCHEDULE_ALIAS_GROUPS.length; i++) {
    if (SCHEDULE_ALIAS_GROUPS[i].test(clean)) return `__alias_${i}`;
  }
  return normAlphaNum(clean);
}

/**
 * Final silent document polish pass. Safe and idempotent to call multiple times.
 */
export function polishFormattedLegalDocument(
  incomingDoc: FormattedLegalA4Document
): FormattedLegalA4Document {
  const doc: FormattedLegalA4Document = JSON.parse(JSON.stringify(incomingDoc));

  // 1. Header polish
  if (doc.header) {
    doc.header.documentTitle = fixLegalProseQuality(doc.header.documentTitle, {
      ensurePeriod: false,
      fixTypos: true,
      fixAcronyms: true
    }).toUpperCase();
    doc.header.statutoryArticle = fixLegalProseQuality(doc.header.statutoryArticle, {
      ensurePeriod: false,
      fixTypos: true,
      fixAcronyms: true
    });
    doc.header.jurisdictionLine = fixLegalProseQuality(doc.header.jurisdictionLine, {
      ensurePeriod: false,
      fixTypos: true,
      fixAcronyms: true
    });
    doc.header.stampDutyPaidBy = fixLegalProseQuality(doc.header.stampDutyPaidBy, {
      ensurePeriod: false,
      fixTypos: false,
      fixAcronyms: false
    });
    doc.header.executionPlace = fixLegalProseQuality(doc.header.executionPlace, {
      ensurePeriod: false,
      fixTypos: false,
      fixAcronyms: false
    });
    doc.header.tenure = fixLegalProseQuality(doc.header.tenure, {
      ensurePeriod: false,
      fixTypos: true,
      fixAcronyms: true
    });
    doc.header.preambleText = fixLegalProseQuality(doc.header.preambleText, {
      ensurePeriod: Boolean(doc.header.preambleText),
      capitalizeStart: true,
      fixTypos: true,
      fixAcronyms: true
    });
    doc.header.recitalText = fixLegalProseQuality(doc.header.recitalText, {
      ensurePeriod: Boolean(doc.header.recitalText),
      capitalizeStart: true,
      fixTypos: true,
      fixAcronyms: true
    });
    doc.header.operativeHeading = fixLegalProseQuality(doc.header.operativeHeading, {
      ensurePeriod: false,
      fixTypos: true,
      fixAcronyms: true
    });
  }

  // 2. Party blocks: deduplicate identical parties, collapse redundant role/entityType, fix prose
  if (Array.isArray(doc.partyBlocks)) {
    const seenParties = new Set<string>();
    const cleanParties = [];
    for (const p of doc.partyBlocks) {
      if (!p) continue;
      const roleLabel = cleanRoleLabel(p.roleLabel || 'FIRST PARTY');
      const shortRole = cleanRoleLabel(p.shortRole || roleLabel);
      let entityType = cleanRoleLabel(p.entityType || '');
      // Hide "Individual" entityType on legal documents; only show non-individual entities
      // Also avoid "DEPONENT (DEPONENT)"
      if (entityType && (isIndividualEntityType(entityType) || normAlphaNum(entityType) === normAlphaNum(roleLabel))) {
        entityType = '';
      }
      const displayName = collapseDuplicateParens(String(p.displayName || '').replace(/\s{2,}/g, ' ').trim());
      let intro = fixLegalProseQuality(p.introductionParagraph || '', {
        ensurePeriod: Boolean(p.introductionParagraph),
        capitalizeStart: true,
        fixTypos: true,
        fixAcronyms: true
      });
      intro = dedupeDuplicateNamePrefix(displayName, intro);
      // Avoid duplicate trailing "(THE DEPONENT)" right after role name inside intro
      intro = intro.replace(/\b(DEPONENT|LANDLORD|TENANT|LESSOR|LESSEE|SELLER|BUYER)\s*\(\s*(?:THE\s+)?\1\s*\)/gi, '$1');

      const sig = `${normAlphaNum(roleLabel)}::${normAlphaNum(displayName)}`;
      if (displayName && seenParties.has(sig)) continue;
      seenParties.add(sig);
      if (!displayName && !intro) continue;

      cleanParties.push({
        roleLabel,
        shortRole,
        entityType,
        displayName,
        introductionParagraph: intro
      });
    }
    doc.partyBlocks = cleanParties;
  }

  // 3. Clauses: strip double numbering, fix typos/grammar, deduplicate identical/near-identical clauses, re-number sequentially
  if (Array.isArray(doc.clauses)) {
    const kept: Array<{ title: string; body: string; words: Set<string>; bodyNorm: string }> = [];
    for (const c of doc.clauses) {
      if (!c) continue;
      const title = fixLegalProseQuality(
        String(c.title || '').replace(/^(?:clause\s*)?(?:\d+\s*[.):\-–—]+\s*)+/i, ''),
        { ensurePeriod: false, capitalizeStart: true, fixTypos: true, fixAcronyms: true }
      );
      const body = fixLegalProseQuality(
        String(c.body || '').replace(/^(?:clause\s*)?(?:\d+\s*[.):\-–—]+\s*)+/i, ''),
        { ensurePeriod: true, capitalizeStart: true, fixTypos: true, fixAcronyms: true }
      );
      if (!body || body === '.') continue;

      const bodyNorm = normAlphaNum(body);
      const words = wordSet(body);
      const dupIdx = kept.findIndex((existing) => {
        if (existing.bodyNorm === bodyNorm) return true;
        if (
          title &&
          existing.title &&
          normAlphaNum(existing.title) === normAlphaNum(title) &&
          jaccardSimilarity(existing.words, words) >= 0.8
        ) {
          return true;
        }
        return jaccardSimilarity(existing.words, words) >= 0.92;
      });
      if (dupIdx !== -1) {
        // Keep the fuller/longer clause version
        if (body.length > kept[dupIdx].body.length) {
          kept[dupIdx] = { title: title || kept[dupIdx].title, body, words, bodyNorm };
        }
        continue;
      }
      kept.push({ title, body, words, bodyNorm });
    }
    doc.clauses = kept.map((c, idx) => ({
      number: idx + 1,
      title: c.title || `Clause ${idx + 1}`,
      body: c.body
    }));
  }

  // 4. Schedule items: deduplicate exact & alias rows, remove placeholders, polish typos/acronyms
  if (Array.isArray(doc.scheduleItems)) {
    const EMPTY_RE = /^(?:not\s*(?:provided|applicable)|n\/?a|tbd|null|undefined|-+|_+)$/i;
    const byBucket = new Map<string, { label: string; value: string }>();
    const seenExactPair = new Set<string>();
    const orderedBuckets: string[] = [];

    for (const it of doc.scheduleItems) {
      if (!it) continue;
      const label = fixLegalProseQuality(it.label || '', {
        ensurePeriod: false,
        capitalizeStart: true,
        fixTypos: true,
        fixAcronyms: true
      });
      // Don't run typo dictionary on raw email/PAN/address personal fields—only clean spacing/parens/double-words
      const isEmailOrIdLabel = /\b(?:email|pan|aadhaar|gstin|cin|imei|chassis|engine|registration|rc|mobile|phone|ifsc|upi|utr)\b/i.test(label);
      const value = fixLegalProseQuality(it.value || '', {
        ensurePeriod: false,
        capitalizeStart: false,
        fixTypos: !isEmailOrIdLabel,
        fixAcronyms: !/\bemail\b/i.test(label)
      });
      if (!label || !value || EMPTY_RE.test(value)) continue;
      // Strip leaked internal technical/AI/order-row metadata & "Entity Type: Individual"
      if (isInternalTechLeakKey(label)) continue;
      if (/^entity\s*type$/i.test(label) && isIndividualEntityType(value)) continue;

      const pairSig = `${normAlphaNum(label)}::${normAlphaNum(value)}`;
      if (seenExactPair.has(pairSig)) continue;
      seenExactPair.add(pairSig);

      const bucket = getScheduleCanonicalBucket(label);
      const existing = byBucket.get(bucket);
      if (existing) {
        // Same canonical bucket & same value -> skip duplicate; otherwise keep the richer/longer value
        if (normAlphaNum(existing.value) === normAlphaNum(value)) continue;
        if (bucket.startsWith('__alias_') && value.length > existing.value.length) {
          byBucket.set(bucket, { label: existing.label, value });
        }
        continue;
      }
      byBucket.set(bucket, { label, value });
      orderedBuckets.push(bucket);
    }

    doc.scheduleItems = orderedBuckets.map((k) => byBucket.get(k)!);
  }

  // 5. Execution blocks: deduplicate signatories & witnesses, remove redundant subLabels, sync verification paragraph count
  if (doc.executionBlocks) {
    doc.executionBlocks.closingStatement = fixLegalProseQuality(doc.executionBlocks.closingStatement || '', {
      ensurePeriod: Boolean(doc.executionBlocks.closingStatement),
      capitalizeStart: true,
      fixTypos: true,
      fixAcronyms: true
    });

    let verification = fixLegalProseQuality(doc.executionBlocks.verificationClause || '', {
      ensurePeriod: Boolean(doc.executionBlocks.verificationClause),
      capitalizeStart: true,
      fixTypos: true,
      fixAcronyms: true
    });
    const cat = String(doc.header?.documentCategory || '').toLowerCase();
    if ((cat === 'affidavit' || cat === 'declaration') && verification && Array.isArray(doc.clauses)) {
      const n = doc.clauses.length;
      verification = verification.replace(
        /\b(paragraphs?|paras?|clauses?)\s*(\d+)\s*(?:to|[-–—])\s*\d+\b/gi,
        (_m, word: string, startNum: string) => (n <= 1 ? `${word.replace(/s$/i, '')} 1` : `${word} ${startNum} to ${n}`)
      );
    }
    doc.executionBlocks.verificationClause = verification;

    if (Array.isArray(doc.executionBlocks.signatories)) {
      const seenSigs = new Set<string>();
      const cleanSigs = [];
      for (const s of doc.executionBlocks.signatories) {
        if (!s) continue;
        const roleLabel = cleanRoleLabel(s.roleLabel || '');
        const displayName = collapseDuplicateParens(String(s.displayName || '').replace(/\s{2,}/g, ' ').trim());
        let subLabel = cleanRoleLabel(s.subLabel || '');
        // Drop redundant subLabel duplicating roleLabel or displayName
        if (
          subLabel &&
          (normAlphaNum(subLabel) === normAlphaNum(roleLabel) ||
            normAlphaNum(subLabel) === normAlphaNum(displayName))
        ) {
          subLabel = '';
        }
        const sigKey = `${normAlphaNum(roleLabel)}::${normAlphaNum(displayName)}`;
        if (sigKey && seenSigs.has(sigKey)) continue;
        seenSigs.add(sigKey);
        if (!roleLabel && !displayName) continue;
        cleanSigs.push({ roleLabel, displayName, subLabel });
      }
      doc.executionBlocks.signatories = cleanSigs;
    }

    if (Array.isArray(doc.executionBlocks.witnesses)) {
      const seenWit = new Set<string>();
      const cleanWit = [];
      for (const w of doc.executionBlocks.witnesses) {
        if (!w) continue;
        const label = cleanRoleLabel(w.label || `Witness ${cleanWit.length + 1}`);
        const displayName = collapseDuplicateParens(String(w.displayName || '').replace(/\s{2,}/g, ' ').trim());
        const details = fixLegalProseQuality(w.details || '', {
          ensurePeriod: false,
          capitalizeStart: false,
          fixTypos: false,
          fixAcronyms: true
        });
        const witKey = `${normAlphaNum(displayName)}::${normAlphaNum(details.slice(0, 40))}`;
        if (displayName && seenWit.has(witKey)) continue;
        seenWit.add(witKey);
        if (!displayName && !details) continue;
        cleanWit.push({ label: `Witness ${cleanWit.length + 1}`, displayName: displayName || label, details });
      }
      doc.executionBlocks.witnesses = cleanWit;
    }
  }

  return doc;
}
