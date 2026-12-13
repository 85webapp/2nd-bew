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
    nk === 'proofsummary'
  ) {
    return true;
  }
  return /^covenant\d*$/i.test(nk) || /^checkbox\d+$/i.test(nk);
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

/**
 * Strips raw UI/form metadata artifacts while preserving clean legal prose.
 */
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

  s = s
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/([.,;])\s*\1+/g, '$1')
    .replace(/^[.,;:\s-]+/, '')
    .trim();

  if (!s || isBannedNoiseText(s)) return '';
  return s;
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
    /\b(declaration|consent\s*form|consent\s*agreement|video\s*release|audio\s*release|release\s*form|self[\s-]declaration|proprietorship\s*declaration)\b/i.test(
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

  if (/\b(rent|lease|leave\s*and\s*license|tenancy|landlord)\b/i.test(lower)) {
    return {
      party1Short: 'LANDLORD / LESSOR',
      party1Full: 'FIRST PARTY (LANDLORD / OWNER)',
      party2Short: 'TENANT / LESSEE',
      party2Full: 'SECOND PARTY (TENANT / LICENSEE)'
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

/**
 * Strips broken/metadata clauses, filters out platform indemnity disclaimers,
 * and deduplicates repeated covenants semantically.
 */
export function deduplicateAndCleanClauses(rawClauses: Array<{ id?: string; title?: string; body?: string }>): CleanClause[] {
  const cleanedList: CleanClause[] = [];
  const seenBuckets = new Set<string>();
  const seenNormalizedBodies: string[] = [];

  for (let i = 0; i < rawClauses.length; i++) {
    const c = rawClauses[i];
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
    const cleanVal = cleanLegalProseText(value);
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

const VIEW_CORE_PERSON_PROP_NORMS = new Set([
  'fullname', 'name', 'firstpartyname', 'party1name', 'landlordname', 'lessorname',
  'deponentname', 'ownername', 'sellername', 'clientname', 'disclosingpartyname',
  'secondpartyname', 'secondpartyfullname', 'party2name', 'tenantname', 'lesseename',
  'buyername', 'receivingpartyname', 'serviceprovidername', 'vendorname', 'applicantname',
  'fatherhusbandname', 'fathername', 'husbandname', 'relativename', 'relationshiptype',
  'age', 'dob', 'ageordob', 'pan', 'pannumber', 'aadhaar', 'aadhaarnumber', 'aadhaarlast4',
  'phone', 'mobile', 'mobilenumber', 'phonenumber', 'email', 'emailid', 'address',
  'fulladdress', 'residentialaddress', 'permanentaddress', 'pincode',
  'state', 'stateut', 'stampdutyvalue', 'stampdutyamount', 'stamppapervalue',
  'stampdutypaidby', 'stamppapermode', 'executiondate', 'executionplace',
  'monthlyrent', 'rentamount', 'monthlyrentorconsideration', 'securitydeposit',
  'depositamount', 'propertyaddress', 'scheduledpremises', 'premisesaddress',
  'lockinperiod', 'lockinperiodmonths', 'noticeperiod', 'noticeperioddays',
  'agreementdurationmonths', 'leasetenure', 'leaseduration', 'leasecommencementdate',
  'leaseenddate', 'maintenancecharges', 'utilitychargesborneby', 'witnesses',
  'witness1', 'witness2', 'witness1name', 'witness2name', 'witness1address', 'witness2address'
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

/**
 * Checks whether a View Q&A item is already meaningfully represented in the rendered/AI text,
 * preventing loss of any Page 1..N field while avoiding unnecessary duplication of core fields.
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
    return tokenJaccard(entry.question, searchableText) >= 0.45;
  }

  const aNorm = normStr(entry.answer);
  if (!aNorm) return true;

  // Meaningful keywords from the question (length >= 3)
  const qKeywords = entry.question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'from', 'that', 'this', 'enter', 'select', 'name', 'details', 'detail', 'date', 'type', 'any', 'are', 'you', 'your', 'has', 'have', 'does', 'will'].includes(w));

  const isCoreMappedKey = VIEW_CORE_PERSON_PROP_NORMS.has(kNorm) || VIEW_CORE_PERSON_PROP_NORMS.has(qNorm);

  if (aNorm.length >= 4) {
    const valPresent = searchableNorm.includes(aNorm);
    if (!valPresent) return false;
    if (aNorm.length >= 12 || isCoreMappedKey) return true;
    if (qKeywords.length === 0) return true;
    return qKeywords.some((kw) => searchableNorm.includes(kw));
  }

  // Short answers like "Yes", "No", "2", "6": only count as covered if BOTH the answer token and question topic appear
  if (!searchableNorm.includes(aNorm)) return false;
  if (isCoreMappedKey) return true;
  if (qKeywords.length >= 2) {
    const matched = qKeywords.filter((kw) => searchableNorm.includes(kw)).length;
    return matched >= Math.min(2, qKeywords.length);
  }
  return qKeywords.some((kw) => searchableNorm.includes(kw));
}

