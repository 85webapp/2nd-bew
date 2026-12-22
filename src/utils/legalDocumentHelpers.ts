/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Canonical Legal Document Routing, Noise-Stripping, Deduplication & Role Helpers
 * - Routes every incoming document cleanly into one of 4 dedicated legal formats:
 *   'agreement' | 'affidavit' | 'noc' | 'declaration'
 * - Strips UI/form metadata ((Mandatory), (Optional), Ticked/Unchecked, Terms Responses,
 *   Covenant 37: Is Above18, Page Number, Section Title, Total Amount Payable Post-Delivery,
 *   Order: cot_har_...) and internal platform clickwrap/indemnity disclaimers.
 * - Deduplicates repeated covenants and extracts clean particulars tables.
 */

import { Order } from '../types';
import type { NestedOrderContext } from './formFieldExtractor';

export type LegalDocumentCategory = 'agreement' | 'affidavit' | 'noc' | 'declaration';

export interface CleanClause {
  id: string;
  title: string;
  body: string;
}

export interface ParticularsRow {
  label: string;
  value: string;
}

function normStr(val: any): string {
  return String(val ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

export function isPlatformIndemnityText(text: string): boolean {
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

export function isBannedNoiseKey(key: string): boolean {
  const nk = normStr(key);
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
    nk === 'documentcategory' ||
    nk === 'documentcategoryselected' ||
    nk === 'doccategory' ||
    nk === 'stateunionterritory' ||
    nk === 'stateunionterritoryselected' ||
    nk === 'stateandunionterritory' ||
    nk === 'stateandunionterritoryselected' ||
    nk === 'stateorut' ||
    nk === 'stateorutselected' ||
    nk === 'typeofdocument' ||
    nk === 'typeofdocumentselected' ||
    nk === 'selectedstate' ||
    nk === 'selectedstateut' ||
    nk === 'selectedplan' ||
    nk === 'planselected' ||
    nk === 'planname' ||
    nk === 'plan' ||
    nk === 'plantype' ||
    nk === 'planoption' ||
    nk === 'chosenplan' ||
    nk === 'pricingplan' ||
    nk === 'checkoutplan' ||
    nk === 'billingplan' ||
    nk === 'orderplan' ||
    nk === 'subscriptionplan' ||
    nk === 'notaryplan' ||
    nk === 'deliveryplan' ||
    nk === 'deliverymode' ||
    nk === 'deliverytype' ||
    nk === 'signingmode' ||
    nk === 'servicemode' ||
    nk === 'servicetype' ||
    nk === 'executionmode' ||
    nk === 'processingmode' ||
    nk === 'esignmode' ||
    nk === 'esigntype' ||
    nk === 'esignoption' ||
    nk === 'digitalesign' ||
    nk === 'onlinewithdigitalesign' ||
    nk === 'packagename' ||
    nk === 'selectedpackage' ||
    nk === 'checkouttotal' ||
    nk === 'ordertotalpaid' ||
    nk === 'mandatory' ||
    nk === 'optional' ||
    nk === 'cot_har' ||
    nk.startsWith('cothar') ||
    nk === 'datahash' ||
    nk === 'forhash' ||
    nk === 'payloadhash' ||
    nk === 'recordhash' ||
    nk === 'formatstatus' ||
    nk === 'formaterror' ||
    nk === 'formatattempts' ||
    nk === 'formatnextretryat' ||
    nk === 'formatteddoc' ||
    nk === 'formattedat' ||
    nk === 'aiformatted' ||
    nk === 'aiformattedat' ||
    nk === 'aimodel' ||
    nk === 'proofreadmeta' ||
    nk === 'autocorrectedcount' ||
    nk === 'autocorrecteditems' ||
    nk === 'remainingmistakes' ||
    nk === 'aivalue' ||
    nk === 'originalvalue' ||
    nk === 'fallbackused' ||
    nk === 'model' ||
    nk === 'provider' ||
    nk === 'source' ||
    nk === 'sourceproofofidentity' ||
    nk === 'canonicalattachments' ||
    nk === 'canonicalesign' ||
    nk === 'esignstatus' ||
    nk === 'signatureverified' ||
    nk === 'hmacverified' ||
    nk === 'hmac' ||
    nk === 'hmacsignature' ||
    nk === 'isdecrypted' ||
    nk === 'encryptedpayload' ||
    nk === 'edithistory' ||
    nk === 'editreport' ||
    nk === 'auditlog' ||
    nk === 'partyblocks' ||
    nk === 'partyblock' ||
    nk === 'clausesproof' ||
    nk === 'clausesproofnumber' ||
    nk === 'scheduleitems' ||
    nk === 'executionblocks'
  ) {
    return true;
  }
  if (/^(?:formatteddoc|proofreadmeta|remainingmistakes|autocorrecteditems|canonicalattachments|canonicalesign|edithistory|editreport|auditlog|partyblocks?|executionblocks?|scheduleitems?|clausesproof)/.test(nk)) {
    return true;
  }
  if (/remainingmistakesitem\d*|autocorrecteditemsitem\d*|formatteddocsections|partyblockitem\d*|clausesitem\d*(?:number|title|body)$/.test(nk)) {
    return true;
  }
  return /^covenant\d*$/i.test(nk) || /^checkbox\d+$/i.test(nk);
}

/**
 * Strips inline platform pricing/option badges like "(+₹49 Optional)", "(Mandatory)",
 * "(+Rs. 49)", "₹49 Optional", etc. without touching real rent/deposit/consideration amounts.
 */
export function stripInlinePricingTags(text: string): string {
  return String(text || '')
    .replace(/\(\s*\+\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:optional|extra|add[\s-]*on|mandatory))?\s*\)/gi, '')
    .replace(/\(\s*(?:optional|mandatory|recommended|add[\s-]*on|yes\s*49\+?)\s*\)/gi, '')
    .replace(/\s*\+\s*(?:₹|rs\.?|inr)\s*49\b(?:\s*optional)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

export function isMissingPlaceholderValue(val: any): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'boolean') return false;
  if (typeof val === 'number') return !Number.isFinite(val);
  if (Array.isArray(val)) return val.length === 0 || val.every((item) => isMissingPlaceholderValue(item));
  if (typeof val === 'object') {
    const vals = Object.values(val);
    return vals.length === 0 || vals.every((v) => isMissingPlaceholderValue(v));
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

export function isBannedNoiseText(text: string): boolean {
  const s = String(text || '').trim();
  if (!s) return true;
  if (isPlatformIndemnityText(s)) return true;
  if (isMissingPlaceholderValue(s)) return true;

  // Bare status/metadata tokens that have no legal substance (keep valid Yes/No form answers!)
  if (
    /^(is\s*above\s*18|above\s*18|filled|confirmed|answer|ticked|checked|unchecked|not\s*ticked|mandatory|optional|n\/a|na|-+|_+)$/i.test(
      s.replace(/^(covenant|affirmation)\s*\d*\s*:\s*/i, '').trim()
    )
  ) {
    return true;
  }

  if (/^order\s*:\s*cot_har_/i.test(s) || /^cot_har_[a-z0-9_-]+$/i.test(s)) {
    return true;
  }
  if (/^page\s*number\s*:\s*\d*$/i.test(s) || /^section\s*title\s*:/i.test(s)) {
    return true;
  }
  if (/^show\s*status(?:\s*box)?\s*:/i.test(s) || /^show\s*status(?:\s*box)?$/i.test(s)) {
    return true;
  }
  if (
    /total\s*(?:amount\s*)?payable\s*(?:post[\s-]*delivery)?/i.test(s) ||
    /with\s*witness\s*sign\s*\(\s*\+?\s*(?:₹|rs\.?|inr)?\s*\d+/i.test(s) ||
    /recommended\s*minimum\s*(?:state\s*)?stamp\s*duty/i.test(s) ||
    /\bmandatory\s*yes\s*49\b/i.test(s) ||
    /^submission\s*(?:kind|type|mode)\s*:/i.test(s) ||
    /^\+\s*(?:₹|rs\.?|inr)\s*\d+\s*optional$/i.test(s) ||
    /\bselected\s*plan\b/i.test(s) ||
    /\bplan\s+is\s+100\s*%\s*online\b/i.test(s) ||
    /\b100\s*%\s*online\s*\(\s*with\s*digital\s*e-?sign\s*\)/i.test(s) ||
    /\bwith\s*digital\s*e-?sign\b/i.test(s) ||
    /\b100\s*%\s*online\b/i.test(s) ||
    /\bdigital\s*e-?sign\b/i.test(s) ||
    /\b(?:physical|courier|express|doorstep)\s+delivery\s+plan\b/i.test(s) ||
    /\b(?:checkout\s*total|order\s*total\s*paid)\b/i.test(s)
  ) {
    return true;
  }
  return false;
}

const MISSING_TOKEN_RE = '(?:Not\\s*(?:Provided|Filled|Available|Mentioned|Specified|Applicable|Submitted|Entered|Known|Disclosed)|N\\/A|To\\s*Be\\s*(?:Decided|Filled|Confirmed)|TBD|____+)';

/**
 * Removes inline fragments where missing/placeholder strings slipped into prose
 * (e.g., ", PAN: Not Provided", "(Mob: N/A)", "residing at Not Provided", "[Insert Date]").
 */
export function stripInlineMissingFragments(text: string): string {
  let s = String(text || '');
  if (!s) return '';

  // Remove bracketed placeholders like [Insert Father Name], [To be filled], [___]
  s = s.replace(/\[(?:insert|enter|specify|provide|your|to\s*be\s*(?:filled|decided|provided)|blank|_+|\.\.\.)[^\]]*\]/gi, '');

  // Remove parenthetical pairs whose value is a missing/placeholder token
  s = s.replace(
    new RegExp(`\\(\\s*(?:Mob(?:ile)?|Phone|Tel|Telephone|Email|E-mail|PAN|Aadhaar(?:\\s*No\\.?)?|PIN|GSTIN|Age|DOB|Witness(?:\\s*\\d+)?)\\s*[:.\\-]?\\s*${MISSING_TOKEN_RE}\\s*\\)`, 'gi'),
    ''
  );

  // Remove inline labeled clauses with missing values
  s = s.replace(
    new RegExp(
      `(?:,\\s*)?\\b(?:bearing|holding|having|with)?\\s*(?:PAN(?:\\s*(?:No\\.?|Number|Card))?|Aadhaar(?:\\s*(?:No\\.?|Number))?|Mob(?:ile)?(?:\\s*No\\.?)?|Phone(?:\\s*No\\.?)?|Telephone|Email(?:\\s*ID)?|PIN(?:\\s*Code)?|GSTIN|Father(?:'s)?(?:\\s*\\/\\s*Husband(?:'s)?)?\\s*Name|Husband(?:'s)?\\s*Name|S\\/o|D\\/o|W\\/o|Second\\s*Party|Witness(?:\\s*\\d+)?)\\s*[:.\\-]?\\s*${MISSING_TOKEN_RE}\\b`,
      'gi'
    ),
    ''
  );

  // Remove missing residence/age phrases
  s = s
    .replace(new RegExp(`(?:,\\s*)?\\bresiding\\s+at\\s+${MISSING_TOKEN_RE}\\b`, 'gi'), '')
    .replace(new RegExp(`(?:,\\s*)?\\baged\\s+(?:about\\s+)?${MISSING_TOKEN_RE}(?:\\s*years?)?\\b`, 'gi'), '')
    .replace(new RegExp(`\\(\\s*${MISSING_TOKEN_RE}\\s*\\)`, 'gi'), '')
    .replace(/\b_{3,}\b/g, '');

  // Clean up punctuation & spacing artifacts left behind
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

/**
 * Returns today's calendar date in IST formatted strictly as DD/MM/YYYY (e.g., "14/12/2026").
 */
export function getTodayDDMMYYYY(): string {
  try {
    if (MONTHS_IST_FORMATTER) {
      const formatted = MONTHS_IST_FORMATTER.format(new Date());
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(formatted)) {
        return formatted;
      }
    }
  } catch {
    // Fallback below
  }
  const now = new Date();
  const istMs = now.getTime() + 330 * 60 * 1000;
  const d = new Date(istMs);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getUTCFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

function toValidDateParts(yearNum: number, monthNum: number, dayNum: number): string {
  if (yearNum < 1900 || yearNum > 2100 || monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) {
    return '';
  }
  return `${String(dayNum).padStart(2, '0')}/${String(monthNum).padStart(2, '0')}/${String(yearNum)}`;
}

/**
 * Converts ISO/YYYY-MM-DD/DD-MM-YYYY date strings or Date instances into Indian DD/MM/YYYY format.
 * Returns empty string if input is not a recognized calendar date.
 */
export function formatDateDDMMYYYY(val: any): string {
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    try {
      if (MONTHS_IST_FORMATTER) {
        const formatted = MONTHS_IST_FORMATTER.format(val);
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(formatted)) return formatted;
      }
    } catch {
      // Fallback below
    }
    return toValidDateParts(val.getFullYear(), val.getMonth() + 1, val.getDate());
  }

  const s = String(val ?? '').trim();
  if (!s) return '';

  // Match YYYY-MM-DD or YYYY/MM/DD or full ISO timestamp (2026-12-14T10:30:00Z)
  const isoMatch = s.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i
  );
  if (isoMatch) {
    return toValidDateParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Match DD/MM/YYYY, DD-MM-YYYY, or DD.MM.YYYY
  const dmyMatch = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    return toValidDateParts(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  return '';
}

/**
 * Normalizes any embedded YYYY-MM-DD / YYYY/MM/DD / ISO timestamp / DD-MM-YYYY calendar dates
 * inside legal prose into Indian DD/MM/YYYY format while preserving reference codes (e.g. CTC-2026-2001).
 */
export function normalizeDatesInProse(text: string): string {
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

/**
 * Removes duplicate consecutive city/state tokens like "Uttar Pradesh, Uttar Pradesh"
 * or "New Delhi (New Delhi)" without harming legitimate multi-part addresses.
 */
export function dedupeLocationRepeats(text: string): string {
  let s = String(text || '');
  if (!s) return '';
  s = s
    .replace(/\b([A-Za-z][A-Za-z\s]{1,32}?)\s*,\s*\1\b/gi, '$1')
    .replace(/\b([A-Za-z][A-Za-z\s]{1,32}?)\s*\(\s*\1\s*\)/gi, '$1')
    .replace(/\b([A-Za-z][A-Za-z\s]{1,32}?)\s*[-–—]\s*\1\b/gi, '$1');
  return s;
}

/**
 * Formats an execution/verification place + state cleanly without repeating identical
 * names (e.g. avoids "Uttar Pradesh, Uttar Pradesh" or "New Delhi (New Delhi)").
 */
export function formatPlaceAndState(
  place?: string | null,
  state?: string | null,
  mode: 'comma' | 'paren' = 'comma'
): string {
  const cleanPlace = cleanLegalProseText(String(place || ''));
  const cleanState = cleanLegalProseText(String(state || ''));
  if (!cleanPlace && !cleanState) return 'New Delhi';
  if (!cleanPlace) return cleanState;
  if (!cleanState) return cleanPlace;

  const np = normStr(cleanPlace);
  const ns = normStr(cleanState);
  if (np === ns || np.includes(ns) || (np === 'newdelhi' && ns === 'delhi')) {
    return cleanPlace;
  }
  if (ns.includes(np)) {
    return cleanState;
  }
  return mode === 'paren' ? `${cleanPlace} (${cleanState})` : `${cleanPlace}, ${cleanState}`;
}

/**
 * Extracts a clean City / District token from a comma-separated Indian address string
 * (e.g. "45, teacher colony, Kharagjeet nagar, Mainpuri, Uttar Pradesh - 205001" -> "Mainpuri")
 * when no explicit execution city/place was entered separately.
 */
export function extractCityFromAddress(
  address?: string | null,
  state?: string | null
): string {
  const cleanAddr = cleanLegalProseText(String(address || ''));
  if (!cleanAddr) return '';
  const stateNorm = normStr(state || '');
  // Strip trailing "- 205001" or "PIN: 205001"
  const withoutPin = cleanAddr
    .replace(/(?:[-–—,]\s*)?(?:pin\s*(?:code)?\s*[:.\-]?\s*)?\b\d{6}\b\s*$/i, '')
    .trim();
  const segments = withoutPin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length < 2) return '';

  // Drop trailing state segment if it matches the resolved state
  const last = segments[segments.length - 1];
  if (stateNorm && (normStr(last) === stateNorm || normStr(last).includes(stateNorm))) {
    segments.pop();
  }
  if (segments.length === 0) return '';

  const candidate = segments[segments.length - 1];
  if (!candidate || /^\d+$/.test(candidate) || candidate.length < 3 || candidate.length > 40) {
    return '';
  }
  // Ignore obvious street/house labels if only 1-2 short parts exist
  if (/\b(?:house|flat|plot|door|gali|lane|road|street|ward|pincode|india)\b/i.test(candidate)) {
    return '';
  }
  return formatPersonProperName(candidate);
}

/**
 * Strips raw UI/form metadata artifacts while preserving clean legal prose
 * and normalizing calendar dates to Indian DD/MM/YYYY format.
 */
/**
 * Collapses redundant double/nested wrapping parentheses like "((TEXT))" -> "(TEXT)".
 * Safe for nested expressions like "(a (b))" because it only unwraps when the outer pair
 * directly encloses a single inner balanced pair.
 */
export function collapseDuplicateParens(text: string): string {
  let s = String(text || '');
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

/**
 * Strips one or more balanced outer parenthesis pairs from labels/roles/entityTypes
 * so callers wrapping in `(${val})` NEVER produce `((THE DEPONENT / ...))`.
 */
export function stripOuterParens(val: string): string {
  let s = String(val || '').trim();
  if (!s) return '';
  let guard = 0;
  while (guard < 6 && s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsEntire = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth += 1;
      else if (s[i] === ')') depth -= 1;
      if (depth === 0 && i < s.length - 1) {
        wrapsEntire = false;
        break;
      }
    }
    if (!wrapsEntire || depth !== 0) break;
    s = s.slice(1, -1).trim();
    guard += 1;
  }
  return s;
}

export function cleanLegalProseText(rawText: string): string {
  let s = String(rawText || '').trim();
  if (!s) return '';

  // Remove inline metadata badges and status markers
  s = s
    .replace(/\(\s*(?:Mandatory|Optional)\s*\)/gi, '')
    .replace(/\b(?:Not\s*)?Ticked\s*\((?:Checked|Unchecked)\)/gi, '')
    .replace(/\[(?:✓|✔|x|X|\s)\]\s*/g, '')
    .replace(/\bTerms\s+Responses\s*\(\d+\)\s*:\s*/gi, '')
    .replace(/\b(?:Page\s*Number\s*:\s*\d+|Section\s*Title\s*:\s*[^\n;•.]*)/gi, '')
    .replace(/\bTotal\s*Amount\s*Payable\s*Post[\s-]*Delivery\s*:?\s*[^\n;•.]*/gi, '')
    .replace(/\bSelected\s*Plan\s*:\s*[^\n;•.]*/gi, '')
    .replace(/\b100\s*%\s*online\s*\(\s*with\s*digital\s*e-?sign\s*\)/gi, '')
    .replace(/\bOrder\s*:\s*cot_har_[a-zA-Z0-9_-]+/gi, '')
    .replace(/\bcot_har_[a-zA-Z0-9_-]+/gi, '')
    .replace(/^(?:Covenant|Affirmation|Clause)\s*\d+\s*:\s*/i, '');

  // Clean up "topic: X, answer: Y" inline artifacts
  s = s.replace(/\btopic\s*:\s*([^,;]+?)\s*,\s*answer\s*:\s*([^;\n]+)/gi, (_m, topic, ans) => {
    const t = String(topic || '').trim();
    const a = String(ans || '').trim();
    if (!a || /^(filled|confirmed|yes|true|checked|ticked|is\s*above\s*18)$/i.test(a)) {
      return t;
    }
    if (isMissingPlaceholderValue(a)) return '';
    return `${t}: ${a}`;
  });

  s = stripInlineMissingFragments(s);
  s = normalizeDatesInProse(s);
  s = dedupeLocationRepeats(s);
  s = collapseDuplicateParens(s);
  s = s.replace(/\b(the|is|are|was|were|and|or|of|to|in|on|at|for|with|that|shall|by|a|an)\s+\1\b/gi, '$1');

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
  'AMOLED', 'TV', 'AC', 'UIDAI', 'PVC', 'PVT', 'LTD', 'HUF', 'POA',
  'UT', 'NCT', 'ID',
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

const COMMON_TYPO_REPLACEMENTS: Array<[RegExp, string | ((match: string, ...args: any[]) => string)]> = [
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
  [/\b(?:submision|submisson|submisston|submisson)\b/gi, 'submission'],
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
  [/\balb[ae]r[iy]\b/gi, 'Almirah'],
  [/\balmarah\b/gi, 'Almirah'],
  [/\bt\.v\.?(?!\w)/gi, 'TV'],
  [/\b(\d+)\s+day\b/gi, (_m: string, n: string) => (Number(n) === 1 ? `${n} Day` : `${n} Days`)],
  [/\b(\d+)\s+month\b/gi, (_m: string, n: string) => (Number(n) === 1 ? `${n} Month` : `${n} Months`)],
  [/\b(\d+)\s+year\b/gi, (_m: string, n: string) => (Number(n) === 1 ? `${n} Year` : `${n} Years`)],
  [/\blate\s+payment\s+fees?\s+applies\b/gi, 'late payment fees apply'],
  [/\bvisit[e]?\s*rull\b/gi, 'visitor policy'],
  [/\bvisiting\s*rull\b/gi, 'visitor policy'],
  [/\bno\s+allowed\s+relatives\s+more\s+visit\s+in\s+one\s+day\.?\s*one\s+day\s+max\s+visit\s+(\d+)\s+times?\.?/gi, 'visits by relatives or guests shall be limited to a maximum of $1 times per day'],
  [/\bmax\s+visit\s+(\d+)\s+times?\b/gi, 'maximum of $1 visits per day'],
  [/\bthe\s+who\s+will\s+pay\s*[—:\-]*\s*/gi, 'Payment responsibility for '],
  [/\bschool\s+use\s+for\s+pan\s+card\s+for\s+scholarship\b/gi, 'school scholarship documentation and PAN Card verification'],
  [/\byes,\s*searched\s*thoroughly\s*but\s*no\s*police\s*complaint\s*yet\b/gi, 'conducted a thorough search, though no formal police complaint has been lodged thus far'],
  [/\bno\s*police\s*complaint\s*yet\b/gi, 'no formal police complaint has been lodged thus far'],
  // Common English & legal drafting typos (general prose only, never applied to personal names)
  [/\bteh\b/gi, 'the'],
  [/\brecieve\b/gi, 'receive'],
  [/\boccured\b/gi, 'occurred'],
  [/\bbegining\b/gi, 'beginning'],
  [/\bcalender\b/gi, 'calendar'],
  [/\bcommittment\b/gi, 'commitment'],
  [/\bindependant\b/gi, 'independent'],
  [/\bnotwithstaning\b/gi, 'notwithstanding'],
  [/\bsucessor\b/gi, 'successor'],
  [/\baccomodate\b/gi, 'accommodate'],
  [/\bgoverments\b/gi, 'governments'],
  [/\benviroment\b/gi, 'environment'],
  [/\bforiegner\b/gi, 'foreigner'],
  [/\bfortnight\s+days\b/gi, 'fortnight'],
  [/\s+\b(the|is|are|was|were|of|and|to|in|for|that|shall|will|by|with|on|at)\s+\1\b/gi, ' $1'],
  // Fix "Bad" -> "Bed" safely only in furnishing/inventory contexts (never "bad faith" / "bad condition")
  [/(\b(?:fan|almirah|chair|table|mattress|cooler|fridge|refrigerator|tv|ac|sofa|cupboard|furniture|wardrobe)\b[^.;]{0,25})\bbad\b/gi, '$1Bed'],
  [/\bbad\b([^.;]{0,25}\b(?:fan|almirah|chair|table|mattress|cooler|fridge|refrigerator|tv|ac|sofa|cupboard|furniture|wardrobe)\b)/gi, 'Bed$1'],
  [/((?:^|[,;\n])\s*(?:\d+\s*[.)]\s*)?)bad(?=\s*(?:[,;\n]|$|\(|-|\d))/gi, '$1Bed'],
];

function preserveAcronymsCase(text: string): string {
  return text.replace(/\b([A-Za-z]{2,8})\b/g, (word) => {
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

function capitalizeWordPreserveAcronym(word: string): string {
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

/**
 * Capitalizes Indian places, stations, colonies, schools/colleges, and institutional proper nouns
 * (e.g. "Station mainpuri" -> "Station Mainpuri", "Bnc college" -> "BNC College")
 * without disturbing ordinary English sentence verbs.
 */
export function capitalizePlacesAndInstitutions(raw: string): string {
  const s = String(raw || '');
  if (!s) return '';
  const tokens = s.split(/(\s+|[,;()]+)/);
  const wordIndices: number[] = [];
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

export function formatPlaceOrEntityName(raw: string): string {
  const s = polishUserSubmittedProse(raw);
  if (!s) return '';
  const words = s.split(/\s+/).filter(Boolean);
  const looksLikeSentenceOrPhrase =
    words.length >= 6 ||
    /^(?:for|to|at|in|on|by|from|before|after|regarding|purpose|used?|submitted)\b/i.test(s) ||
    /\b(is|are|was|were|has|have|had|while|when|because|that|which|lost|stolen|picked|fell|kept|submission|verification|application|before|after)\b/i.test(s);
  if (looksLikeSentenceOrPhrase) {
    return capitalizePlacesAndInstitutions(s);
  }
  return capitalizePlacesAndInstitutions(formatPersonProperName(s) || s);
}

/**
 * Formats personal/company names and places in proper Title Case when typed in all-lowercase
 * or mixed casual casing, while preserving uppercase acronyms (PVT, LTD, LLP, PAN, BNC, etc.).
 */
export function formatPersonProperName(raw: string): string {
  const s = cleanLegalProseText(raw);
  if (!s) return '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^https?:\/\//i.test(s)) return s;
  const words = s.split(/\s+/).filter(Boolean);
  const formatted = words.map((w, idx) => {
    const cleanAlpha = w.replace(/[^A-Za-z]/g, '');
    const upper = cleanAlpha.toUpperCase();
    // Preserve brand / legal entity acronyms cleanly without mutating user-entered personal name spellings
    if (new Set(['PVT', 'LTD', 'LLP', 'OPC', 'HUF', 'POA', 'BNC', 'SBI', 'PNB', 'HDFC', 'ICICI', 'RBI', 'GST', 'PAN', 'UIDAI']).has(upper)) {
      return w.toUpperCase();
    }
    if (upper === 'IPHONE') return 'iPhone';
    if (upper === 'IPAD') return 'iPad';
    if (upper === 'MACBOOK') return 'MacBook';
    if (/^(s\/o|d\/o|w\/o|c\/o)$/i.test(w)) {
      return w.charAt(0).toUpperCase() + '/' + w.charAt(2).toLowerCase();
    }
    if (/^m\/s$/i.test(w)) return 'M/s';
    const lower = w.toLowerCase();
    if (idx > 0 && LOWERCASE_CONNECTORS.has(lower)) {
      return lower;
    }
    const isAllLower = w === lower;
    const isAllUpper = w === w.toUpperCase() && cleanAlpha.length > 3;
    if (isAllLower || isAllUpper) {
      return lower.replace(/(^|[-'/])([a-z])/g, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);
    }
    // User already entered intentional mixed case: preserve exact characters as typed
    return w;
  });
  return formatted.join(' ');
}

function isIndianStateSegment(seg: string): boolean {
  const n = normStr(seg);
  return Boolean(n && INDIAN_STATES_AND_UTS_NORMS.has(n));
}

/**
 * Reorders inverted Indian address hierarchies so City/District always appears BEFORE State/UT
 * and PIN code appears at the very end ("Mainpuri, Uttar Pradesh - 205001", never "Uttar Pradesh, Mainpuri - 205001").
 */
export function reorderIndianAddressHierarchy(rawAddr: string): string {
  let s = String(rawAddr || '').trim();
  if (!s) return '';

  // Extract trailing PIN code ("- 205001", ", 205001", "PIN: 205001", "PIN 205001")
  let extractedPin = '';
  const pinMatch = s.match(/(?:[-–—,]\s*)?(?:pin\s*(?:code)?\s*[:.\-]?\s*)?(\b\d{6}\b)\s*$/i);
  if (pinMatch) {
    extractedPin = pinMatch[1];
    s = s.slice(0, pinMatch.index).replace(/[,\s-]+$/g, '').trim();
  }

  const rawSegments = s
    .split(',')
    .map((p) => p.replace(/^[,\s-]+|[,\s]+$/g, '').trim())
    .filter(Boolean);

  const nonStateSegments: string[] = [];
  const stateSegments: string[] = [];
  const countrySegments: string[] = [];
  const seenNorm = new Set<string>();

  for (const seg of rawSegments) {
    const n = normStr(seg);
    if (!n || seenNorm.has(n)) continue;
    seenNorm.add(n);
    if (n === 'india') {
      countrySegments.push('India');
    } else if (isIndianStateSegment(seg)) {
      stateSegments.push(seg);
    } else {
      nonStateSegments.push(seg);
    }
  }

  const ordered = [...nonStateSegments, ...stateSegments, ...countrySegments];
  let out = ordered.join(', ').replace(/,\s*,+/g, ', ').trim();
  if (extractedPin && !normStr(out).includes(extractedPin)) {
    out = out ? `${out} - ${extractedPin}` : extractedPin;
  }
  return out;
}

/**
 * Formats Indian residential/commercial addresses cleanly with canonical hierarchy
 * (House/Locality, City, State - PIN) without duplicating consecutive state tokens
 * and WITHOUT auto-correcting or altering user-entered address spelling.
 */
export function polishAddressLine(raw: string): string {
  let s = cleanLegalProseText(raw);
  if (!s) return '';
  s = reorderIndianAddressHierarchy(dedupeLocationRepeats(s));
  s = s
    .split(/(\s+|,\s*)/)
    .map((part, idx) => {
      if (!part || /^\s+$|^,\s*$/.test(part)) return part;
      const cleanAlpha = part.replace(/[^A-Za-z]/g, '');
      if (!cleanAlpha) return part;
      const upper = cleanAlpha.toUpperCase();
      const lower = cleanAlpha.toLowerCase();
      if (new Set(['NCR', 'DL', 'UP', 'MP', 'HP', 'UK', 'UT', 'PIN', 'BNC', 'PWD', 'NHAI']).has(upper)) {
        return part.toUpperCase();
      }
      if (idx > 0 && LOWERCASE_CONNECTORS.has(part.toLowerCase())) return part.toLowerCase();
      if (part === part.toLowerCase() || (part === part.toUpperCase() && cleanAlpha.length > 3)) {
        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      }
      return part;
    })
    .join('');
  return s.replace(/\s{2,}/g, ' ').replace(/\s+([,])/g, '$1').trim();
}

/**
 * Polishes raw non-identity prose into clean sentence-case legal prose,
 * normalizing dates to DD/MM/YYYY, fixing typos/grammar, and enforcing clean punctuation spacing.
 */
export function polishUserSubmittedProse(rawText: string): string {
  let s = stripInlinePricingTags(cleanLegalProseText(rawText));
  if (!s) return '';

  const formattedDate = formatDateDDMMYYYY(s);
  if (formattedDate) return formattedDate;

  // Skip polishing pure codes/IDs/emails/URLs
  if (/^[A-Z0-9\-\/]+$/.test(s) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^https?:\/\//i.test(s)) {
    return s;
  }

  for (const [pattern, replacement] of COMMON_TYPO_REPLACEMENTS) {
    s = s.replace(pattern, replacement as any);
  }

  s = dedupeLocationRepeats(normalizeDatesInProse(s))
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
    .trim();

  s = capitalizePlacesAndInstitutions(preserveAcronymsCase(s));

  if (s && /^[a-z]/.test(s) && !/^(?:iPhone|iPad|iOS|macOS|eBay)\b/.test(s)) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

/**
 * Formats a Schedule of Material Particulars cell value cleanly based on its field label
 * without ever altering user-entered person names, residential addresses, or ID/serial/IMEI/phone/email numbers.
 */
export function polishParticularValue(label: string, rawText: string): string {
  const s = cleanLegalProseText(rawText);
  if (!s) return '';
  if (/^[A-Z0-9\-\/]+$/.test(s) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^https?:\/\//i.test(s)) {
    return s;
  }
  const formattedDate = formatDateDDMMYYYY(s);
  if (formattedDate) return formattedDate;

  const lblLower = String(label || '').toLowerCase();
  if (/\b(?:pan|aadhaar|aadhar|gstin|cin|llpin|tan|imei|serial|chassis|engine|registration|folio|passport|voter|dl|licence|license|account|ifsc|utr|phone|mobile|tel|email|pin\s*code|pincode)\b/i.test(lblLower)) {
    return s;
  }
  if (/\b(?:address|residential|permanent|premises|property\s*location|site\s*address)\b/i.test(lblLower)) {
    return polishAddressLine(s);
  }
  if (/\b(?:location|place|city|town|district|state|venue|handover|colony|locality)\b/i.test(lblLower)) {
    return polishAddressLine(s);
  }
  if (/\b(?:father|mother|husband|spouse|witness|signatory|deponent|applicant|seller|buyer|purchaser|landlord|tenant|lessor|lessee)\b/i.test(lblLower) || /\bname\b/i.test(lblLower)) {
    return formatPersonProperName(s);
  }
  if (/\b(?:brand|model|device|gadget|product|company|firm|bank|college|school|university|office|department|accessory|accessories|color|colour|storage|ram)\b/i.test(lblLower)) {
    return formatPlaceOrEntityName(s);
  }
  return polishUserSubmittedProse(s);
}

/**
 * Detects stale generic boilerplate clauses (e.g. "a certain original document", "original official document")
 * that lack real submitted facts and must be regenerated/rewoven.
 */
export function isGenericBoilerplateClauses(
  clauses: Array<{ title?: string; body?: string }> | undefined | null
): boolean {
  if (!Array.isArray(clauses) || clauses.length === 0) return false;
  const joined = clauses
    .map((c) => `${String(c?.title || '')} ${String(c?.body || '')}`)
    .join(' ');
  return (
    /\ba\s+certain\s+original\s+document\b/i.test(joined) ||
    /\ba\s+certain\s+(?:document|instrument|property)\b/i.test(joined) ||
    /\boriginal\s+official\s+document\b/i.test(joined) ||
    /\bused\s+legal\s+document\b/i.test(joined) ||
    /platform\s+neutrality|agreed\s*(?:&|and)\s*confirmed\s*:\s*platform/i.test(joined) ||
    /\[(?:insert|specify|enter|your)[^\]]*\]/i.test(joined)
  );
}

export function isGenericRolePlaceholderName(val: any): boolean {
  const s = String(val ?? '').trim();
  if (!s) return true;
  return /^(?:first\s*party|second\s*party|seller|buyer|purchaser|tenant|lessee|landlord|lessor|deponent|declarant|executant|acceptor|vendor|client|service\s*provider|disclosing\s*party|receiving\s*party|partner|witness(?:\s*\d+)?|authorized\s*signatory|not\s*provided|n\/?a)$/i.test(s);
}

/**
 * Classifies any document into exactly one of the 4 strict legal categories:
 * 'agreement' | 'affidavit' | 'noc' | 'declaration'
 */
export function classifyLegalDocumentCategory(
  order?: Partial<Order> | null,
  legalData?: Record<string, any> | null,
  nestedCtx?: Partial<NestedOrderContext> | null
): LegalDocumentCategory {
  const titleParts = [
    legalData?.documentTitle,
    order?.formName,
    (order as any)?.documentTitle,
    (order as any)?.serviceName,
    (order as any)?.service_name,
    (order as any)?.title,
    (order as any)?.rawPayload?.title,
    (order as any)?.rawPayload?.formName,
    (order as any)?.raw_payload?.title,
    (order as any)?.raw_payload?.formName,
    legalData?.documentType,
    order?.formType,
    nestedCtx?.documentCategory
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Explicit instrument hints from title always take priority for NOC / Affidavit / Declaration
  if (/\b(noc|no\s*objection|no-objection)\b/i.test(titleParts)) {
    return 'noc';
  }
  if (/\b(affidavit|sworn\s*statement|deponent|on\s*oath)\b/i.test(titleParts)) {
    return 'affidavit';
  }
  if (
    /\b(declaration|consent\s*form|consent\s*agreement|consent\s*letter|authority\s*letter|undertaking|indemnity\s*bond|power\s*of\s*attorney|video\s*release|audio\s*release|release\s*form|self[\s-]declaration|proprietorship\s*declaration)\b/i.test(
      titleParts
    )
  ) {
    // Watch out for "Old Vehicle Sales & Purchase Declaration" vs bilateral "Agreement"
    if (!/\b(rent\s*agreement|lease\s*agreement|service\s*agreement|vendor\s*agreement|nda|non-disclosure)\b/i.test(titleParts)) {
      return 'declaration';
    }
  }

  const aiStyle = String(legalData?.instrumentStyle || '').toLowerCase().trim();
  if (aiStyle === 'noc') return 'noc';
  if (aiStyle === 'affidavit') return 'affidavit';
  if (aiStyle === 'declaration') return 'declaration';
  if (aiStyle === 'bilateral_agreement' || aiStyle === 'agreement' || aiStyle === 'deed') {
    return 'agreement';
  }

  if (
    /\b(agreement|contract|lease|rent|leave\s*and\s*license|nda|non-disclosure|freelancer|vendor|sponsorship|co-founder|cofounder|sale|purchase|mou|memorandum|partnership\s*deed)\b/i.test(
      titleParts
    )
  ) {
    return 'agreement';
  }

  const affObj = legalData?.affidavitDetails;
  if (affObj && typeof affObj === 'object' && Object.values(affObj).some((v) => v && String(v).trim() !== '')) {
    return 'affidavit';
  }

  return nestedCtx?.hasRealParty2 ? 'agreement' : 'declaration';
}

export interface PartyRoleLabels {
  party1Short: string;
  party1Full: string;
  party2Short: string;
  party2Full: string;
}

export function getPartyRoleLabels(
  category: LegalDocumentCategory,
  titleOrType: string
): PartyRoleLabels {
  const lower = String(titleOrType || '').toLowerCase();
  if (category === 'affidavit') {
    return {
      party1Short: 'DEPONENT',
      party1Full: 'DEPONENT',
      party2Short: 'NOT APPLICABLE',
      party2Full: 'NOT APPLICABLE'
    };
  }
  if (category === 'noc') {
    return {
      party1Short: 'ISSUER / OWNER',
      party1Full: 'ISSUER / LANDLORD',
      party2Short: 'APPLICANT',
      party2Full: 'APPLICANT / PERMITTED USER'
    };
  }
  if (category === 'declaration') {
    return {
      party1Short: 'DECLARANT',
      party1Full: 'DECLARANT / AUTHORIZED SIGNATORY',
      party2Short: 'RECIPIENT',
      party2Full: 'COUNTERPARTY / RECIPIENT'
    };
  }

  if (/\bleave\s*(?:and|&)\s*licen[cs]e\b/i.test(lower)) {
    return {
      party1Short: 'LICENSOR',
      party1Full: 'FIRST PARTY (LICENSOR)',
      party2Short: 'LICENSEE',
      party2Full: 'SECOND PARTY (LICENSEE)'
    };
  }
  if (/\b(rent|lease|tenancy|landlord|lessor)\b/i.test(lower)) {
    return {
      party1Short: 'LANDLORD / LESSOR',
      party1Full: 'FIRST PARTY (LANDLORD / LESSOR)',
      party2Short: 'TENANT / LESSEE',
      party2Full: 'SECOND PARTY (TENANT / LESSEE)'
    };
  }
  if (/\b(sale|purchase|gadget|electronics|vehicle|laptop|mobile|phone|equipment\s*sale)\b/i.test(lower)) {
    return {
      party1Short: 'SELLER',
      party1Full: 'FIRST PARTY (SELLER)',
      party2Short: 'BUYER',
      party2Full: 'SECOND PARTY (BUYER)'
    };
  }
  if (/\b(nda|non-disclosure|confidential)\b/i.test(lower)) {
    return {
      party1Short: 'DISCLOSING PARTY',
      party1Full: 'FIRST PARTY (DISCLOSING PARTY)',
      party2Short: 'RECEIVING PARTY',
      party2Full: 'SECOND PARTY (RECEIVING PARTY)'
    };
  }
  if (/\b(freelancer|vendor|service|contractor|consultancy|sponsorship|influencer)\b/i.test(lower)) {
    return {
      party1Short: 'CLIENT / PRINCIPAL',
      party1Full: 'FIRST PARTY (CLIENT / PRINCIPAL)',
      party2Short: 'SERVICE PROVIDER / VENDOR',
      party2Full: 'SECOND PARTY (SERVICE PROVIDER)'
    };
  }
  if (/\b(co[\s-]*founder|founder|partnership|llp|joint\s*venture)\b/i.test(lower)) {
    return {
      party1Short: 'FIRST PARTNER / FOUNDER',
      party1Full: 'FIRST PARTY (PARTNER / CO-FOUNDER)',
      party2Short: 'SECOND PARTNER / FOUNDER',
      party2Full: 'SECOND PARTY (PARTNER / CO-FOUNDER)'
    };
  }
  if (/\b(employment|offer|appointment|retainership)\b/i.test(lower)) {
    return {
      party1Short: 'EMPLOYER',
      party1Full: 'FIRST PARTY (EMPLOYER)',
      party2Short: 'EMPLOYEE',
      party2Full: 'SECOND PARTY (EMPLOYEE)'
    };
  }
  return {
    party1Short: 'FIRST PARTY',
    party1Full: 'FIRST PARTY (EXECUTANT)',
    party2Short: 'SECOND PARTY',
    party2Full: 'SECOND PARTY (ACCEPTOR)'
  };
}

function getSemanticTopicBucket(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(above\s*18|18\s*years|age\s*of\s*majority|major\s+and\s+competent)\b/.test(lower)) return 'age_majority';
  if (/\b(stolen|lawful\s*owner|clear\s*title|free\s*from\s*(?:all\s*)?encumbrance|rightful\s*owner)\b/.test(lower))
    return 'ownership_non_stolen';
  if (/\b(inspected|physical\s*inspection|verified\s*the\s*condition|as-is-where-is|working\s*condition)\b/.test(lower))
    return 'inspection_condition';
  if (/\b(data\s*privacy|personal\s*data|factory\s*reset|wipe|erased\s*all\s*data)\b/.test(lower))
    return 'data_privacy';
  if (/\b(governing\s*law|exclusive\s*jurisdiction|competent\s*courts)\b/.test(lower))
    return 'governing_law';
  if (/\b(nothing\s*material\s*has\s*been\s*concealed|true\s*and\s*correct\s*to\s*the\s*best)\b/.test(lower))
    return 'truth_non_concealment';
  return null;
}

function tokenJaccard(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
  const wordsB = new Set(b.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let inter = 0;
  wordsA.forEach((w) => {
    if (wordsB.has(w)) inter += 1;
  });
  return inter / (wordsA.size + wordsB.size - inter);
}

function stripLeadingClauseNumber(txt: string): string {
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
  /^(?:stamp\s*duty\s*(?:paid\s*by|amount|value|mode|option|cost\s*paid\s*by)|stamp\s*paper\s*(?:value|amount|mode|option|override)|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|e[\s-]*stamp\s*(?:value|mode)|state\s*\/?\s*union\s*territory|document\s*category|selected\s*plan|plan\s*(?:selected|name|type|option)|delivery\s*(?:plan|mode|type)|signing\s*mode|service\s*(?:plan|mode)|total\s*(?:amount\s*)?payable(?:\s*post[\s-]*delivery)?(?:\s*\(inr\))?|total\s*price|order\s*id|submission\s*(?:kind|type|mode)|with\s*witness\s*sign.*|witness\s*add[\s-]*on.*|submitted\s*(?:date|time|timestamp))$/i;

/**
 * Strips broken/metadata clauses, filters out platform indemnity disclaimers & leaked stamp/billing/pricing/plan clauses,
 * removes duplicate leading numbering ("1. 1. ..."), repairs awkward template leftovers, and deduplicates covenants.
 */
export function deduplicateAndCleanClauses(rawClauses: Array<{ id?: string; title?: string; body?: string }>): CleanClause[] {
  const cleanedList: CleanClause[] = [];
  const seenBuckets = new Set<string>();
  const seenNormalizedBodies: string[] = [];

  for (let i = 0; i < rawClauses.length; i++) {
    const c = rawClauses[i];
    if (!c) continue;

    const rawTitleOrig = String(c.title || '').trim();
    const rawBodyOrig = String(c.body || '').trim();

    if (isPlatformIndemnityText(rawTitleOrig) || isPlatformIndemnityText(rawBodyOrig)) continue;
    if (isBannedNoiseKey(rawTitleOrig) && isBannedNoiseText(rawBodyOrig)) continue;
    if (
      isBannedNoiseText(rawBodyOrig) ||
      /total\s*(?:amount\s*)?payable\s*post[\s-]*delivery|with\s*witness\s*sign|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|submission\s*kind|\+\s*(?:₹|rs\.?)\s*49\s*optional|\bmandatory\s+yes\s*49\b|\bselected\s*plan\b|\b100\s*%\s*online\b|\bwith\s*digital\s*e-?sign\b/i.test(`${rawTitleOrig} ${rawBodyOrig}`)
    ) {
      continue;
    }

    const rawTitle = stripInlinePricingTags(rawTitleOrig);
    const rawBody = stripInlinePricingTags(rawBodyOrig);

    let cleanBody = stripLeadingClauseNumber(polishUserSubmittedProse(rawBody));
    let cleanTitle = stripLeadingClauseNumber(polishUserSubmittedProse(rawTitle));

    // Repair broken leftover template sentences
    cleanBody = cleanBody
      .replace(/^the\s+who\s+will\s+pay\s*[—:\-]*\s*([^—:\-]{2,80}?)\s*(?:is\s+specifically\s+agreed\s+and\s+recorded\s+as|stands\s+fixed\s+and\s+recorded\s+at)\s*/i, 'Responsibility for $1 shall be borne by ')
      .replace(/^the\s+second\s+party\s+tenant\s+full\s+legal\s+name\s+is\s+specifically\s+agreed\s+and\s+recorded\s+as\s+/i, 'The Tenant / Lessee named in this Agreement is ')
      .replace(/\s+is\s+specifically\s+agreed\s+and\s+recorded\s+as\s+/i, ' shall be ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (cleanBody && /^[a-z]/.test(cleanBody)) cleanBody = cleanBody.charAt(0).toUpperCase() + cleanBody.slice(1);

    if (!cleanBody || isBannedNoiseText(cleanBody)) continue;
    if (isBannedNoiseKey(cleanTitle) || STAMP_OR_HEADER_LEAK_TITLE_RE.test(cleanTitle)) {
      if (
        STAMP_OR_HEADER_LEAK_TITLE_RE.test(cleanTitle) ||
        /^(?:that\s+)?(?:the\s+)?stamp\s*(?:duty|paper)\s*(?:paid\s*by|value|amount|mode|cost)\b/i.test(cleanBody)
      ) {
        continue;
      }
      cleanTitle = '';
    }
    if (/^(?:that\s+)?(?:the\s+)?stamp\s*duty\s*(?:cost\s*)?(?:paid\s*by|is\s+paid\s+by)\b/i.test(cleanBody)) {
      continue;
    }

    const combined = `${cleanTitle} ${cleanBody}`.trim();
    const normBody = normStr(cleanBody);
    if (!normBody || normBody.length < 10) continue;

    // Exact or near-exact duplicate check
    if (seenNormalizedBodies.some((prev) => prev === normBody || tokenJaccard(prev, cleanBody) >= 0.78)) {
      continue;
    }

    // Topic bucket deduplication for common repeated checkbox confirmations
    const topicBucket = getSemanticTopicBucket(combined);
    if (topicBucket) {
      if (seenBuckets.has(topicBucket)) continue;
      seenBuckets.add(topicBucket);
    }

    seenNormalizedBodies.push(cleanBody);
    cleanedList.push({
      id: String(c.id || `clause-${cleanedList.length + 1}`),
      title: cleanTitle || `Clause ${cleanedList.length + 1}`,
      body: cleanBody.endsWith('.') || cleanBody.endsWith('।') ? cleanBody : `${cleanBody}.`
    });
  }

  return cleanedList;
}

/**
 * Extracts clean, human-readable particulars rows (e.g., Item/Gadget, Model, Serial/IMEI,
 * Price, Property, Gap Period, Old/New Name) while stripping raw metadata & noise keys.
 */
export function extractCleanParticularsRows(
  entries: Array<{ key: string; label: string; value: any }>,
  alreadyCoveredKeys: Set<string>
): ParticularsRow[] {
  const rows: ParticularsRow[] = [];
  const seenLabels = new Set<string>();

  const pushRow = (label: string, value: string) => {
    const cleanLbl = cleanLegalProseText(label);
    const cleanVal = polishParticularValue(cleanLbl || label, value);
    if (!cleanLbl || !cleanVal) return;
    if (isBannedNoiseKey(cleanLbl) || isBannedNoiseText(cleanVal)) return;
    if (isPlatformIndemnityText(cleanLbl) || isPlatformIndemnityText(cleanVal)) return;
    const nl = normStr(cleanLbl);
    if (!nl || seenLabels.has(nl)) return;
    seenLabels.add(nl);
    rows.push({ label: cleanLbl, value: cleanVal });
  };

  for (const entry of entries) {
    const nk = normStr(entry.key);
    if (alreadyCoveredKeys.has(nk) || isBannedNoiseKey(entry.key) || isBannedNoiseKey(entry.label)) {
      continue;
    }
    if (isMissingPlaceholderValue(entry.value)) {
      continue;
    }

    // Unwrap `termsResponses` arrays cleanly instead of printing "Terms Responses (1): topic: ..., answer: ..."
    if (nk === 'termsresponses' || nk === 'checkboxresponses' || nk === 'declarationresponses') {
      if (Array.isArray(entry.value)) {
        for (const item of entry.value) {
          if (item && typeof item === 'object') {
            const topic = String(item.topic || item.title || item.label || item.question || '').trim();
            const ans = String(item.answer || item.value || item.response || '').trim();
            if (
              topic &&
              ans &&
              !isMissingPlaceholderValue(ans) &&
              !isPlatformIndemnityText(topic) &&
              !isPlatformIndemnityText(ans) &&
              !isBannedNoiseText(ans)
            ) {
              pushRow(topic, ans);
            }
          }
        }
      }
      continue;
    }

    if (Array.isArray(entry.value)) {
      const cleanedItems = entry.value
        .map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')))
        .map((s) => cleanLegalProseText(s))
        .filter((s) => s && !isBannedNoiseText(s));
      if (cleanedItems.length > 0 && cleanedItems.every((s) => !s.startsWith('{'))) {
        pushRow(entry.label, cleanedItems.join('; '));
      }
      continue;
    }

    if (typeof entry.value === 'object' && entry.value !== null) {
      for (const [subK, subV] of Object.entries(entry.value)) {
        if (subV === null || subV === undefined || typeof subV === 'boolean') continue;
        pushRow(`${entry.label} — ${subK}`, String(subV));
      }
      continue;
    }

    pushRow(entry.label, String(entry.value ?? ''));
  }

  return rows;
}

export interface ViewQaEntry {
  kind: 'field' | 'declaration';
  pageTitle: string;
  key: string;
  question: string;
  answer: string;
}

export const VIEW_CORE_PERSON_PROP_NORMS = new Set([
  'fullname', 'name', 'firstpartyname', 'party1name', 'landlordname', 'lessorname',
  'deponentname', 'ownername', 'sellername', 'clientname', 'disclosingpartyname',
  'secondpartyname', 'secondpartyfullname', 'party2name', 'tenantname', 'lesseename',
  'buyername', 'receivingpartyname', 'serviceprovidername', 'vendorname', 'applicantname',
  'fatherhusbandname', 'fathername', 'husbandname', 'relativename', 'relationshiptype',
  'fatherorhusbandname', 'fatherhusbandspousename',
  'age', 'dob', 'dateofbirth', 'birthdate', 'ageordob', 'agedob', 'deponentdob',
  'pan', 'pannumber', 'pancard', 'aadhaar', 'aadhaarnumber', 'aadhaarlast4',
  'phone', 'mobile', 'mobilenumber', 'phonenumber', 'contactnumber', 'email', 'emailid', 'emailaddress',
  'address', 'fulladdress', 'residentialaddress', 'permanentaddress', 'currentaddress', 'pincode', 'postalcode', 'zip',
  'state', 'stateut', 'stateorut', 'jurisdictionstate', 'documentcategory',
  'stampdutyvalue', 'stampdutyamount', 'stamppapervalue', 'stampvalue', 'stampamount', 'stampduty',
  'stampdutypaidby', 'stamppaidby', 'dutypaidby', 'costpaidby', 'stamppapermode', 'stamppaperoverride',
  'executiondate', 'executionplace', 'executioncity', 'executionstate',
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

/**
 * Extracts 100% of substantive View Q&A details across Page 1..N,
 * excluding ONLY Proof logs, platform indemnity, customer fee totals, and missing/placeholder answers.
 */
export function collectCompleteViewQaEntries(
  sections: Array<{ title?: string; items?: Array<{ key?: string; question?: string; answer?: string }> }>
): ViewQaEntry[] {
  const results: ViewQaEntry[] = [];
  const seenSig = new Set<string>();

  for (const sec of sections || []) {
    if (!sec || typeof sec !== 'object') continue;
    const pageTitle = String(sec.title || '').trim();
    const secNorm = normStr(pageTitle);
    if (secNorm === 'submissionoverview' || /proof|consent/i.test(pageTitle)) continue;

    const isOrderMetaSec =
      secNorm === 'orderformdetails' ||
      secNorm === 'orderandformdetails' ||
      secNorm === 'orderdetails' ||
      secNorm === 'ordersummary';

    for (const item of sec.items || []) {
      if (!item || typeof item !== 'object') continue;
      const rawKey = String(item.key || '').trim();
      const qClean = cleanLegalProseText(String(item.question || ''));
      const rawA = String(item.answer ?? '').trim();
      if (!qClean || !rawA) continue;

      if (isOrderMetaSec && (normStr(qClean) === 'date' || isBannedNoiseKey(rawKey || qClean))) {
        continue;
      }
      if (isBannedNoiseKey(rawKey) || isBannedNoiseKey(qClean)) continue;
      if (isPlatformIndemnityText(qClean) || isPlatformIndemnityText(rawA)) continue;
      if (isMissingPlaceholderValue(rawA)) continue;

      if (/^(?:not\s*ticked\s*\(unchecked\)|unchecked|not\s*ticked)$/i.test(rawA)) {
        continue;
      }

      if (/^(?:ticked\s*\(checked\)|checked|ticked|confirmed|filled)$/i.test(rawA)) {
        if (qClean.length >= 14 && !/^(?:is\s*above\s*18|above\s*18)$/i.test(qClean)) {
          const sig = `decl::${normStr(qClean)}`;
          if (!seenSig.has(sig)) {
            seenSig.add(sig);
            results.push({ kind: 'declaration', pageTitle, key: rawKey || qClean, question: qClean, answer: 'Confirmed' });
          }
        }
        continue;
      }

      const normalizedBool = /^true$/i.test(rawA) ? 'Yes' : /^false$/i.test(rawA) ? 'No' : rawA;
      const aClean = cleanLegalProseText(normalizedBool) || normalizedBool;
      if (!aClean || isMissingPlaceholderValue(aClean) || isBannedNoiseText(aClean)) continue;

      const sig = `field::${normStr(qClean)}::${normStr(aClean)}`;
      if (seenSig.has(sig)) continue;
      seenSig.add(sig);

      results.push({
        kind: 'field',
        pageTitle,
        key: rawKey || qClean,
        question: qClean,
        answer: aClean
      });
    }
  }

  return results;
}

const SPLIT_ADDRESS_SLOT_PATTERNS: Array<{ slot: 'line1' | 'street' | 'landmark' | 'locality' | 'city' | 'state' | 'pincode'; re: RegExp }> = [
  { slot: 'pincode', re: /\b(?:pin\s*code|pincode|postal\s*code|zip\s*code|zip)\b|^pin$/i },
  { slot: 'line1', re: /\b(?:house|flat|apartment|apt|door|plot|building|bldg|tower|floor|room|shop|unit|suite|khasra|khatauni|address\s*line\s*1)\b/i },
  { slot: 'street', re: /\b(?:street|road|lane|marg|gali|chowk|avenue|highway|sector\s*road|address\s*line\s*2)\b/i },
  { slot: 'landmark', re: /\b(?:landmark|near\s*by|opposite|adj(?:acent)?)\b/i },
  { slot: 'locality', re: /\b(?:locality|area|colony|sector|phase|ward|mohalla|nagar|vihar|enclave|village|gram|post\s*office|tehsil|taluka|block|sub\s*district)\b/i },
  { slot: 'city', re: /\b(?:city|town|district|dist|municipality)\b/i },
  { slot: 'state', re: /\b(?:state|state\s*\/?\s*ut|province)\b/i }
];

type AddressScope = 'party1' | 'party2' | 'premises' | 'witness1' | 'witness2';

export interface AssembledSplitAddresses {
  party1FullAddress: string;
  party1Pincode: string;
  party2FullAddress: string;
  party2Pincode: string;
  premisesFullAddress: string;
  witness1Address: string;
  witness2Address: string;
  assembledList: Array<{ scope: string; fullAddress: string }>;
  consumedEntrySignatures: Set<string>;
}

export function entrySignature(entry: ViewQaEntry): string {
  return `${normStr(entry.key || entry.question)}::${normStr(entry.answer)}`;
}

function isCurrencyOrNonAddressValue(val: string, allowPin = false): boolean {
  const s = String(val || '').trim();
  if (!s) return true;
  if (/^(?:₹|rs\.?|inr)\s*\d/i.test(s)) return true;
  if (/₹/.test(s)) return true;
  if (allowPin && /^\d{6}$/.test(s)) return false;
  if (/^[\d,./\-\s]+$/.test(s)) return true;
  if (/^\d+\s*(?:months?|years?|days?|sq\.?\s*ft\.?|sqft|sq\.?\s*m\.?|sqm|bhk|units?|rooms?|floors?|percent|%|rupees|inr)\b/i.test(s)) return true;
  return false;
}

function classifyAddressEntry(entry: ViewQaEntry): {
  scope: AddressScope;
  slot: 'line1' | 'street' | 'landmark' | 'locality' | 'city' | 'state' | 'pincode' | 'full';
} | null {
  if (entry.kind !== 'field' || isMissingPlaceholderValue(entry.answer)) return null;
  const combined = `${entry.key} ${entry.question}`;
  const pageCtx = `${entry.pageTitle} ${entry.key} ${entry.question}`.toLowerCase();

  // Skip incident/loss place, jurisdiction-only state, AND any money/stamp/rent/area/tenure/meta field
  if (
    /\b(?:lost|loss|incident|birth|execution|verification|jurisdiction|police\s*station|newspaper|court|stamp|duty|rent|deposit|fee|fees|price|charge|charges|amount|cost|value|rate|tax|total|payable|recommended|minimum|payment|billing|tenure|duration|month|year|day|who\s*will\s*pay|sq\s*\.?\s*ft|sqft|carpet|built[\s-]*up|dimension|size|bedroom|washroom|bathroom|parking|maintenance|electricity|water|brokerage|security|advance|notice|lock[\s-]*in)\b/i.test(
      combined
    )
  ) {
    return null;
  }

  let slot: 'line1' | 'street' | 'landmark' | 'locality' | 'city' | 'state' | 'pincode' | 'full' | null = null;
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

  // Guard against currency/numeric values (e.g. "₹100") leaking into address lines
  if (isCurrencyOrNonAddressValue(entry.answer, slot === 'pincode')) {
    return null;
  }

  let scope: AddressScope = 'party1';
  if (/\bwitness\s*2\b/i.test(pageCtx)) scope = 'witness2';
  else if (/\bwitness(?:\s*1)?\b/i.test(pageCtx)) scope = 'witness1';
  else if (/\b(?:property|premises|rented|leased|shop|office|commercial|business|site|registered\s*office|scheduled)\b/i.test(pageCtx)) {
    scope = 'premises';
  } else if (/\b(?:party\s*2|second\s*party|tenant|lessee|buyer|purchaser|receiving\s*party|counterparty|vendor|service\s*provider)\b/i.test(pageCtx)) {
    scope = 'party2';
  }

  return { scope, slot };
}

/**
 * Merges base address text with split address components and PIN without duplicating segments
 * and strictly rejecting currency/stamp amounts like "₹100".
 */
export function mergeAddressSegments(
  parts: Array<string | undefined | null>,
  pincode?: string | null
): string {
  const cleanCandidates: string[] = [];
  let detectedPin = String(pincode || '').replace(/[^0-9A-Za-z-]/g, '').trim();

  for (const raw of parts) {
    let val = cleanLegalProseText(String(raw || '').replace(/^[,\s-]+|[,\s]+$/g, ''));
    if (!val || isMissingPlaceholderValue(val)) continue;
    // Strip accidental leading currency/stamp tokens such as "₹100, 43, Bhagat Singh Marg..."
    val = val.replace(/^(?:(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?\s*[,;:\-–—]+\s*)+/i, '').trim();
    if (!val || isCurrencyOrNonAddressValue(val, false)) continue;
    const pinMatch = val.match(/(?:[-–—,]\s*)?(?:pin\s*(?:code)?\s*[:.\-]?\s*)?(\b\d{6}\b)\s*$/i);
    if (pinMatch) {
      if (!detectedPin) detectedPin = pinMatch[1];
      const stripped = val.slice(0, pinMatch.index).replace(/[,\s-]+$/g, '').trim();
      if (stripped) val = stripped;
    }
    if (val) cleanCandidates.push(val);
  }

  // Partition non-state segments before Indian State/UT segments so State never precedes City!
  // Within non-state segments, multi-comma full addresses come first while preserving caller order for local segments.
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

  const prioritized = [...prioritizedNonState, ...stateCandidates];
  const cleanParts: string[] = [];
  const seenLower = new Set<string>();

  for (const val of prioritized) {
    const normVal = normStr(val);
    if (!normVal || seenLower.has(normVal)) continue;
    if (cleanParts.some((prev) => normStr(prev).includes(normVal))) continue;
    seenLower.add(normVal);
    cleanParts.push(val);
  }

  const rawJoined = cleanParts.join(', ').replace(/,\s*,+/g, ', ').trim();
  let combined = reorderIndianAddressHierarchy(rawJoined);
  if (detectedPin && detectedPin.length >= 4 && !normStr(combined).includes(normStr(detectedPin))) {
    combined = combined ? `${combined} - ${detectedPin}` : detectedPin;
  }
  return combined;
}

/**
 * Detects fragmented address fields across View Q&A entries (House/Flat, Street/Road, Landmark,
 * Area/Locality, City/District, State, PIN Code) for Party 1, Party 2, Premises, and Witnesses,
 * and assembles them cleanly into full addresses without losing parts or leaking pieces into tables.
 */
export function assembleSplitAddresses(entries: ViewQaEntry[]): AssembledSplitAddresses {
  type Bucket = {
    full?: string;
    line1: string[];
    street: string[];
    landmark: string[];
    locality: string[];
    city: string[];
    state: string[];
    pincode?: string;
    sigs: string[];
    nonStateCount: number;
  };
  const makeBucket = (): Bucket => ({
    line1: [],
    street: [],
    landmark: [],
    locality: [],
    city: [],
    state: [],
    sigs: [],
    nonStateCount: 0
  });
  const pushUniquePart = (arr: string[], val: string) => {
    const nv = normStr(val);
    if (!nv) return;
    if (!arr.some((x) => normStr(x) === nv)) arr.push(val);
  };
  const buckets: Record<AddressScope, Bucket> = {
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
    if (cls.slot !== 'state') {
      b.nonStateCount += 1;
    }
  }

  const consumedEntrySignatures = new Set<string>();
  const finalizeBucket = (b: Bucket): { fullAddress: string; pincode: string } => {
    // Only assemble if we have a real address or non-state local components (avoid turning standalone Jurisdiction State into an address)
    if (!b.full && b.nonStateCount === 0) {
      return { fullAddress: '', pincode: '' };
    }
    const orderedParts = b.full
      ? [b.full, ...b.line1, ...b.street, ...b.landmark, ...b.locality, ...b.city, ...b.state]
      : [...b.line1, ...b.street, ...b.landmark, ...b.locality, ...b.city, ...b.state];
    const fullAddress = mergeAddressSegments(orderedParts, b.pincode);
    if (fullAddress) {
      b.sigs.forEach((sig) => consumedEntrySignatures.add(sig));
    }
    return { fullAddress, pincode: b.pincode || '' };
  };

  const p1 = finalizeBucket(buckets.party1);
  const p2 = finalizeBucket(buckets.party2);
  const prem = finalizeBucket(buckets.premises);
  const w1 = finalizeBucket(buckets.witness1);
  const w2 = finalizeBucket(buckets.witness2);

  const assembledList: Array<{ scope: string; fullAddress: string }> = [];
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

/**
 * Checks whether a View Q&A item is already meaningfully represented in the rendered/AI text,
 * recognizing verbatim values, assembled split addresses, AND polished AI rewrites
 * so raw or split fragments are never re-dumped into duplicate tables or clauses.
 */
export function isViewEntryCoveredInText(
  entry: ViewQaEntry,
  searchableText: string,
  searchableNorm: string
): boolean {
  const qNorm = normStr(entry.question);
  const kNorm = normStr(entry.key);

  if (entry.kind === 'declaration') {
    if (searchableNorm.includes(qNorm)) return true;
    return tokenJaccard(entry.question, searchableText) >= 0.4;
  }

  const polishedAns = polishUserSubmittedProse(entry.answer);
  const aNorm = normStr(entry.answer);
  const polishedNorm = normStr(polishedAns);
  if (!aNorm) return true;

  // Split address fragments (House/Street/Locality/City/State/Pincode) are covered once present in assembled address/text
  const addrCls = classifyAddressEntry(entry);
  if (addrCls && (searchableNorm.includes(aNorm) || (polishedNorm && searchableNorm.includes(polishedNorm)))) {
    return true;
  }

  // Core personal/header/verification metadata is already rendered in Preamble/Party/Verification blocks
  const isCoreMappedKey = VIEW_CORE_PERSON_PROP_NORMS.has(kNorm) || VIEW_CORE_PERSON_PROP_NORMS.has(qNorm);
  if (isCoreMappedKey) {
    if (searchableNorm.includes(aNorm) || (polishedNorm && searchableNorm.includes(polishedNorm))) {
      return true;
    }
    const coreAnchors = (entry.answer.match(/\d{2,}/g) || []).filter(Boolean);
    if (coreAnchors.length > 0 && coreAnchors.every((num) => searchableNorm.includes(num))) {
      return true;
    }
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
    .map((tok) => normStr(tok))
    .filter((tok) => tok.length >= 2);

  if (answerTokens.length >= 3 || entry.answer.length >= 24) {
    const anchorsPresent = idAndNumberAnchors.every((anc) => searchableNorm.includes(anc));
    if (anchorsPresent) {
      const matchedAnsWords = answerTokens.filter((w) => searchableNorm.includes(w)).length;
      const ansRatio = answerTokens.length > 0 ? matchedAnsWords / answerTokens.length : 1;
      if (ansRatio >= 0.45 || (idAndNumberAnchors.length > 0 && matchedAnsWords >= 1)) {
        return true;
      }
      if (qKeywords.some((kw) => searchableNorm.includes(kw)) && matchedAnsWords >= 1) {
        return true;
      }
    }
  }

  if (!searchableNorm.includes(aNorm) && (!polishedNorm || !searchableNorm.includes(polishedNorm))) {
    return false;
  }
  if (isCoreMappedKey) return true;
  if (qKeywords.length >= 2) {
    const matched = qKeywords.filter((kw) => searchableNorm.includes(kw)).length;
    return matched >= Math.min(2, qKeywords.length);
  }
  return qKeywords.some((kw) => searchableNorm.includes(kw));
}

function stripQuestionPromptPrefix(rawQ: string): string {
  return cleanLegalProseText(rawQ)
    .replace(/^(?:please\s+)?(?:enter|specify|provide|select|mention|state|write|give|fill)\s+(?:the\s+|your\s+)?/i, '')
    .replace(/^(?:what|which)\s+(?:is|are|was|were)\s+(?:the\s+|your\s+)?/i, '')
    .replace(/^(?:details?|particulars?|description)\s+of\s+(?:the\s+)?/i, '')
    .replace(/^(?:whether|do\s+you|have\s+you|has\s+the|are\s+you|is\s+the|did\s+you|will\s+you|can\s+the)\s+/i, '')
    .replace(/\?+$/g, '')
    .trim();
}

function lowerFirst(str: string): string {
  if (!str) return '';
  if (/^[A-Z]{2,}/.test(str)) return str; // preserve acronyms like PAN, GST, NOC, FIR
  return str.charAt(0).toLowerCase() + str.slice(1);
}

/**
 * Dynamically converts ANY form Q&A pair across all 28-30 form types into natural,
 * authoritative Indian legal prose (NEVER robotic "That regarding X, it is confirmed that Y" text).
 */
export function synthesizeNaturalClauseFromEntry(
  entry: ViewQaEntry,
  category: LegalDocumentCategory
): { title: string; body: string } | null {
  const isAff = category === 'affidavit';
  const isNoc = category === 'noc';
  const lead = isAff ? 'That ' : '';

  if (entry.kind === 'declaration') {
    const cleanQ = polishUserSubmittedProse(entry.question);
    if (!cleanQ) return null;
    const body = isAff && !/^(that|i)\b/i.test(cleanQ) ? `That ${lowerFirst(cleanQ)}` : cleanQ;
    return {
      title: deriveClauseTopicTitle(cleanQ, category),
      body: /[.।]$/.test(body) ? body : `${body}.`
    };
  }

  const topicClean = stripInlinePricingTags(stripQuestionPromptPrefix(entry.question) || cleanLegalProseText(entry.question));
  const ans = stripInlinePricingTags(polishUserSubmittedProse(entry.answer));
  if (!topicClean || !ans) return null;
  if (isBannedNoiseKey(entry.key) || isBannedNoiseKey(topicClean) || isBannedNoiseText(topicClean) || isBannedNoiseText(ans)) return null;
  if (/^with\s*witness\s*sign|total\s*payable|submission\s*kind|recommended\s*minimum|\bselected\s*plan\b|\b100\s*%\s*online\b|\bdigital\s*e-?sign\b/i.test(`${topicClean} ${ans}`)) return null;

  const titleCaseTopic = preserveAcronymsCase(
    topicClean
      .replace(/^who\s+will\s+pay\s*[—:\-]*\s*/i, 'Payment Responsibility — ')
      .replace(/\bpan\b/gi, 'PAN')
      .replace(/\bimei\b/gi, 'IMEI')
      .replace(/\bgst\b/gi, 'GST')
      .replace(/\bdob\b/gi, 'DOB')
      .replace(/\bt\.v\.?\b/gi, 'TV')
      .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
  );
  const topicLower = preserveAcronymsCase(topicClean.toLowerCase());

  // Clean natural clause for "Who will pay — Electricity / Water / Maintenance / Utility"
  const whoPaysMatch = topicClean.match(/^who\s+will\s+pay\s*[—:\-]*\s*(.*)$/i);
  if (whoPaysMatch) {
    const item = (whoPaysMatch[1] || 'applicable charges').replace(/^[—:\-\s]+|[—:\-\s]+$/g, '').trim() || 'applicable utility charges';
    return {
      title: `Payment Responsibility — ${preserveAcronymsCase(item.replace(/\b[a-z]/g, (ch) => ch.toUpperCase()))}`,
      body: `Charges and expenses towards ${lowerFirst(item)} shall be borne and paid regularly by ${ans}.`
    };
  }

  // Clean natural clause for visitor / house rules
  if (/\b(?:visit(?:e|ing|or)?\s*rull|visitor\s*(?:policy|rule)|relative\s*visit|guest\s*(?:policy|rule))\b/i.test(`${topicClean} ${ans}`)) {
    const cleanedRule = polishUserSubmittedProse(ans)
      .replace(/^visitor\s*policy\s*:\s*/i, '')
      .trim();
    return {
      title: 'Visitor Policy & House Rules',
      body: /[.।]$/.test(cleanedRule)
        ? `The Tenant / Lessee agrees to abide by the premises visitor rules: ${cleanedRule}`
        : `The Tenant / Lessee agrees to abide by the premises visitor rules: ${cleanedRule}.`
    };
  }

  if (/^(yes|confirmed|true)$/i.test(ans)) {
    const body = `${lead}${topicClean} applies and stands confirmed between the Parties.`;
    return { title: titleCaseTopic, body };
  }
  if (/^(no|false)$/i.test(ans)) {
    const body = `${lead}${topicClean} shall not apply unless separately agreed in writing.`;
    return { title: titleCaseTopic, body };
  }

  // Narrative sentence answer (>= 5 words or ends with a period)
  const wordCount = ans.split(/\s+/).filter(Boolean).length;
  const hasClauseVerb = /\b(is|are|was|were|has|have|had|shall|will|agreed|lost|paid|residing|born|working|studying|carried|executed|authorized|undertake|declare|apply|applies|limit|limited)\b/i.test(ans);

  if (wordCount >= 5 && hasClauseVerb) {
    const body = isAff
      ? (/^(that|i)\b/i.test(ans) ? ans : `That for ${topicLower}, ${lowerFirst(ans)}`)
      : (isNoc ? `I confirm that for ${topicLower}, ${lowerFirst(ans)}` : ans);
    return {
      title: titleCaseTopic,
      body: /[.।]$/.test(body) ? body : `${body}.`
    };
  }

  // Semantic framing by field topic pattern
  if (/\b(?:purpose|reason|cause|ground|objective|intention)\b/i.test(topicClean)) {
    const body = `${lead}the premises/instrument shall be used strictly for ${lowerFirst(ans)} purposes.`;
    return { title: titleCaseTopic, body };
  }
  if (/\b(?:date|period|duration|tenure|year|month|day|gap|validity|effective)\b/i.test(topicClean)) {
    const body = `${lead}the ${topicLower} shall be ${ans}.`;
    return { title: titleCaseTopic, body };
  }
  if (/\b(?:amount|fee|price|rent|deposit|income|turnover|salary|value|consideration|compensation|sum|cost)\b/i.test(topicClean)) {
    const body = `${lead}the ${topicLower} is fixed at ${ans}.`;
    return { title: titleCaseTopic, body };
  }
  if (/\b(?:institution|school|college|university|company|employer|organization|organisation|bank|department|office|authority)\b/i.test(topicClean)) {
    const body = `${lead}the concerned ${topicLower} is ${ans}.`;
    return { title: titleCaseTopic, body };
  }
  if (/\b(?:number|no|id|registration|serial|imei|chassis|engine|account|ifsc|license|licence|certificate|reference)\b/i.test(topicClean)) {
    const body = `${lead}the ${topicLower} is ${ans}.`;
    return { title: titleCaseTopic, body };
  }

  const body = isAff
    ? `That the ${topicLower} is ${ans}.`
    : isNoc
    ? `That the ${topicLower} is confirmed as ${ans}.`
    : `${titleCaseTopic} shall be ${ans}.`;
  return { title: titleCaseTopic, body };
}

/**
 * Ensures any Verification clause paragraph count ("paragraphs 1 to N") matches the exact
 * final number of operative clauses so numbering contradictions never occur.
 */
export function syncVerificationClauseCount(
  verificationClause: string,
  totalClauses: number,
  category: LegalDocumentCategory,
  verificationPlace: string,
  stateName: string,
  verificationDate: string
): string {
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
    synced = synced.replace(
      /\b(paragraph|para|clause)\s+1\b(?!\s*(?:to|[-–—]))/gi,
      (_m, w) => `${w}s 1 to ${n}`
    );
  }
  if (category === 'affidavit' && !/^verification\s*:/i.test(synced)) {
    synced = `VERIFICATION: ${synced}`;
  }
  return synced;
}

export interface FallbackClauseContext {
  docCategory: LegalDocumentCategory;
  docTitle: string;
  party1Name: string;
  party1Address?: string;
  nocRecipientName?: string;
  purpose?: string;
  execPlace: string;
  propAddress?: string;
  affidavit?: {
    oldName?: string;
    newName?: string;
    reasonForAffidavit?: string;
    gapDuration?: string;
    educationalInstitution?: string;
    declarationStatements?: string[];
  };
  particularsRows: ParticularsRow[];
  viewQaEntries: ViewQaEntry[];
  confirmedDeclarationTexts: string[];
  mandatoryClauses?: string[];
  actReference?: string;
}

function findEntryVal(entries: ViewQaEntry[], keyPatterns: RegExp[], excludeAnswerPattern?: RegExp): string {
  for (const pat of keyPatterns) {
    const found = entries.find((e) => {
      if (e.kind !== 'field') return false;
      if (!pat.test(e.key) && !pat.test(e.question)) return false;
      if (!e.answer || isMissingPlaceholderValue(e.answer)) return false;
      if (isPlatformIndemnityText(e.question) || isPlatformIndemnityText(e.answer) || isBannedNoiseText(e.answer)) return false;
      if (/^\s*agreed\s*(?:&|and)\s*confirmed\s*:/i.test(e.answer)) return false;
      if (excludeAnswerPattern && excludeAnswerPattern.test(e.answer.trim())) return false;
      return true;
    });
    if (found) {
      return found.answer.trim();
    }
  }
  return '';
}

/**
 * Resolves explicit witness opt-in / opt-out across payload & legalData so Witness blocks and
 * "in the presence of the witnesses named below" appear ONLY when selected/submitted.
 */
export function resolveWitnessSelection(
  orderLike: Record<string, any> | null | undefined,
  submittedWitnesses: Array<{ name?: string; address?: string; phone?: string }> = []
): { includeWitnesses: boolean; explicitlyOptedOut: boolean; explicitlyOptedIn: boolean } {
  const o = (orderLike && typeof orderLike === 'object') ? orderLike : {};
  const raw = (o.rawPayload && typeof o.rawPayload === 'object')
    ? o.rawPayload
    : (o.raw_payload && typeof o.raw_payload === 'object')
      ? o.raw_payload
      : o;
  const orig = (raw.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object') ? raw.originalReceivedPayload : {};
  const ld = (o.legalData && typeof o.legalData === 'object') ? o.legalData : {};
  const blocks = (raw.Blocks || raw.blocks || orig.Blocks || orig.blocks || o.Blocks || o.blocks || {}) as Record<string, any>;
  const b5 = (blocks.block5_witness_verification_and_meta || {}) as Record<string, any>;
  const formData = (raw.formData || raw.fields || raw.answers || {}) as Record<string, any>;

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
    if (/^(?:yes|true|with\s*witness(?:es)?|include|required|opt\s*in)$/i.test(s) || (/\bwith\s*witness/i.test(s) && !/without/i.test(s))) {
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

function deriveClauseTopicTitle(text: string, category: LegalDocumentCategory): string {
  const lower = text.toLowerCase();
  if (/\b(18|majority|major|competent)\b/.test(lower)) return 'Age & Legal Competency';
  if (/\b(stolen|lawful\s*owner|clear\s*title|encumbrance|rightful)\b/.test(lower)) return 'Ownership & Clear Title';
  if (/\b(inspect|condition|working|as-is)\b/.test(lower)) return 'Inspection & Condition';
  if (/\b(data\s*privacy|personal\s*data|factory\s*reset|wipe)\b/.test(lower)) return 'Data Privacy & Erasure';
  if (/\b(jurisdiction|governing\s*law|dispute|courts?)\b/.test(lower)) return 'Governing Law & Jurisdiction';
  if (/\b(true|correct|knowledge|conceal|truth)\b/.test(lower)) return 'Truth & Non-Concealment';
  if (/\b(indemnif|liab|harm|risk)\b/.test(lower)) return 'Risk & Indemnification';
  return category === 'affidavit' ? 'Solemn Affirmation' : category === 'noc' ? 'Condition of No Objection' : 'Covenant';
}

export interface SubmittedDocumentSubject {
  docName: string;
  docNumber: string;
  docDetails: string;
}

const GENERIC_DOC_TYPE_VALUES = /^(?:affidavit|noc|agreement|declaration|deed|legal|custom_document|residential|commercial)$/i;

/**
 * Dynamically extracts the specific document name and number/reference (e.g., "PAN Card", "BIFY8AFJN8")
 * from View Q&A entries across varying form labels, never confusing category labels with document names.
 */
export function extractSubmittedDocumentSubject(
  entries: ViewQaEntry[],
  hints?: { docTitle?: string; pan?: string; aadhaar?: string }
): SubmittedDocumentSubject {
  const safeEntries = Array.isArray(entries) ? entries : [];

  const findDocNameVal = (patterns: RegExp[]): string => {
    for (const pat of patterns) {
      const found = safeEntries.find(
        (e) =>
          e.kind === 'field' &&
          (pat.test(e.key) || pat.test(e.question)) &&
          !isMissingPlaceholderValue(e.answer) &&
          !GENERIC_DOC_TYPE_VALUES.test(String(e.answer).trim())
      );
      if (found) return found.answer.trim();
    }
    return '';
  };

  let rawDocName = findDocNameVal([
    /lostdocumentname/i,
    /lost\s*document\s*name/i,
    /name\s*of\s*(?:the\s*)?lost\s*document/i,
    /which\s*document/i,
    /document\s*(?:lost|misplaced|missing)/i,
    /^lost\s*document$/i,
    /^missing\s*document$/i,
    /original\s*document\s*(?:name|type)?/i,
    /lost\s*(?:item|certificate|card|record)(?:\s*name|\s*type)?/i,
    /^(?:document|certificate|id|card)\s*(?:name|type)$/i,
    /lostdocname|missingdocument|documentname|docname|certificatename/i
  ]);

  let rawDocNumber = findEntryVal(safeEntries, [
    /lostdocumentnumber/i,
    /lost\s*document\s*(?:number|no\.?|id|ref)/i,
    /lost.*document.*(?:no|num|number)/i,
    /lostdoc(?:num|no)/i,
    /^(?:document|certificate|roll|registration|policy|folio|serial|reference|passport|licence|license|rc|dl|card)\s*(?:number|no\.?|id)$/i,
    /\b(?:document|certificate|roll|registration)\s*(?:number|no\.?)\b/i,
    /documentnumber|docnumber|docno|certificatenumber|rollnumber|registrationnumber|cardnumber/i
  ]);

  const rawDocDetails = polishUserSubmittedProse(
    findEntryVal(safeEntries, [
      /lostdocumentdetails/i,
      /lost\s*document\s*details/i,
      /particulars\s*of\s*(?:the\s*)?(?:lost\s*)?document/i
    ])
  );

  let docName = polishUserSubmittedProse(rawDocName);
  let docNumber = String(rawDocNumber || '').trim();

  // Infer from details/purpose or PAN/Aadhaar fields if user entered PAN/Aadhaar loss without separate docName/docNumber
  const combinedHintText = `${docName} ${rawDocDetails} ${hints?.docTitle || ''}`;
  if (!docName && rawDocDetails) {
    const knownDocMatch = rawDocDetails.match(/\b(PAN\s*Card|Aadhaar\s*Card|Voter\s*ID|Driving\s*Licen[cs]e|Passport|Mark\s*sheet|Degree\s*Certificate|Share\s*Certificate|Sale\s*Deed|Registration\s*Certificate|RC\s*Book)\b/i);
    if (knownDocMatch) {
      docName = polishUserSubmittedProse(knownDocMatch[1]);
    }
  }
  if (!docNumber && /\bpan\b/i.test(combinedHintText)) {
    docNumber =
      findEntryVal(safeEntries, [/\bpan\s*(?:card\s*)?(?:number|no\.?)\b/i, /^pan$/i, /^pannumber$/i]) ||
      String(hints?.pan || '').trim();
  }
  if (!docNumber && /\b(?:aadhaar|aadhar)\b/i.test(combinedHintText)) {
    docNumber =
      findEntryVal(safeEntries, [/\b(?:aadhaar|aadhar)\s*(?:card\s*)?(?:number|no\.?)\b/i, /^aadhaar$/i, /^aadhaarnumber$/i]) ||
      String(hints?.aadhaar || '').trim();
  }
  if (!docNumber && rawDocDetails) {
    const codeMatch = rawDocDetails.match(/\b([A-Z]{5}\d{4}[A-Z]|[A-Z]{2,5}[0-9A-Z/-]{4,})\b/);
    if (codeMatch) docNumber = codeMatch[1];
  }

  // Strip redundant leading "my" / "original" so callers can format "my original PAN Card" cleanly
  docName = docName.replace(/^(?:my|the|said)\s+/i, '').replace(/^original\s+/i, '').trim();

  return {
    docName,
    docNumber,
    docDetails: rawDocDetails
  };
}

const VAGUE_ORIGINAL_DOC_RE = /\b(?:my|the\s+(?:said|aforesaid|above\s*mentioned)|a\s+certain|the|said)\s+(?:original|lost|misplaced|missing)\s+(?:official\s+)?document(?!\s+(?:affidavit|form|application|complaint|report|number|details|notice|declaration))\b|\bthe\s+(?:said|aforesaid)\s+document(?!\s+(?:affidavit|form|application|complaint|report|number|details|notice|declaration))\b|\boriginal\s+official\s+document\b/gi;

/**
 * Replaces any vague generic "my original document" / "the original document" wording in clauses
 * with the exact submitted document name & number (e.g., "my original PAN Card (bearing No. BIFY8AFJN8)").
 */
export function refineClausesWithDocumentSpecifics(
  clauses: CleanClause[],
  entries: ViewQaEntry[],
  hints?: { docTitle?: string; pan?: string; aadhaar?: string }
): CleanClause[] {
  if (!Array.isArray(clauses) || clauses.length === 0) return [];
  const { docName, docNumber } = extractSubmittedDocumentSubject(entries, hints);
  if (!docName && !docNumber) return clauses;

  const docNameNorm = normStr(docName);
  const docNumNorm = normStr(docNumber);
  let introducedFirst = clauses.some((c) => {
    const n = normStr(`${c.title} ${c.body}`);
    return (!docNameNorm || n.includes(docNameNorm)) && (!docNumNorm || n.includes(docNumNorm));
  });

  const buildReplacement = (matchedPhrase: string, clauseAlreadyHasNum: boolean): string => {
    const lower = matchedPhrase.toLowerCase();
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
    const clauseNorm = normStr(body);
    const hasName = Boolean(docNameNorm && clauseNorm.includes(docNameNorm));
    const hasNum = Boolean(docNumNorm && clauseNorm.includes(docNumNorm));

    if ((hasName && (hasNum || !docNumber)) || !VAGUE_ORIGINAL_DOC_RE.test(body)) {
      VAGUE_ORIGINAL_DOC_RE.lastIndex = 0;
      return c;
    }
    VAGUE_ORIGINAL_DOC_RE.lastIndex = 0;

    let updatedBody = body.replace(VAGUE_ORIGINAL_DOC_RE, (match) =>
      buildReplacement(match, hasNum)
    );
    // Avoid duplicate adjacent number if the sentence already appended "bearing Document/Reference No. XYZ"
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

/**
 * Generates specific, natural, fact-woven legal clauses directly from View Page 1..N entries
 * when AI has not formatted yet (or when incoming clauses contain stale generic boilerplate).
 */
export function buildRichCategoryFallbackClauses(ctx: FallbackClauseContext): CleanClause[] {
  const built: Array<{ id: string; title: string; body: string }> = [];
  const baseEntries = ctx.viewQaEntries || [];
  const extraPartEntries: ViewQaEntry[] = (ctx.particularsRows || []).map((r) => ({
    kind: 'field' as const,
    pageTitle: 'Particulars',
    key: r.label,
    question: r.label,
    answer: r.value
  }));
  const seenMerged = new Set<string>(baseEntries.map((e) => `${normStr(e.key || e.question)}::${normStr(e.answer)}`));
  const entries: ViewQaEntry[] = [...baseEntries];
  for (const pe of extraPartEntries) {
    const sig = `${normStr(pe.key || pe.question)}::${normStr(pe.answer)}`;
    if (!seenMerged.has(sig)) {
      seenMerged.add(sig);
      entries.push(pe);
    }
  }
  const assembledAddrs = assembleSplitAddresses(entries);
  const effectiveParty1Addr = mergeAddressSegments([ctx.party1Address, assembledAddrs.party1FullAddress], assembledAddrs.party1Pincode);
  const effectivePropAddr = mergeAddressSegments([ctx.propAddress, assembledAddrs.premisesFullAddress]);

  const isAff = ctx.docCategory === 'affidavit';
  const isNoc = ctx.docCategory === 'noc';
  const isDecl = ctx.docCategory === 'declaration';

  if (isAff) {
    built.push({
      id: 'aff-identity',
      title: 'Identity & Competency',
      body: `That I am a citizen of India${effectiveParty1Addr ? `, residing at ${effectiveParty1Addr}` : ''}, and am legally competent to solemnly affirm and execute this Affidavit on oath.`
    });

    const subject = extractSubmittedDocumentSubject(entries, { docTitle: ctx.docTitle });
    const lostDocName = subject.docName;
    const lostDocNo = subject.docNumber;
    const lostDocDetails = subject.docDetails;
    const rawDateOfLoss = findEntryVal(entries, [/dateofloss/i, /date\s*of\s*loss/i, /lost\s*date/i]);
    const dateOfLoss = formatDateDDMMYYYY(rawDateOfLoss) || polishUserSubmittedProse(rawDateOfLoss);
    const lostPlace = formatPlaceOrEntityName(findEntryVal(entries, [/lostplace/i, /lost\s*document\s*place/i, /place\s*of\s*loss/i]));
    const howLost = polishUserSubmittedProse(findEntryVal(entries, [/howlost/i, /how\s*(?:the\s*)?document\s*was\s*lost/i, /circumstances?\s*of\s*loss/i, /how\s*lost/i]));
    const policeStatus = polishUserSubmittedProse(findEntryVal(entries, [/searchandpolicestatus/i, /search\s*(?:&|and)?\s*police/i, /police\s*(?:report|complaint)\s*status/i]));
    const policeRef = findEntryVal(entries, [/policereportreference/i, /police\s*report\s*ref/i, /\bfir\b|\bncr\b/i]);
    const searchNote = polishUserSubmittedProse(findEntryVal(entries, [/searchreasonornote/i, /search\s*reason/i]));
    const purposes = polishUserSubmittedProse(findEntryVal(entries, [/^purposes?$/i, /purpose\s*of\s*affidavit/i, /affidavit\s*purpose/i]));
    const officeDept = formatPlaceOrEntityName(findEntryVal(entries, [/officebankschooldeptname/i, /office.*school.*dept/i, /office.*bank.*school/i, /submitting\s*authority/i]));
    const exactPurpose = polishUserSubmittedProse(findEntryVal(entries, [/exactpurposetext/i, /^exact\s*purpose/i, /specific\s*purpose/i]));

    const isLossAff = Boolean(lostDocName || lostDocNo || /loss\s*of\s*document|lost\s*document/i.test(ctx.docTitle));
    if (isLossAff && (lostDocName || lostDocNo || howLost)) {
      const docLabel = lostDocName || 'Document';
      const noPart = lostDocNo ? ` (Document/Reference No. ${lostDocNo})` : '';
      const detailPart = lostDocDetails && normStr(lostDocDetails) !== normStr(lostDocName) ? ` — ${lostDocDetails}` : '';
      built.push({
        id: 'loss-particulars',
        title: `Particulars of the Lost ${docLabel}`,
        body: `That I was the lawful holder and owner of my original ${docLabel}${noPart}${detailPart}, duly issued in my name.`
      });

      const whenPart = dateOfLoss ? `on ${dateOfLoss}` : '';
      const wherePart = lostPlace ? `at ${lostPlace}` : '';
      const whenWhere = [whenPart, wherePart].filter(Boolean).join(' ');
      const howPart = howLost ? `, under the circumstances that ${lowerFirst(howLost)}` : '';
      built.push({
        id: 'loss-circumstances',
        title: 'Date, Place & Circumstances of Loss',
        body: `That ${whenWhere ? `${whenWhere}, ` : ''}my said original ${docLabel}${noPart} was genuinely lost beyond retrieval${howPart}.`
      });

      if (policeStatus || policeRef || searchNote) {
        const refPart = policeRef ? ` (Police/NCR Reference: ${policeRef})` : '';
        const notePart = searchNote ? ` Additional search particulars: ${searchNote}.` : '';
        const cleanedPolice = policeStatus
          ? policeStatus.replace(/^conducted\s+a\s+thorough\s+search,\s*(?:though|but)\s+/i, '').trim()
          : 'however, it remains untraceable';
        const policePhrase = /^(?:no|neither|not|never)\b/i.test(cleanedPolice)
          ? `however, it remains untraceable, and ${lowerFirst(cleanedPolice)}`
          : lowerFirst(cleanedPolice);
        built.push({
          id: 'loss-search-police',
          title: 'Search Efforts & Police Report Status',
          body: `That I made diligent and thorough efforts to locate the said original ${docLabel}${noPart}; ${policePhrase}${refPart}.${notePart}`
        });
      }

      if (purposes || officeDept || exactPurpose) {
        const formatPurpose = (p: string) => {
          const lp = lowerFirst(p);
          return /^to\s+/i.test(lp) ? `in order ${lp}` : `for the purpose of ${lp}`;
        };
        const formatOffice = (o: string) =>
          /school\s+scholarship\s+documentation/i.test(o) ? `for ${lowerFirst(o)}` : `for submission before ${o}`;
        const pParts = [
          purposes ? formatPurpose(purposes) : '',
          officeDept ? formatOffice(officeDept) : '',
          exactPurpose ? `specifically in connection with ${lowerFirst(exactPurpose)}` : ''
        ].filter(Boolean);
        built.push({
          id: 'loss-purpose',
          title: 'Purpose & Submitting Authority',
          body: `That this Affidavit is executed genuinely ${pParts.join(', ')}.`
        });
      }
    } else if (ctx.affidavit?.oldName || ctx.affidavit?.newName) {
      built.push({
        id: 'aff-name-change',
        title: 'Particulars of Name Change',
        body: `That my former name recorded in earlier documents is "${ctx.affidavit.oldName || 'Previous Name'}" and I have adopted and shall henceforth be known by the name "${ctx.affidavit.newName || ctx.party1Name}" for all official and personal purposes.`
      });
    } else {
      const wrongDoc = polishUserSubmittedProse(findEntryVal(entries, [/wrongdocname/i, /id\s*or\s*document\s*name/i]));
      const wrongDocNo = findEntryVal(entries, [/wrongdocnumber/i, /id\s*or\s*document\s*number/i]);
      const rawWrongDob = findEntryVal(entries, [/wrongdob/i, /wrong\s*date\s*of\s*birth/i]);
      const rawCorrectDob = findEntryVal(entries, [/correctdob/i, /correct\s*date\s*of\s*birth/i]);
      const wrongDob = formatDateDDMMYYYY(rawWrongDob) || polishUserSubmittedProse(rawWrongDob);
      const correctDob = formatDateDDMMYYYY(rawCorrectDob) || polishUserSubmittedProse(rawCorrectDob);
      if (wrongDob || correctDob) {
        built.push({
          id: 'aff-dob-correction',
          title: 'Date of Birth Discrepancy & Correction',
          body: `That in my ${wrongDoc || 'official record'}${wrongDocNo ? ` (No. ${wrongDocNo})` : ''}, my Date of Birth was inadvertently recorded as ${wrongDob || 'the erroneous date'}, whereas my true and correct Date of Birth is ${correctDob || 'as verified in birth/school records'}.`
        });
      }
      if (ctx.affidavit?.reasonForAffidavit) {
        built.push({
          id: 'aff-purpose',
          title: 'Purpose & Material Facts',
          body: `That this Affidavit is executed specifically for ${polishUserSubmittedProse(ctx.affidavit.reasonForAffidavit)}, and all facts stated herein are true to my personal knowledge.`
        });
      }
    }

    if (ctx.affidavit?.declarationStatements?.length) {
      ctx.affidavit.declarationStatements.forEach((st, idx) => {
        const cleanSt = polishUserSubmittedProse(st);
        if (cleanSt) {
          built.push({
            id: `aff-stmt-${idx}`,
            title: deriveClauseTopicTitle(cleanSt, ctx.docCategory),
            body: /^(that|i)\b/i.test(cleanSt) ? cleanSt : `That ${lowerFirst(cleanSt)}`
          });
        }
      });
    }
  } else if (isNoc) {
    built.push({
      id: 'noc-grant',
      title: 'Grant of No Objection',
      body: `That I, ${ctx.party1Name}, being the lawful owner / authorized person of the scheduled premises${effectivePropAddr ? ` situated at ${effectivePropAddr}` : ''}, hereby grant my unequivocal No Objection to ${ctx.nocRecipientName || 'the Applicant'} for using the said premises for ${polishUserSubmittedProse(ctx.purpose || '') || 'lawful commercial / GST / business registration purposes'}.`
    });
    built.push({
      id: 'noc-compliance',
      title: 'Statutory & Municipal Compliance',
      body: `That the Applicant shall carry out operations strictly in accordance with applicable municipal, GST, taxation, and local statutory laws without creating any nuisance or unauthorized structural alteration.`
    });
  } else {
    const isGadgetSaleDoc =
      /\b(?:used|old)\s*(?:phone|mobile|laptop|electronics?|gadget|gajist)|(?:phone|mobile).*laptop.*(?:gadget|gajist|electronic|sales)/i.test(ctx.docTitle) ||
      Boolean(findEntryVal(entries, [/^devicetype$/i, /^devicebrand$/i, /^devicemodel$/i, /^imei(?:number|no)?$/i, /^serialnumber$/i]));

    const isRentLeaseDoc =
      !isDecl &&
      /\b(?:rent|lease|leave\s*(?:and|&)\s*licen[cs]e|tenancy)\b/i.test(ctx.docTitle);

    if (isRentLeaseDoc) {
      const roles = getPartyRoleLabels(ctx.docCategory, ctx.docTitle);
      const isLeaveLic = /\bleave\s*(?:and|&)\s*licen[cs]e\b/i.test(ctx.docTitle);
      const p1Role = isLeaveLic ? 'Licensor' : 'Landlord / Lessor';
      const p2Role = isLeaveLic ? 'Licensee' : 'Tenant / Lessee';
      const startDt = formatDateDDMMYYYY(findEntryVal(entries, [/\b(?:commence|start)\s*date\b/i, /^leasecommencementdate$/i, /^startdate$/i])) || '';
      const endDt = formatDateDDMMYYYY(findEntryVal(entries, [/\b(?:end|expiry|termination)\s*date\b/i, /^leaseenddate$/i, /^enddate$/i])) || '';
      const tenureVal = polishUserSubmittedProse(findEntryVal(entries, [/\b(?:lease\s*)?(?:tenure|duration|term|period)\b/i, /^leasetenure$/i, /^agreementdurationmonths$/i]));
      const rentVal = findEntryVal(entries, [/\bmonthly\s*rent\b/i, /^monthlyrent$/i, /\brent\s*amount\b/i, /\blicen[cs]e\s*fee\b/i]);
      const depVal = findEntryVal(entries, [/\bsecurity\s*deposit\b/i, /^securitydeposit$/i, /\badvance\s*deposit\b/i]);
      const maintVal = findEntryVal(entries, [/\bmaintenance\s*(?:charge|amount|fee)?\b/i, /^maintenancecharges$/i]);
      const dueDay = findEntryVal(entries, [/\brent\s*(?:due|payment)\s*(?:date|day)\b/i, /\bdue\s*date\b/i]);
      const lateFeeVal = polishUserSubmittedProse(findEntryVal(entries, [/\blate\s*(?:payment\s*)?fee\b/i, /\bpenalty\b/i]));
      const noticeVal = polishUserSubmittedProse(findEntryVal(entries, [/\bnotice\s*period\b/i, /^noticeperiod$/i]));
      const lockInVal = polishUserSubmittedProse(findEntryVal(entries, [/\block[\s-]*in\s*(?:period)?\b/i, /^lockinperiod$/i]));
      const purposeVal = polishUserSubmittedProse(ctx.purpose || findEntryVal(entries, [/purpose\s*of\s*tenancy/i, /^tenancypurpose$/i, /^purpose$/i]));
      const escVal = polishUserSubmittedProse(findEntryVal(entries, [/\b(?:rent\s*)?(?:escalation|increase|hike|renewal)\b/i]));
      const elecVal = polishUserSubmittedProse(findEntryVal(entries, [/\belectricity\b/i]));
      const waterVal = polishUserSubmittedProse(findEntryVal(entries, [/\bwater\s*(?:charge|bill|supply)?\b/i]));
      const visitVal = polishUserSubmittedProse(findEntryVal(entries, [/\b(?:visit(?:e|ing|or)?\s*rull|visitor|guest\s*(?:policy|rule)|relative\s*visit)\b/i]));

      built.push({
        id: 'rent-premises-use',
        title: 'Premises & Permitted Use',
        body: `The ${p1Role} hereby lets out and grants peaceful possession of the scheduled premises${effectivePropAddr ? ` situated at ${effectivePropAddr}` : ''} to the ${p2Role}${purposeVal ? `, to be used strictly for ${lowerFirst(purposeVal)} purposes` : ''}, and not for any unlawful, hazardous, or unauthorized commercial activity.`
      });
      if (startDt || endDt || tenureVal) {
        built.push({
          id: 'rent-term-tenure',
          title: 'Term & Effective Dates',
          body: `The ${isLeaveLic ? 'license' : 'tenancy'} shall remain in force${tenureVal ? ` for a period of ${tenureVal}` : ''}${startDt ? `, effective from ${startDt}` : ''}${endDt ? ` and expiring on ${endDt}` : ''}, unless renewed by mutual written consent or terminated earlier in accordance with this Agreement.`
        });
      }
      if (rentVal || dueDay || lateFeeVal) {
        const fmtRent = rentVal ? (/₹|rs/i.test(rentVal) ? rentVal : `₹${rentVal}/-`) : 'the mutually agreed monthly rent';
        built.push({
          id: 'rent-payment',
          title: `${isLeaveLic ? 'Monthly License Fee' : 'Monthly Rent'} & Payment Schedule`,
          body: `The ${p2Role} shall pay a monthly rent of ${fmtRent}${dueDay ? `, payable in advance on or before the ${dueDay} of each calendar month` : ''}.${lateFeeVal ? ` In the event of delayed payment, late payment fees apply as agreed: ${lowerFirst(lateFeeVal)}.` : ''}`
        });
      }
      if (depVal) {
        const fmtDep = /₹|rs/i.test(depVal) ? depVal : `₹${depVal}/-`;
        built.push({
          id: 'rent-deposit',
          title: 'Security Deposit',
          body: `The ${p2Role} has deposited an interest-free refundable security deposit of ${fmtDep} with the ${p1Role}, which shall be refunded at the time of handing over vacant, peaceful possession of the premises after deducting any unpaid rent, utility arrears, or actual repair costs beyond normal wear and tear.`
        });
      }
      if (elecVal || waterVal || maintVal) {
        const parts: string[] = [];
        if (elecVal) parts.push(`electricity charges (${elecVal})`);
        if (waterVal) parts.push(`water charges (${waterVal})`);
        if (maintVal) parts.push(`monthly maintenance charges (${/₹|rs/i.test(maintVal) ? maintVal : `₹${maintVal}/-`})`);
        built.push({
          id: 'rent-utilities',
          title: 'Utilities & Maintenance Charges',
          body: `During the continuance of this Agreement, responsibility for regular outgoings shall be as follows: ${parts.join('; ')}.`
        });
      }
      built.push({
        id: 'rent-repairs',
        title: 'Maintenance, Alterations & Sub-letting',
        body: `The ${p2Role} shall keep the premises and fixtures listed in the Schedule in good, tenantable condition, shall not make any permanent structural alterations without the prior written consent of the ${p1Role}, and shall not sub-let, assign, or part with possession of the premises to any third party.`
      });
      if (visitVal) {
        built.push({
          id: 'rent-visitor-policy',
          title: 'Visitor Policy & House Rules',
          body: `The ${p2Role} agrees to maintain peaceful enjoyment of the premises and comply with the agreed visitor policy: ${lowerFirst(visitVal).replace(/\.+$/, '')}.`
        });
      }
      if (noticeVal || lockInVal || escVal) {
        const pieces: string[] = [];
        if (lockInVal) pieces.push(`a lock-in period of ${lockInVal} shall apply`);
        if (noticeVal) pieces.push(`either Party may terminate this Agreement by giving ${noticeVal} prior written notice`);
        if (escVal) pieces.push(`upon renewal, escalation shall be ${lowerFirst(escVal)}`);
        built.push({
          id: 'rent-termination',
          title: 'Lock-in Period, Notice & Termination',
          body: `${pieces.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('. ')}. Upon termination or expiry, the ${p2Role} shall deliver vacant and peaceful possession of the premises and all scheduled fixtures to the ${p1Role}.`
        });
      }
      void roles;
    } else if (isGadgetSaleDoc && !isDecl) {
      const NON_DEVICE_TYPE_RE = /^(?:legal\s*document|legal|agreement|affidavit|declaration|noc|custom_document|form|sales\s*agreement)$/i;
      const rawDeviceCategory = findEntryVal(
        entries,
        [/^(?:device|gadget|electronics?|product|item)[_\s-]*(?:type|category|kind)$/i, /\b(?:device|gadget|product|item)\s+(?:type|category)\b/i],
        NON_DEVICE_TYPE_RE
      );
      const rawBrand = findEntryVal(entries, [/^(?:device)?brand(?:name)?$/i, /\b(?:device|gadget)\s*brand\b/i, /^manufacturer$/i, /^make$/i]);
      const rawModel = findEntryVal(entries, [/^(?:device)?model(?:name|number)?$/i, /\b(?:device|gadget)\s*model\b/i, /^variant$/i]);
      const brandModelRaw = [rawBrand, rawModel].filter(Boolean).join(' ') || findEntryVal(entries, [/^(?:device|productname|itemname)$/i]);
      const brandModel = formatPlaceOrEntityName(brandModelRaw);
      const imeiSerial = findEntryVal(entries, [/\b(?:imei|serial\s*(?:no\.?|number)|device\s*id)\b/i]);

      const inferredDeviceCategory = (() => {
        if (rawDeviceCategory) return formatPlaceOrEntityName(rawDeviceCategory);
        const deviceHint = `${brandModel} ${rawBrand} ${rawModel}`.toLowerCase();
        if (/\b(?:laptop|macbook|notebook|chromebook|thinkpad|ideapad|pavilion|inspiron|vivobook|zenbook|legion|rog|victus)\b/i.test(deviceHint)) {
          return 'Laptop';
        }
        if (/\b(?:tablet|ipad|tab)\b/i.test(deviceHint)) {
          return 'Tablet';
        }
        if (
          /\b(?:phone|mobile|smartphone|iphone|samsung|redmi|oneplus|vivo|oppo|realme|pixel|poco|galaxy|motorola|moto|nokia|xiaomi|iqoo|nothing|a0\d|m\d{2}|s2\d)\b/i.test(deviceHint) ||
          /\bimei\b/i.test(entries.map((e) => `${e.key} ${e.question}`).join(' '))
        ) {
          return 'Mobile Phone / Gadget';
        }
        return 'Electronic Gadget';
      })();

      const deviceLabelWithModel = brandModel ? `${inferredDeviceCategory} — ${brandModel}` : inferredDeviceCategory;
      const shortAssetRef = brandModel || inferredDeviceCategory;
      const rawPrice = findEntryVal(entries, [/\b(?:sale|selling|purchase)\s*price\b/i, /\bconsideration(?:\s*amount)?\b/i, /^(?:saleprice|sellingprice|purchaseprice|price|amount)$/i]);
      const formattedPrice = rawPrice ? (/₹|rs/i.test(rawPrice) ? polishUserSubmittedProse(rawPrice) : `₹${rawPrice}/-`) : 'the mutually agreed consideration';
      const rawPaymentMode = findEntryVal(
        entries,
        [/^(?:paymentmode|paymentmethod|modeofpayment|paymenttype|paidvia|transactionmode)$/i, /\b(?:payment\s*(?:mode|method|type)|mode\s*of\s*payment|paid\s*via|transaction\s*(?:mode|method|ref|id)|utr\s*(?:no|number|ref)?)\b/i],
        /platform\s*neutrality|agreed\s*(?:&|and)\s*confirmed/i
      );
      const paymentMode = rawPaymentMode && !isPlatformIndemnityText(rawPaymentMode) ? polishUserSubmittedProse(rawPaymentMode) : '';
      const condition = polishUserSubmittedProse(findEntryVal(entries, [/^(?:condition|physicalcondition|workingstatus|defect)$/i, /\b(?:device|physical|working)\s*(?:condition|status)\b/i]));
      const accessories = polishUserSubmittedProse(findEntryVal(entries, [/^(?:accessories|includeditems|originalbill|invoice)$/i, /\b(?:included\s*accessories|box|charger|original\s*bill)\b/i]));
      const rawHandoverDate = findEntryVal(entries, [/\b(?:handover|delivery|sale)\s*date\b/i, /^dateofsale$/i]);
      const handoverDate = formatDateDDMMYYYY(rawHandoverDate) || polishUserSubmittedProse(rawHandoverDate);

      const idPart = imeiSerial ? ` (IMEI / Serial No.: ${imeiSerial})` : '';
      built.push({
        id: 'gadget-sale-transfer',
        title: 'Sale, Delivery & Transfer of Ownership',
        body: `The Seller (First Party) hereby agrees to sell, transfer, and deliver full ownership, title, and peaceful physical possession of the used ${deviceLabelWithModel}${idPart} to the Buyer (Second Party)${handoverDate ? ` on ${handoverDate}` : ''}, and the Buyer agrees to purchase and accept the same free from all prior liens, hypothecations, or third-party claims.`
      });
      built.push({
        id: 'gadget-consideration',
        title: 'Sale Consideration & Payment Receipt',
        body: `The total mutually agreed sale consideration for the said device is ${formattedPrice}${paymentMode ? `, payable / received via ${paymentMode}` : ''}. Upon realization of the full consideration amount, the Seller acknowledges receipt thereof in full and final settlement.`
      });
      built.push({
        id: 'gadget-title-warranty',
        title: 'Lawful Ownership & Non-Stolen Undertaking',
        body: `The Seller unequivocally represents and warrants that the said ${shortAssetRef}${idPart} is their bona fide, lawfully acquired personal property, is not stolen, lost, financed under any active EMI lock, blacklisted, or involved in any police/cyber complaint or legal dispute, and undertakes to fully indemnify the Buyer against any defect in title arising prior to handover.`
      });
      built.push({
        id: 'gadget-condition-inspection',
        title: 'Inspection, Working Condition & Accessories',
        body: `The Buyer confirms having thoroughly inspected and tested the hardware, display, battery, ports, and functionality of the said ${shortAssetRef}${condition ? ` (recorded condition: ${lowerFirst(condition)})` : ''} and accepts delivery on an "As-Is-Where-Is" basis${accessories ? `, together with included accessories/records: ${accessories}` : ''}. Post-delivery operational risk and responsibility shall rest solely with the Buyer.`
      });
      built.push({
        id: 'gadget-data-reset',
        title: 'Personal Data Erasure & Account Unlinking',
        body: `Prior to physical handover, the Seller has performed a complete factory data reset and permanently unlinked all personal Apple ID / iCloud / Google accounts, SIM cards, and Find-My-Device locks. The Buyer assumes sole responsibility for lawful SIM usage, device security, and regulatory compliance from the date and time of delivery onward.`
      });
    } else if (ctx.particularsRows.length > 0) {
      const inlineSummary = ctx.particularsRows
        .map((r) => `${r.label}: ${r.value}`)
        .join('; ');
      built.push({
        id: 'subject-particulars',
        title: 'Subject Matter & Material Particulars',
        body: `${isDecl ? 'The Declarant hereby records and confirms the material particulars of this declaration: ' : 'The Parties agree that the subject matter and material particulars governing this Agreement are: '}${inlineSummary}.`
      });
    }
  }

  // Synthesize natural, non-robotic prose for ANY remaining uncovered Q&A fields across all 28-30 form types
  let soFarText = [
    ctx.party1Name,
    effectiveParty1Addr || '',
    ctx.execPlace,
    effectivePropAddr || '',
    ...assembledAddrs.assembledList.map((a) => a.fullAddress),
    ...built.map((c) => `${c.title} ${c.body}`),
    ...ctx.particularsRows.map((r) => `${r.label} ${r.value}`)
  ].filter(Boolean).join(' ');
  let soFarNorm = normStr(soFarText);

  for (const entry of entries) {
    if (entry.kind !== 'field') continue;
    if (assembledAddrs.consumedEntrySignatures.has(entrySignature(entry))) continue;
    if (VIEW_CORE_PERSON_PROP_NORMS.has(normStr(entry.key)) || VIEW_CORE_PERSON_PROP_NORMS.has(normStr(entry.question))) {
      continue;
    }
    if (isViewEntryCoveredInText(entry, soFarText, soFarNorm)) continue;

    const synthesized = synthesizeNaturalClauseFromEntry(entry, ctx.docCategory);
    if (!synthesized) continue;
    built.push({
      id: `dyn-clause-${built.length + 1}`,
      title: synthesized.title,
      body: synthesized.body
    });
    soFarText += ` ${synthesized.title} ${synthesized.body} ${entry.answer}`;
    soFarNorm = normStr(soFarText);
  }

  ctx.confirmedDeclarationTexts.forEach((declText, idx) => {
    const cleanDecl = polishUserSubmittedProse(declText);
    if (!cleanDecl) return;
    const formattedBody = isAff && !/^(that|i)\b/i.test(cleanDecl)
      ? `That ${lowerFirst(cleanDecl)}`
      : cleanDecl;
    built.push({
      id: `accepted-${idx}`,
      title: deriveClauseTopicTitle(cleanDecl, ctx.docCategory),
      body: formattedBody
    });
  });

  if (built.length < 2 && ctx.mandatoryClauses?.length) {
    ctx.mandatoryClauses.forEach((c, idx) => {
      built.push({
        id: `tpl-${idx}`,
        title: c,
        body: `All covenants, statements, and obligations relating to ${c.toLowerCase()} shall be honored in accordance with ${ctx.actReference || 'applicable Indian law'}.`
      });
    });
  }

  if (isAff) {
    built.push({
      id: 'aff-truth',
      title: 'Truth & Non-Concealment',
      body: `That the statements made hereinabove are true and correct to the best of my personal knowledge and belief, nothing material has been concealed therefrom, and this Affidavit is executed voluntarily without coercion or undue influence.`
    });
  } else if (ctx.docCategory === 'agreement') {
    built.push({
      id: 'gov-law',
      title: 'Governing Law & Jurisdiction',
      body: `This Agreement shall be governed by and construed in accordance with the laws of India, and any dispute arising hereunder shall be subject to the exclusive jurisdiction of competent civil courts at ${ctx.execPlace}.`
    });
  }

  return refineClausesWithDocumentSpecifics(
    deduplicateAndCleanClauses(built),
    entries,
    { docTitle: ctx.docTitle }
  );
}

/**
 * Formats an age number or calendar Date of Birth string idiomatically in DD/MM/YYYY format
 * (e.g. "2009-10-14" or "14/10/2009" -> "Date of Birth: 14/10/2009", "28" -> "aged 28").
 */
export function formatAgeOrDobSegment(ageOrDobVal: string): string {
  const raw = String(ageOrDobVal || '').trim();
  if (!raw) return '';
  const dmy = formatDateDDMMYYYY(raw);
  if (dmy) {
    return `Date of Birth: ${dmy}`;
  }
  if (
    /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(raw) ||
    /\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(raw) ||
    /\d{1,2}\s+[A-Za-z\u0900-\u097F]{3,}\s+\d{4}/.test(raw)
  ) {
    return `Date of Birth: ${normalizeDatesInProse(raw)}`;
  }
  return `aged ${raw}`;
}

/**
 * Extracts an authoritative field value from View Q&A entries matching any key/question regex.
 */
export function findAuthoritativeViewField(entries: ViewQaEntry[], keyPatterns: RegExp[]): string {
  return findEntryVal(entries, keyPatterns);
}

/**
 * Detects stale/contradictory pre-existing preambles (e.g., "aged 14/10/2008" or outdated year
 * conflicting with authoritative View DOB, or generic boilerplate preambles).
 */
export function shouldDiscardPrebuiltPreamble(
  preambleText: string,
  authoritativeDob: string,
  boilerplateClausesDetected: boolean,
  expectedHints?: {
    relativeName?: string | null;
    address?: string | null;
    fullName?: string | null;
  }
): boolean {
  const text = normalizeDatesInProse(String(preambleText || '').trim());
  if (!text) return false;
  if (/\ba\s+certain\s+original\s+document\b/i.test(text)) return true;
  if (boilerplateClausesDetected) return true;
  if (/\baged\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/i.test(text)) return true;

  const textNorm = normStr(text);

  // Reject vague/incomplete preambles that omitted Father/Husband Name when present in View/order data
  const relClean = cleanLegalProseText(String(expectedHints?.relativeName || ''));
  if (relClean && relClean.length >= 3) {
    const relNorm = normStr(relClean);
    if (relNorm && !textNorm.includes(relNorm)) {
      return true;
    }
  }

  // Reject vague/collapsed preambles that say only "residing at Uttar Pradesh" when detailed street/city/PIN exists
  const addrClean = cleanLegalProseText(String(expectedHints?.address || ''));
  if (addrClean && (/[0-9,]/.test(addrClean) || addrClean.length > 22)) {
    const addrTokens = addrClean
      .split(/[\s,.\-]+/)
      .map((t) => normStr(t))
      .filter((t) => t.length >= 4);
    const hasDetailedPin = addrClean.match(/\b\d{6}\b/)?.[0];
    if (hasDetailedPin && !text.includes(hasDetailedPin)) {
      return true;
    }
    const localTokens = addrTokens.slice(0, Math.max(1, addrTokens.length - 2));
    if (localTokens.length > 0 && !localTokens.some((tok) => textNorm.includes(tok))) {
      return true;
    }
  }

  const rawDob = String(authoritativeDob || '').trim();
  const expectedDob = formatDateDDMMYYYY(rawDob) || rawDob;
  if (expectedDob) {
    const dobYearMatch = expectedDob.match(/\b(19\d{2}|20\d{2})\b/);
    if (dobYearMatch) {
      const expectedYear = dobYearMatch[1];
      if (!text.includes(expectedDob) && !text.includes(expectedYear)) {
        return true;
      }
    } else if (/^\d{1,3}$/.test(expectedDob)) {
      const hasDobContext = /\b(?:aged|dob|date\s*of\s*birth|birth|जन्म)\b/i.test(text);
      if (hasDobContext && !text.includes(expectedDob)) return true;
    }
  }
  return false;
}


