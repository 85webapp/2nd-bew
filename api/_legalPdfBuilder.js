/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Complete Multi-Page A4 Legal PDF Builder (Shared by Vercel /api/esign and Express server).
 * Prefix `_` prevents Vercel from counting this helper toward the 12-function Hobby limit.
 *
 * Supports BOTH:
 *   1. AI-approved formattedDoc snapshots (source: 'groq' | 'gemini') matching Screen A4 1:1.
 *   2. Instant deterministic legal PDFs built from rawPayload / formData / Blocks / legalData
 *      across all 27+ document types (Affidavits, Agreements, NOCs, Sub-NOCs, Declarations).
 *
 * Guarantees:
 *   - Multi-page A4 pagination with continuation headers & Page X of Y footers on EVERY page.
 *   - Reads clause bodies from .body, .text, .content, or .description (never silently skips clauses).
 *   - Strips duplicate outer parentheses: ((THE DEPONENT / ...)) -> (THE DEPONENT / ...).
 *   - Strips internal UI / checkout / Selected Plan / 100% Online / Digital E-Sign leaks.
 */

import PDFDocument from 'pdfkit';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const STD_MARGIN_LEFT = 45;
const STD_MARGIN_RIGHT = 45;
const STD_MARGIN_TOP = 46;
const STD_MARGIN_BOTTOM = 54;
const STD_BOTTOM_LIMIT = A4_HEIGHT - STD_MARGIN_BOTTOM;

const BANNED_KEY_NORMS = new Set([
  'pagenumber', 'sectiontitle', 'totalamountpayablepostdelivery', 'totalamountpayablepostdeliveryinr',
  'totalamountpayable', 'totalpayableamount', 'totalpayablepostdelivery', 'totalpayablepostdeliveryinr',
  'totalprice', 'totalamount', 'payableamount', 'orderamount', 'platformfee', 'servicefee',
  'conveniencefee', 'totalpayable', 'amountpaid', 'paymentamount', 'paymentstatus', 'paymentid',
  'submitteddate', 'submittedtime', 'submittedtimestampiso', 'submittedtimestampist',
  'isabove18', 'above18', 'filled', 'confirmed', 'answer', 'ticked', 'checked', 'selected',
  'termsresponses', 'stepnumber', 'stepindex', 'blockindex', 'orderid', 'docketid', 'documentid',
  'draftreferenceid', 'formtype', 'documenttype', 'availableoptions', 'consentproof',
  'proofofdocument', 'proofsummary', 'showstatus', 'showstatusbox', 'submissionkind',
  'submissiontype', 'submissionmode', 'submissionoverview', 'recommendedminimumstampduty',
  'recommendedminimumstatestampduty', 'recommendedstampduty', 'minimumstampduty',
  'minimumstatestampduty', 'witnessaddon', 'witnessfee', 'witnessprice', 'witnesscharge',
  'withwitnesssign', 'withwitnesses', 'addon', 'addons', 'addonfee', 'addonprice',
  'optionaladdon', 'deliveryfee', 'deliverycharge', 'handlingfee', 'subtotal', 'grandtotal',
  'finalamount', 'discountamount', 'billingamount', 'invoicetotal', 'documentcategory',
  'documentcategoryselected', 'doccategory', 'stateunionterritory', 'stateunionterritoryselected',
  'stateandunionterritory', 'stateandunionterritoryselected', 'stateorut', 'stateorutselected',
  'typeofdocument', 'typeofdocumentselected', 'selectedstate', 'selectedstateut',
  'selectedplan', 'planselected', 'planname', 'plan', 'plantype', 'planoption', 'chosenplan',
  'pricingplan', 'checkoutplan', 'billingplan', 'orderplan', 'subscriptionplan', 'notaryplan',
  'deliveryplan', 'deliverymode', 'deliverytype', 'signingmode', 'servicemode', 'servicetype',
  'executionmode', 'processingmode', 'esignmode', 'esigntype', 'esignoption', 'digitalesign',
  'onlinewithdigitalesign', 'packagename', 'selectedpackage', 'checkouttotal', 'ordertotalpaid',
  'mandatory', 'optional', 'recordhash', 'hmac', 'useragent', 'ipaddress'
]);

const BANNED_TEXT_RE =
  /cotrix\s+tax\s*&?\s*compliance|important\s+legal\s+notice\s*&?\s*user\s+indemnity|platform\s+neutrality|clickwrap|intermediary\s*(?:safe\s+harbor|disclaimer|immunity)|total\s*(?:amount\s*)?payable\s*post[\s-]*delivery|with\s*witness\s*sign\s*\(\s*\+?\s*(?:₹|rs\.?|inr)?\s*\d+|recommended\s*minimum\s*(?:state\s*)?stamp\s*duty|\bmandatory\s+yes\s*49\b|\bselected\s*plan\b|\bplan\s+is\s+100\s*%\s*online\b|\b100\s*%\s*online\b|\bwith\s*digital\s*e-?sign\b|\bdigital\s*e-?sign\b|\b(?:physical|courier|express|doorstep)\s+delivery\s+plan\b|\bsubmission\s*(?:kind|type|mode)\s*:|\bshow\s*status(?:\s*box)?\s*:|admin\s*panel\s*legal\s*compliance|\bcot_har_[a-z0-9_-]+/i;

const MISSING_VAL_RE =
  /^(?:not\s*(?:provided|filled|available|mentioned|specified|applicable|entered|submitted|known|disclosed|given)|n\/?a|nil|none|null|undefined|tbd|to\s*be\s*(?:decided|filled|confirmed|provided)|unknown|empty|blank|-+|_+)$/i;

const CORE_SKIP_NORMS = new Set([
  'state', 'stateut', 'stateorut', 'jurisdictionstate', 'documentcategory',
  'stampdutypaidby', 'stamppaidby', 'dutypaidby', 'costpaidby', 'stamppapermode', 'stamppaperoverride',
  'stampdutyvalue', 'stampdutyamount', 'stamppapervalue', 'stampvalue', 'stampamount', 'stampduty',
  'executiondate', 'executionplace', 'executioncity', 'executionstate',
  'verificationdate', 'verificationplace', 'verificationcity', 'verificationstate',
  'fullname', 'name', 'entitytype', 'fatherhusbandname', 'fathername', 'husbandname',
  'fatherorhusbandname', 'relativename', 'relationshiptype', 'age', 'dob', 'dateofbirth',
  'birthdate', 'ageordob', 'agedob', 'deponentdob', 'pan', 'pannumber', 'pancard',
  'aadhaar', 'aadhaarnumber', 'aadhaarlast4', 'phone', 'mobile', 'mobilenumber', 'phonenumber',
  'email', 'emailid', 'emailaddress', 'address', 'fulladdress', 'residentialaddress',
  'permanentaddress', 'currentaddress', 'pincode', 'postalcode', 'zip', 'witnesses',
  'witness1', 'witness2', 'secondpartyname', 'secondpartyfullname', 'party2name',
  'firstpartyname', 'party1name', 'landlordname', 'tenantname', 'lessorname', 'lesseename',
  'deponentname', 'sellername', 'buyername', 'purchasername', 'title', 'formname',
  'documenttitle', 'servicename', 'doctitle', 'doctype', 'category', 'subcategory'
]);

const UPPER_ACRONYMS = new Set([
  'PAN', 'GST', 'GSTIN', 'IMEI', 'DOB', 'PIN', 'IFSC', 'UPI', 'UTR', 'RTO', 'RC',
  'NOC', 'NDA', 'ITR', 'FIR', 'NCR', 'LLP', 'OPC', 'MSME', 'FSSAI', 'KYC', 'OTP',
  'EMI', 'TAN', 'CIN', 'DIN', 'TV', 'AC', 'UIDAI', 'PVT', 'LTD', 'HUF', 'POA',
  'UT', 'NCT', 'ID', 'BNC', 'SBI', 'PNB', 'HDFC', 'ICICI', 'RBI', 'CBSE', 'ICSE',
  'IIT', 'IIM', 'NIT', 'SDM', 'DM', 'SHO', 'CBI', 'PWD', 'NHAI', 'MBA', 'BBA',
  'BCA', 'MCA', 'LLB', 'LLM', 'MBBS', 'BTECH', 'MTECH', 'BSC', 'MSC', 'BCOM', 'MCOM', 'PHD'
]);

function normKey(s) {
  return String(s ?? '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function isBannedKey(key) {
  const nk = normKey(key);
  if (!nk) return true;
  if (BANNED_KEY_NORMS.has(nk) || nk.startsWith('cothar')) return true;
  return /^covenant\d*$/i.test(nk) || /^checkbox\d+$/i.test(nk);
}

function isBannedText(text) {
  const s = String(text ?? '').trim();
  if (!s) return true;
  if (MISSING_VAL_RE.test(s)) return true;
  return BANNED_TEXT_RE.test(s);
}

function stripOuterParens(val) {
  let s = String(val ?? '').trim();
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
    if (!wrapsAll || depth !== 0) break;
    s = s.slice(1, -1).trim();
    guard += 1;
  }
  return s;
}

function collapseDuplicateParens(text) {
  let s = String(text ?? '');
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

function cleanPdfText(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  // Replace rupee symbol safely if standard Times-Roman font doesn't include U+20B9
  s = s
    .replace(/\(\s*(?:Mandatory|Optional)\s*\)/gi, '')
    .replace(/\b(?:Not\s*)?Ticked\s*\((?:Checked|Unchecked)\)/gi, '')
    .replace(/\(\s*\+\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:optional|extra|add[\s-]*on))?\s*\)/gi, '')
    .replace(/\bSelected\s*Plan\s*:\s*[^\n;•.]*/gi, '')
    .replace(/\b100\s*%\s*online\s*\(\s*with\s*digital\s*e-?sign\s*\)/gi, '')
    .replace(/\bcot_har_[a-zA-Z0-9_-]+/gi, '')
    .replace(/\b([A-Za-z][A-Za-z\s]{1,28}?)\s*,\s*\1\b/gi, '$1')
    .replace(/\b([A-Za-z][A-Za-z\s]{1,28}?)\s*\(\s*\1\s*\)/gi, '$1')
    .replace(/\s+\b(the|is|are|was|were|of|and|to|in|for|that|shall|will|by|with|on|at)\s+\1\b/gi, ' $1');

  s = collapseDuplicateParens(s);
  s = s
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[•·]/g, '|')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[\u00A0]/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A1-\u00FF]/g, '')
    .replace(/\(\s+/g, '(')
    .replace(/\s+([.,;:)\]])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/([.,;])\s*\1+/g, '$1')
    .trim();

  return s;
}

function formatDateDmy(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    return `${iso[3].padStart(2, '0')}/${iso[2].padStart(2, '0')}/${iso[1]}`;
  }
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
  }
  return s;
}

function normalizeDatesInText(s) {
  return String(s || '')
    .replace(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:T[\d:.Z+-]+)?\b/g, (_m, y, m, d) =>
      `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`
    )
    .replace(/\b(\d{1,2})-(\d{1,2})-(\d{4})\b/g, (_m, d, m, y) =>
      `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`
    );
}

function formatProperName(raw) {
  const s = cleanPdfText(raw);
  if (!s) return '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s;
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map((w, idx) => {
      const alpha = w.replace(/[^A-Za-z]/g, '').toUpperCase();
      if (UPPER_ACRONYMS.has(alpha)) return w.toUpperCase();
      if (/^(s\/o|d\/o|w\/o|c\/o)$/i.test(w)) return w.charAt(0).toUpperCase() + '/' + w.charAt(2).toLowerCase();
      const lower = w.toLowerCase();
      if (idx > 0 && ['of', 'and', 'or', 'for', 'the', 'in', 'at', 'to', 'on', 'by'].includes(lower)) {
        return lower;
      }
      if (w === lower || (w === w.toUpperCase() && alpha.length > 3)) {
        return lower.replace(/(^|[-'/])([a-z])/g, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);
      }
      return w;
    })
    .join(' ');
}

function safeStr(val, fallback = '') {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return val.map((v) => safeStr(v)).filter(Boolean).join(', ') || fallback;
  if (typeof val === 'object') {
    for (const k of ['value', 'label', 'text', 'name', 'fullName', 'fullAddress']) {
      if (val[k] !== undefined && val[k] !== null && String(val[k]).trim() !== '') {
        return safeStr(val[k], fallback);
      }
    }
  }
  return fallback;
}

function humanizeKey(rawKey) {
  return String(rawKey || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
    .replace(/\bPan\b/g, 'PAN')
    .replace(/\bGst\b/g, 'GST')
    .replace(/\bGstin\b/g, 'GSTIN')
    .replace(/\bImei\b/g, 'IMEI')
    .replace(/\bDob\b/g, 'DOB')
    .replace(/\bNoc\b/g, 'NOC')
    .replace(/\bNda\b/g, 'NDA')
    .replace(/\bFir\b/g, 'FIR')
    .replace(/\bRc\b/g, 'RC');
}

function stripLeadingClauseNum(txt) {
  let out = String(txt || '').trim();
  for (let k = 0; k < 4; k++) {
    const next = out
      .replace(/^\s*(?:(?:clause|covenant|affirmation|para(?:graph)?|point|item)\s*)?\d+\s*[.):\-]+\s*/i, '')
      .trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

function decodeDataUriImage(dataUri) {
  if (typeof dataUri !== 'string') return null;
  const match = dataUri.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return null;
  try {
    return Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  } catch {
    return null;
  }
}

async function fetchImageBufferIfAllowed(src) {
  const inlineBuf = decodeDataUriImage(src);
  if (inlineBuf) return inlineBuf;
  if (typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(trimmed) || /\.pdf(\?|$)/i.test(trimmed)) {
    return null;
  }
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(trimmed, { signal: controller.signal });
    clearTimeout(t);
    if (!resp.ok) return null;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('image/png') && !ct.includes('image/jpeg') && !ct.includes('image/jpg')) {
      return null;
    }
    return Buffer.from(await resp.arrayBuffer());
  } catch {
    return null;
  }
}

function classifyDocCategory(order, ld) {
  const titleParts = [
    ld?.documentTitle,
    order?.formName,
    order?.documentTitle,
    order?.serviceName,
    order?.rawPayload?.title,
    order?.rawPayload?.formName,
    ld?.documentType,
    order?.formType
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/\b(noc|no\s*objection|no-objection)\b/.test(titleParts)) return 'noc';
  if (/\b(affidavit|sworn\s*statement|deponent|on\s*oath)\b/.test(titleParts)) return 'affidavit';
  if (
    /\b(declaration|consent\s*form|consent\s*letter|authority\s*letter|undertaking|indemnity\s*bond|release\s*form|self[\s-]declaration)\b/.test(
      titleParts
    ) &&
    !/\b(rent\s*agreement|lease\s*agreement|service\s*agreement|vendor\s*agreement|nda)\b/.test(titleParts)
  ) {
    return 'declaration';
  }
  return 'agreement';
}

function getRoleLabels(category, titleStr) {
  const lower = String(titleStr || '').toLowerCase();
  if (category === 'affidavit') {
    return { p1Short: 'DEPONENT', p1Full: 'DEPONENT', p2Short: '', p2Full: '' };
  }
  if (category === 'noc') {
    return { p1Short: 'ISSUER / OWNER', p1Full: 'ISSUER / LANDLORD', p2Short: 'APPLICANT', p2Full: 'APPLICANT / PERMITTED USER' };
  }
  if (category === 'declaration') {
    return { p1Short: 'DECLARANT', p1Full: 'DECLARANT / AUTHORIZED SIGNATORY', p2Short: 'RECIPIENT', p2Full: 'COUNTERPARTY / RECIPIENT' };
  }
  if (/\bleave\s*(?:and|&)\s*licen[cs]e\b/.test(lower)) {
    return { p1Short: 'LICENSOR', p1Full: 'FIRST PARTY (LICENSOR)', p2Short: 'LICENSEE', p2Full: 'SECOND PARTY (LICENSEE)' };
  }
  if (/\b(rent|lease|tenancy|landlord|lessor)\b/.test(lower)) {
    return { p1Short: 'LANDLORD / LESSOR', p1Full: 'FIRST PARTY (LANDLORD / LESSOR)', p2Short: 'TENANT / LESSEE', p2Full: 'SECOND PARTY (TENANT / LESSEE)' };
  }
  if (/\b(sale|purchase|gadget|electronics|vehicle|laptop|mobile|phone)\b/.test(lower)) {
    return { p1Short: 'SELLER', p1Full: 'FIRST PARTY (SELLER)', p2Short: 'BUYER', p2Full: 'SECOND PARTY (BUYER)' };
  }
  if (/\b(nda|non-disclosure|confidential)\b/.test(lower)) {
    return { p1Short: 'DISCLOSING PARTY', p1Full: 'FIRST PARTY (DISCLOSING PARTY)', p2Short: 'RECEIVING PARTY', p2Full: 'SECOND PARTY (RECEIVING PARTY)' };
  }
  return { p1Short: 'FIRST PARTY', p1Full: 'FIRST PARTY (EXECUTANT)', p2Short: 'SECOND PARTY', p2Full: 'SECOND PARTY (ACCEPTOR)' };
}

function collectFlatEntries(source, out, seen, depth = 0) {
  if (!source || typeof source !== 'object' || depth > 4) return;
  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const lbl = safeStr(item.question || item.label || item.topic || item.title || item.key || '');
      const val = safeStr(item.answer ?? item.value ?? item.response ?? '');
      if (lbl && val && !isBannedKey(lbl) && !isBannedText(val) && !isBannedText(`${lbl}: ${val}`)) {
        const sig = `${normKey(lbl)}::${normKey(val)}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          out.push({ key: lbl, label: humanizeKey(lbl), value: val });
        }
      }
    }
    return;
  }
  for (const [k, v] of Object.entries(source)) {
    if (v === null || v === undefined || typeof v === 'boolean') continue;
    if (isBannedKey(k)) continue;
    const nk = normKey(k);
    if (['rawpayload', 'raw_payload', 'stampdata', 'esignstatus', 'formatteddoc', 'canonicalattachments', 'canonicalesign', 'uploadedfiles', 'mediaurls', 'auditlogs', 'consentproof', 'originalreceivedpayload'].includes(nk)) {
      continue;
    }
    if (typeof v === 'object') {
      if (nk === 'clauses' || nk === 'witnesses' || nk === 'party1' || nk === 'party2') continue;
      collectFlatEntries(v, out, seen, depth + 1);
      continue;
    }
    const strVal = String(v).trim();
    if (!strVal || strVal.startsWith('data:') || strVal.startsWith('http://') || strVal.startsWith('https://')) continue;
    if (isBannedText(strVal) || isBannedText(`${k}: ${strVal}`)) continue;
    const label = humanizeKey(k);
    const sig = `${normKey(k)}::${normKey(strVal)}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      out.push({ key: k, label, value: strVal });
    }
  }
}

function isIndividualEntityType(val) {
  const clean = stripOuterParens(String(val || '')).trim();
  return Boolean(clean && /^(?:individual|natural\s*person|person|self|single\s*individual|an?\s+individual)$/i.test(clean));
}

function normalizeParty(rawObj, fallbackName = '') {
  const o = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const rawName = safeStr(o.fullName || o.name || fallbackName);
  const rawPan = safeStr(o.pan || o.panNumber);
  const rawEnt = stripOuterParens(formatProperName(safeStr(o.entityType)));
  return {
    fullName: formatProperName(rawName),
    entityType: isIndividualEntityType(rawEnt) ? '' : rawEnt,
    relativeName: formatProperName(safeStr(o.relativeName || o.fatherName || o.fatherHusbandName)),
    relationshipType: cleanPdfText(safeStr(o.relationshipType)) || 'S/o',
    age: formatDateDmy(safeStr(o.age || o.dob || o.dateOfBirth)),
    pan: rawPan ? rawPan.toUpperCase() : '',
    aadhaar: cleanPdfText(safeStr(o.aadhaar || o.aadhaarNumber || o.aadhaarLast4)),
    gstin: safeStr(o.gstin).toUpperCase(),
    cin: safeStr(o.cin).toUpperCase(),
    phone: cleanPdfText(safeStr(o.phone || o.mobile || o.mobileNumber)),
    email: cleanPdfText(safeStr(o.email || o.emailAddress)),
    address: cleanPdfText(safeStr(o.address || o.fullAddress || o.residentialAddress)),
    pincode: cleanPdfText(safeStr(o.pincode || o.postalCode)),
    authorizedSignatory: formatProperName(safeStr(o.authorizedSignatory)),
    designation: stripOuterParens(cleanPdfText(safeStr(o.designation)))
  };
}

function buildPartyIntroLine(p) {
  const parts = [p.fullName || 'Executant'];
  if (p.entityType) parts.push(`(${p.entityType})`);
  if (p.gstin) parts.push(`GSTIN: ${p.gstin}`);
  if (p.cin) parts.push(`CIN: ${p.cin}`);
  if (p.authorizedSignatory) {
    parts.push(`represented by its Authorized Signatory ${p.authorizedSignatory}${p.designation ? ` (${p.designation})` : ''}`);
  }
  if (p.relativeName) parts.push(`${p.relationshipType} ${p.relativeName}`);
  if (p.age) {
    parts.push(/\//.test(p.age) ? `Date of Birth: ${p.age}` : `aged ${p.age}`);
  }
  if (p.pan) parts.push(`PAN: ${p.pan}`);
  if (p.aadhaar) parts.push(`Aadhaar No.: ${p.aadhaar.length <= 4 ? `XXXX-XXXX-${p.aadhaar}` : p.aadhaar}`);
  if (p.phone) parts.push(`Mobile: ${p.phone}`);
  if (p.email) parts.push(`Email: ${p.email}`);
  if (p.address) {
    const withPin = p.pincode && !p.address.includes(p.pincode) ? `${p.address} - ${p.pincode}` : p.address;
    parts.push(`residing at ${withPin}`);
  }
  return parts.join(', ');
}

function extractFormattedDocIfValid(order) {
  const snap = order?.formattedDoc;
  if (!snap || typeof snap !== 'object') return null;
  if (snap.source !== 'gemini' && snap.source !== 'groq') return null;
  if (order.dataHash && snap.forHash && snap.forHash !== order.dataHash) return null;
  const sec = snap.sections;
  if (!sec || !sec.header || !Array.isArray(sec.clauses) || sec.clauses.length === 0) return null;
  return {
    source: snap.source,
    header: sec.header,
    partyBlocks: Array.isArray(sec.partyBlocks) ? sec.partyBlocks : [],
    clauses: sec.clauses,
    scheduleItems: Array.isArray(sec.scheduleItems) ? sec.scheduleItems : [],
    executionBlocks: sec.executionBlocks || {}
  };
}

/**
 * Generates a complete, multi-page A4 PDF Buffer using PDFKit.
 */
export async function buildCompleteLegalPdfBuffer(order, options = {}) {
  const overlay = Boolean(options.overlay);
  const stampImgSrc = order?.stampData?.scanUrl || order?.stampData?.eStampPaperUrl || '';
  const stampImgBuf = overlay && stampImgSrc ? await fetchImageBufferIfAllowed(stampImgSrc) : null;

  const startPct = Math.max(15, Math.min(88, Number(order?.stampData?.blankStartPercent) || 54));
  const endPct = Math.max(startPct + 8, Math.min(98, Number(order?.stampData?.blankEndPercent) || 94));
  const leftPct = Math.max(0, Math.min(35, Number(order?.stampData?.leftPaddingPercent) || 7));
  const rightPct = Math.max(0, Math.min(70 - leftPct, Math.min(35, Number(order?.stampData?.rightPaddingPercent) || 7)));

  const page1LeftMargin = overlay ? Math.max(18, Math.round((leftPct / 100) * A4_WIDTH)) : STD_MARGIN_LEFT;
  const page1RightMargin = overlay ? Math.max(18, Math.round((rightPct / 100) * A4_WIDTH)) : STD_MARGIN_RIGHT;
  const page1BottomLimit = overlay ? Math.max(260, Math.min(812, Math.round((endPct / 100) * A4_HEIGHT))) : STD_BOTTOM_LIMIT;
  const page1BottomMargin = Math.max(30, Math.round(A4_HEIGHT - page1BottomLimit));
  const page1StartY = overlay
    ? Math.max(140, Math.min(page1BottomLimit - 90, Number(order?.stampData?.topOffsetPt) || Math.round((startPct / 100) * A4_HEIGHT)))
    : STD_MARGIN_TOP;

  const formattedDoc = extractFormattedDocIfValid(order);

  return await new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: {
          top: STD_MARGIN_TOP,
          bottom: page1BottomMargin,
          left: page1LeftMargin,
          right: page1RightMargin
        },
        autoFirstPage: true,
        bufferPages: true
      });

      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      let pageIdx = 0;
      let docTitleForFooter = cleanPdfText(
        formattedDoc?.header?.documentTitle || order?.legalData?.documentTitle || order?.formName || 'LEGAL DOCUMENT'
      ).toUpperCase();

      const activeLeft = () => (pageIdx === 0 && overlay ? page1LeftMargin : STD_MARGIN_LEFT);
      const activeRight = () => (pageIdx === 0 && overlay ? page1RightMargin : STD_MARGIN_RIGHT);
      const activeWidth = () => Math.max(200, A4_WIDTH - activeLeft() - activeRight());
      const activeMaxY = () => (pageIdx === 0 && overlay ? page1BottomLimit : STD_BOTTOM_LIMIT);

      const addContinuationPage = () => {
        doc.addPage({
          size: 'A4',
          margins: {
            top: STD_MARGIN_TOP,
            bottom: STD_MARGIN_BOTTOM,
            left: STD_MARGIN_LEFT,
            right: STD_MARGIN_RIGHT
          }
        });
      };

      doc.on('pageAdded', () => {
        pageIdx += 1;
        doc.page.margins.top = STD_MARGIN_TOP;
        doc.page.margins.bottom = STD_MARGIN_BOTTOM;
        doc.page.margins.left = STD_MARGIN_LEFT;
        doc.page.margins.right = STD_MARGIN_RIGHT;
        doc.x = STD_MARGIN_LEFT;
        doc.y = 30;
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(
          `${docTitleForFooter} - Continuation Sheet`,
          STD_MARGIN_LEFT,
          24,
          { width: A4_WIDTH - STD_MARGIN_LEFT - STD_MARGIN_RIGHT, align: 'left', lineBreak: false }
        );
        doc.moveTo(STD_MARGIN_LEFT, 36).lineTo(A4_WIDTH - STD_MARGIN_RIGHT, 36).lineWidth(0.5).stroke('#cbd5e1');
        doc.y = STD_MARGIN_TOP;
        doc.x = STD_MARGIN_LEFT;
      });

      const ensureSpace = (neededPt = 48) => {
        if (doc.y + neededPt > activeMaxY()) {
          addContinuationPage();
        }
      };

      const writeParagraph = (text, opts = {}) => {
        const clean = normalizeDatesInText(cleanPdfText(text));
        if (!clean) return;
        const font = opts.font || 'Times-Roman';
        const fontSize = opts.fontSize || 9.8;
        const color = opts.color || '#1e293b';
        const align = opts.align || 'justify';
        const lineGap = opts.lineGap ?? 2.4;
        const gapAfter = opts.gapAfter ?? 6;
        const w = activeWidth();
        doc.font(font).fontSize(fontSize);
        const estH = doc.heightOfString(clean, { width: w, lineGap });
        // For short paragraphs, keep together; for very tall paragraphs, let PDFKit flow across pages cleanly
        if (estH <= 180) {
          ensureSpace(estH + 8);
        } else {
          ensureSpace(54);
        }
        doc.font(font).fontSize(fontSize).fillColor(color).text(clean, activeLeft(), doc.y, {
          width: w,
          align,
          lineGap
        });
        doc.y += gapAfter;
        doc.x = activeLeft();
      };

      const drawTable = (rows, heading) => {
        const safeRows = (rows || [])
          .map((r) => ({
            label: cleanPdfText(r?.label || ''),
            value: cleanPdfText(r?.value || '')
          }))
          .filter((r) => r.label && r.value && !isBannedKey(r.label) && !isBannedText(r.value));
        if (safeRows.length === 0) return;

        if (heading) {
          ensureSpace(54);
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(
            cleanPdfText(heading).toUpperCase(),
            activeLeft(),
            doc.y,
            { width: activeWidth() }
          );
          doc.y += 4;
        }

        for (const row of safeRows) {
          const curLeft = activeLeft();
          const curW = activeWidth();
          const labelW = Math.min(185, Math.round(curW * 0.36));
          const valW = curW - labelW;
          doc.font('Times-Bold').fontSize(8.8);
          const h1 = doc.heightOfString(row.label, { width: labelW - 10 });
          doc.font('Times-Roman').fontSize(8.8);
          const h2 = doc.heightOfString(row.value, { width: valW - 10 });
          const rowH = Math.max(h1, h2) + 8;

          ensureSpace(rowH + 6);
          const ry = doc.y;
          const x = activeLeft();
          doc.rect(x, ry, labelW, rowH).fillAndStroke('#f8fafc', '#94a3b8');
          doc.rect(x + labelW, ry, valW, rowH).stroke('#94a3b8');
          doc.font('Times-Bold').fontSize(8.8).fillColor('#0f172a').text(row.label, x + 5, ry + 4, {
            width: labelW - 10
          });
          doc.font('Times-Roman').fontSize(8.8).fillColor('#1e293b').text(row.value, x + labelW + 5, ry + 4, {
            width: valW - 10
          });
          doc.y = ry + rowH;
          doc.x = x;
        }
        doc.y += 8;
      };

      const drawClause = (num, rawTitle, rawBody) => {
        const cleanTitle = stripLeadingClauseNum(cleanPdfText(rawTitle || ''));
        const cleanBody = stripLeadingClauseNum(normalizeDatesInText(cleanPdfText(rawBody || '')));
        if (!cleanBody || isBannedText(cleanBody)) return;
        const showTitle = Boolean(cleanTitle && !/^clause\s*\d+$/i.test(cleanTitle) && !isBannedKey(cleanTitle));
        const bodyWithPeriod = /[.।]$/.test(cleanBody) ? cleanBody : `${cleanBody}.`;
        const w = activeWidth();

        doc.font('Times-Roman').fontSize(9.6);
        const estBodyH = doc.heightOfString(bodyWithPeriod, { width: w, lineGap: 2.2 });
        ensureSpace(Math.min(120, estBodyH + (showTitle ? 24 : 10)));

        if (showTitle) {
          doc.font('Times-Bold').fontSize(9.6).fillColor('#0f172a').text(
            `${num}. ${cleanTitle}`,
            activeLeft(),
            doc.y,
            { width: w, lineGap: 1.5 }
          );
          doc.y += 1.5;
          doc.font('Times-Roman').fontSize(9.6).fillColor('#1e293b').text(
            bodyWithPeriod,
            activeLeft(),
            doc.y,
            { width: w, align: 'justify', lineGap: 2.2 }
          );
        } else {
          doc.font('Times-Roman').fontSize(9.6).fillColor('#1e293b').text(
            `${num}. ${bodyWithPeriod}`,
            activeLeft(),
            doc.y,
            { width: w, align: 'justify', lineGap: 2.2 }
          );
        }
        doc.y += 6;
        doc.x = activeLeft();
      };

      const drawSignatures = (signatories) => {
        const list = (signatories || []).filter((s) => s && (s.displayName || s.roleLabel));
        if (list.length === 0) return;
        ensureSpace(88);
        doc.y += 18;
        const startY = doc.y;
        const xLeft = activeLeft();
        const w = activeWidth();
        const rightEdge = xLeft + w;
        let maxEndY = startY + 46;

        if (list.length === 1) {
          const s = list[0];
          const sigW = Math.min(210, w);
          const sx = rightEdge - sigW;
          doc.moveTo(sx, startY + 18).lineTo(rightEdge, startY + 18).lineWidth(0.8).stroke('#334155');
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(cleanPdfText(s.displayName || s.roleLabel), sx, startY + 23, { width: sigW, align: 'center' });
          let cy = doc.y + 1;
          if (s.subLabel) {
            doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(cleanPdfText(s.subLabel), sx, cy, { width: sigW, align: 'center' });
            cy = doc.y + 1;
          }
          if (s.roleLabel) {
            doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text(cleanPdfText(s.roleLabel).toUpperCase(), sx, cy, { width: sigW, align: 'center' });
            cy = doc.y;
          }
          maxEndY = Math.max(maxEndY, cy);
        } else {
          const colW = Math.min(200, Math.round(w * 0.44));
          const leftS = list[0];
          const rightS = list[1];
          doc.moveTo(xLeft, startY + 18).lineTo(xLeft + colW, startY + 18).lineWidth(0.8).stroke('#334155');
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(cleanPdfText(leftS.displayName || leftS.roleLabel), xLeft, startY + 23, { width: colW });
          let ly = doc.y + 1;
          if (leftS.subLabel) {
            doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(cleanPdfText(leftS.subLabel), xLeft, ly, { width: colW });
            ly = doc.y + 1;
          }
          doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text(cleanPdfText(leftS.roleLabel).toUpperCase(), xLeft, ly, { width: colW });
          ly = doc.y;

          const rx = rightEdge - colW;
          doc.moveTo(rx, startY + 18).lineTo(rightEdge, startY + 18).lineWidth(0.8).stroke('#334155');
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(cleanPdfText(rightS.displayName || rightS.roleLabel), rx, startY + 23, { width: colW, align: 'right' });
          let ry = doc.y + 1;
          if (rightS.subLabel) {
            doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(cleanPdfText(rightS.subLabel), rx, ry, { width: colW, align: 'right' });
            ry = doc.y + 1;
          }
          doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text(cleanPdfText(rightS.roleLabel).toUpperCase(), rx, ry, { width: colW, align: 'right' });
          ry = doc.y;
          maxEndY = Math.max(maxEndY, ly, ry);
        }
        doc.y = maxEndY + 12;
        doc.x = xLeft;
      };

      // Draw e-Stamp Page 1 background if present
      if (stampImgBuf) {
        try {
          doc.image(stampImgBuf, 0, 0, { width: A4_WIDTH, height: A4_HEIGHT });
        } catch {
          // Continue with text if image cannot decode
        }
      } else if (overlay) {
        doc.font('Helvetica').fontSize(7.5).fillColor('#94a3b8');
        doc.text('- [e-STAMP CERTIFICATE CONTINUATION AREA] -', activeLeft(), Math.max(24, page1StartY - 18), {
          width: activeWidth(),
          align: 'center'
        });
        doc.moveTo(activeLeft(), Math.max(32, page1StartY - 8))
          .lineTo(A4_WIDTH - activeRight(), Math.max(32, page1StartY - 8))
          .lineWidth(0.5)
          .stroke('#cbd5e1');
      }

      doc.y = page1StartY;
      doc.x = activeLeft();

      // ================================================================
      // BRANCH 1: AI-APPROVED FORMATTED DOCUMENT (Groq / Gemini)
      // ================================================================
      if (formattedDoc) {
        const h = formattedDoc.header;
        const exec = formattedDoc.executionBlocks || {};
        docTitleForFooter = cleanPdfText(h.documentTitle || order?.formName || 'LEGAL DOCUMENT').toUpperCase();

        doc.font('Times-Bold').fontSize(13.5).fillColor('#0f172a').text(docTitleForFooter, activeLeft(), doc.y, {
          width: activeWidth(),
          align: 'center'
        });
        doc.y += 3;
        if (h.statutoryArticle) {
          doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#334155').text(cleanPdfText(h.statutoryArticle), activeLeft(), doc.y, {
            width: activeWidth(),
            align: 'center'
          });
          doc.y += 1.5;
        }
        if (h.jurisdictionLine && !overlay) {
          doc.font('Helvetica').fontSize(8).fillColor('#475569').text(cleanPdfText(h.jurisdictionLine), activeLeft(), doc.y, {
            width: activeWidth(),
            align: 'center'
          });
          doc.y += 2;
        }
        doc.moveTo(activeLeft(), doc.y + 2).lineTo(activeLeft() + activeWidth(), doc.y + 2).lineWidth(1).stroke('#0f172a');
        doc.y += 10;

        if (h.preambleText) {
          writeParagraph(h.preambleText, { gapAfter: 7 });
        }

        const pBlocks = Array.isArray(formattedDoc.partyBlocks) ? formattedDoc.partyBlocks : [];
        if (pBlocks.length >= 2) {
          ensureSpace(22);
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('BETWEEN', activeLeft(), doc.y, {
            width: activeWidth(),
            align: 'center'
          });
          doc.y += 4;
        }
        pBlocks.forEach((pb, i) => {
          ensureSpace(48);
          const role = cleanPdfText(pb.roleLabel || 'PARTY').toUpperCase();
          const ent = stripOuterParens(cleanPdfText(pb.entityType || ''));
          const showEnt = ent && !isIndividualEntityType(ent) && normKey(ent) !== normKey(role);
          doc.font('Times-Bold').fontSize(9.2).fillColor('#0f172a').text(
            showEnt ? `${role} (${ent})` : role,
            activeLeft(),
            doc.y,
            { width: activeWidth() }
          );
          doc.y += 1.5;
          if (pb.introductionParagraph) {
            writeParagraph(pb.introductionParagraph, { fontSize: 9.6, gapAfter: 5 });
          }
          if (i < pBlocks.length - 1) {
            ensureSpace(20);
            doc.font('Times-Bold').fontSize(9).fillColor('#334155').text('AND', activeLeft(), doc.y, {
              width: activeWidth(),
              align: 'center'
            });
            doc.y += 4;
          }
        });

        if (h.recitalText) {
          writeParagraph(h.recitalText, { gapAfter: 7 });
        }

        if (h.operativeHeading) {
          ensureSpace(34);
          doc.font('Times-Bold').fontSize(9.8).fillColor('#0f172a').text(
            cleanPdfText(h.operativeHeading).toUpperCase(),
            activeLeft(),
            doc.y,
            { width: activeWidth() }
          );
          doc.moveTo(activeLeft(), doc.y + 1).lineTo(activeLeft() + activeWidth(), doc.y + 1).lineWidth(0.5).stroke('#94a3b8');
          doc.y += 7;
        }

        if (Array.isArray(formattedDoc.scheduleItems) && formattedDoc.scheduleItems.length > 0) {
          drawTable(formattedDoc.scheduleItems, 'Schedule of Key Particulars');
        }

        formattedDoc.clauses.forEach((c, idx) => {
          drawClause(Number(c?.number) || idx + 1, c?.title || '', c?.body || c?.text || c?.content || '');
        });

        if (exec.verificationClause) {
          ensureSpace(48);
          doc.y += 4;
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('VERIFICATION', activeLeft(), doc.y, {
            width: activeWidth()
          });
          doc.y += 2;
          writeParagraph(String(exec.verificationClause).replace(/^verification\s*:?\s*/i, ''), { gapAfter: 7 });
        }

        if (exec.closingStatement) {
          writeParagraph(exec.closingStatement, { font: 'Times-Bold', fontSize: 9.6, color: '#0f172a', gapAfter: 6 });
        }

        drawSignatures(exec.signatories);

        if (Array.isArray(exec.witnesses) && exec.witnesses.length > 0) {
          const wRows = exec.witnesses.map((w, idx) => ({
            label: `${idx + 1}. ${cleanPdfText(w.displayName || w.label || `Witness ${idx + 1}`)}`,
            value: `${cleanPdfText(w.details || 'Attesting Witness')}   |   Signature: ______________`
          }));
          drawTable(wRows, 'Witnesses');
        }
      } else {
        // ================================================================
        // BRANCH 2: COMPLETE DETERMINISTIC / RAW LEGAL PDF
        // ================================================================
        const ld = order?.legalData && typeof order.legalData === 'object' ? order.legalData : {};
        const raw =
          order?.rawPayload && typeof order.rawPayload === 'object'
            ? order.rawPayload
            : order?.raw_payload && typeof order.raw_payload === 'object'
              ? order.raw_payload
              : {};
        const category = classifyDocCategory(order, ld);
        const safeFormTitle = cleanPdfText(ld.documentTitle || order?.formName || order?.documentTitle || raw.formName || raw.title || 'LEGAL DOCUMENT');
        const docTitle =
          category === 'affidavit' && !/affidavit/i.test(safeFormTitle)
            ? `AFFIDAVIT - ${safeFormTitle.toUpperCase()}`
            : category === 'noc' && !/no\s*objection|noc/i.test(safeFormTitle)
              ? `NO OBJECTION CERTIFICATE (${safeFormTitle.toUpperCase()})`
              : safeFormTitle.toUpperCase();
        docTitleForFooter = docTitle;
        const roles = getRoleLabels(category, docTitle);

        const p1 = normalizeParty(ld.party1 || order?.party1 || raw.party1, order?.clientName || order?.registrationData?.applicantName || 'Deponent / Executant');
        if (!p1.phone) p1.phone = cleanPdfText(safeStr(order?.clientPhone || raw.phone));
        if (!p1.email) p1.email = cleanPdfText(safeStr(order?.clientEmail || raw.email));
        if (!p1.address) p1.address = cleanPdfText(safeStr(raw.address));

        const isStrictUnilateral = category === 'affidavit' || category === 'noc';
        const p2Raw = !isStrictUnilateral ? (ld.party2 || order?.party2 || raw.party2) : null;
        const p2 = p2Raw && typeof p2Raw === 'object' ? normalizeParty(p2Raw) : null;
        const hasP2 = Boolean(p2 && (p2.fullName || p2.address || p2.phone || p2.email));

        const state = formatProperName(safeStr(ld.state || order?.state || raw.state || 'Delhi')) || 'Delhi';
        const execPlace = formatProperName(safeStr(ld.executionPlace || raw.executionPlace || state)) || state;
        const execLoc = normKey(execPlace) === normKey(state) ? state : `${execPlace}, ${state}`;
        const execDate = formatDateDmy(safeStr(ld.executionDate || raw.executionDate)) || new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });

        let stampDuty = 0;
        for (const cand of [ld.stampDutyAmount, ld.stampDutyValue, order?.stampData?.stampDutyAmount, order?.stampDutyValue, order?.stampDutyAmount, raw.stampDutyValue, raw.stampDutyAmount, raw.stampPaperValue]) {
          const n = Number(String(cand ?? '').replace(/[^0-9.]/g, ''));
          if (Number.isFinite(n) && n > 0) {
            stampDuty = n;
            break;
          }
        }
        const paidBy = cleanPdfText(safeStr(order?.stampDutyPaidBy || order?.stampData?.stampDutyPaidBy || raw.stampDutyPaidBy));

        // Title Block
        doc.font('Times-Bold').fontSize(13.5).fillColor('#0f172a').text(docTitle, activeLeft(), doc.y, {
          width: activeWidth(),
          align: 'center'
        });
        doc.y += 3;
        const subParts = [
          ld.statutoryArticle ? cleanPdfText(ld.statutoryArticle) : '',
          state,
          stampDuty > 0 ? `Non-Judicial Stamp Duty: Rs. ${stampDuty}/-` : '',
          paidBy ? `Paid by ${paidBy}` : ''
        ].filter(Boolean);
        if (subParts.length > 0) {
          doc.font('Helvetica').fontSize(8.2).fillColor('#475569').text(subParts.join(' | '), activeLeft(), doc.y, {
            width: activeWidth(),
            align: 'center'
          });
          doc.y += 3;
        }
        doc.moveTo(activeLeft(), doc.y + 1).lineTo(activeLeft() + activeWidth(), doc.y + 1).lineWidth(1).stroke('#0f172a');
        doc.y += 10;

        if (!overlay && (stampDuty > 0 || order?.stampData?.uin)) {
          drawTable([
            { label: category === 'affidavit' ? 'Purchased By / Deponent' : 'Purchased By / First Party', value: p1.fullName || 'Client' },
            { label: 'Description of Document', value: docTitle },
            ...(hasP2 && p2?.fullName ? [{ label: 'Second Party', value: `${p2.fullName} (${roles.p2Short})` }] : []),
            { label: 'Stamp Duty & UIN', value: [stampDuty > 0 ? `Rs. ${stampDuty}/-` : '', paidBy ? `Paid by ${paidBy}` : '', order?.stampData?.uin ? `UIN: ${order.stampData.uin}` : ''].filter(Boolean).join(' | ') }
          ]);
        }

        // Preamble & Parties
        const pre = cleanPdfText(safeStr(ld.preambleText || ld.recital));
        if (category === 'affidavit') {
          writeParagraph(pre || `I, ${buildPartyIntroLine(p1)}, do hereby solemnly affirm and declare on oath as under:`, { gapAfter: 8 });
        } else if (category === 'noc') {
          writeParagraph(pre || `I, ${buildPartyIntroLine(p1)}, do hereby issue this No Objection Certificate at ${execLoc} on this ${execDate}, and confirm as follows:`, { gapAfter: 8 });
        } else if (category === 'declaration' && !hasP2) {
          writeParagraph(pre || `I, ${buildPartyIntroLine(p1)}, do hereby execute and declare this ${docTitle} at ${execLoc} on this ${execDate} as follows:`, { gapAfter: 8 });
        } else {
          writeParagraph(pre || `THIS ${docTitle} is made and executed at ${execLoc} on this ${execDate}${stampDuty > 0 ? ` (Non-Judicial Stamp Duty: Rs. ${stampDuty}/-)` : ''}${hasP2 ? ', BETWEEN:' : ':'}`, { gapAfter: 6 });
          ensureSpace(48);
          doc.font('Times-Bold').fontSize(9.3).fillColor('#0f172a').text(`${roles.p1Full}:`, activeLeft(), doc.y, { width: activeWidth() });
          writeParagraph(`${buildPartyIntroLine(p1)} (hereinafter referred to as the "${roles.p1Full}", which expression shall include their legal heirs, executors, and administrators)${hasP2 ? ';' : '.'}`, { fontSize: 9.5, gapAfter: 5 });
          if (hasP2 && p2) {
            doc.font('Times-Bold').fontSize(9).fillColor('#334155').text('AND', activeLeft(), doc.y, { width: activeWidth(), align: 'center' });
            doc.y += 3;
            doc.font('Times-Bold').fontSize(9.3).fillColor('#0f172a').text(`${roles.p2Full}:`, activeLeft(), doc.y, { width: activeWidth() });
            writeParagraph(`${buildPartyIntroLine(p2)} (hereinafter referred to as the "${roles.p2Full}", which expression shall include their permitted successors and assigns).`, { fontSize: 9.5, gapAfter: 7 });
          }
        }

        // Gather all clean entries across rawPayload / formData / Blocks
        const flatEntries = [];
        const seenFlat = new Set();
        collectFlatEntries(raw.Blocks || raw.blocks, flatEntries, seenFlat);
        collectFlatEntries(raw.formData || raw.fields || raw.answers, flatEntries, seenFlat);
        collectFlatEntries(raw, flatEntries, seenFlat);

        // Schedule / Particulars Table
        const scheduleRows = [];
        const seenSched = new Set();
        const pushSched = (label, value) => {
          const cl = cleanPdfText(label);
          const cv = cleanPdfText(value);
          if (!cl || !cv || isBannedKey(cl) || isBannedText(cv)) return;
          const nk = normKey(cl);
          if (seenSched.has(nk)) return;
          seenSched.add(nk);
          scheduleRows.push({ label: cl, value: cv });
        };

        const prop = ld.propertyDetails || raw.propertyDetails;
        if (prop && typeof prop === 'object') {
          if (prop.fullAddress) pushSched('Scheduled Premises', prop.fullAddress);
          if (prop.monthlyRentOrConsideration) pushSched('Monthly Rent / Consideration', `Rs. ${prop.monthlyRentOrConsideration}/-`);
          if (prop.securityDeposit) pushSched('Security Deposit', `Rs. ${prop.securityDeposit}/-`);
          if (prop.leaseCommencementDate) pushSched('Commencement Date', formatDateDmy(prop.leaseCommencementDate));
          if (prop.leaseEndDate) pushSched('Expiry Date', formatDateDmy(prop.leaseEndDate));
          if (prop.leaseTenure || prop.agreementDurationMonths) pushSched('Tenure / Duration', prop.leaseTenure || `${prop.agreementDurationMonths} Months`);
          if (prop.lockInPeriodMonths) pushSched('Lock-In Period', `${prop.lockInPeriodMonths} Months`);
          if (prop.noticePeriodDays) pushSched('Notice Period', `${prop.noticePeriodDays} Days`);
        }

        if (Array.isArray(ld.particularsTable)) {
          for (const r of ld.particularsTable) {
            if (r?.label && r?.value) pushSched(r.label, r.value);
          }
        }

        for (const entry of flatEntries) {
          const nk = normKey(entry.key);
          if (CORE_SKIP_NORMS.has(nk) || isBannedKey(entry.key) || isBannedText(entry.value)) continue;
          if (entry.value.length <= 90 && scheduleRows.length < 18) {
            pushSched(entry.label, formatDateDmy(entry.value));
          }
        }

        if (scheduleRows.length > 0) {
          drawTable(scheduleRows, prop ? 'Schedule of Premises & Commercial Particulars' : 'Schedule of Material Particulars');
        }

        // Operative Heading
        ensureSpace(34);
        const opHeading = cleanPdfText(safeStr(ld.operativeHeading)) ||
          (category === 'affidavit'
            ? 'STATEMENT ON OATH:'
            : category === 'noc'
              ? 'CONDITIONS & CONFIRMATION OF NO OBJECTION:'
              : category === 'declaration'
                ? 'DECLARATION & UNDERTAKINGS:'
                : 'NOW THIS AGREEMENT WITNESSETH AS UNDER:');
        doc.font('Times-Bold').fontSize(9.8).fillColor('#0f172a').text(opHeading, activeLeft(), doc.y, { width: activeWidth() });
        doc.moveTo(activeLeft(), doc.y + 1).lineTo(activeLeft() + activeWidth(), doc.y + 1).lineWidth(0.5).stroke('#94a3b8');
        doc.y += 7;

        // Clauses — supports .body, .text, .content, .description (and string entries)
        const rawClauses = Array.isArray(ld.clauses) && ld.clauses.length > 0
          ? ld.clauses
          : Array.isArray(order?.clauses) ? order.clauses : [];

        const finalClauses = [];
        for (const c of rawClauses) {
          if (!c) continue;
          const title = typeof c === 'string' ? '' : safeStr(c.title || c.heading || '');
          const body = typeof c === 'string' ? c : safeStr(c.body || c.text || c.content || c.description || '');
          if (!body || isBannedKey(title) || isBannedText(`${title} ${body}`)) continue;
          finalClauses.push({ title, body });
        }

        // If no prebuilt clauses exist, synthesize clean clauses from entries & affidavit/declaration statements
        if (finalClauses.length === 0) {
          if (category === 'affidavit') {
            finalClauses.push({
              title: 'Identity & Competency',
              body: `That I am a citizen of India${p1.address ? `, residing at ${p1.address}` : ''}, and am legally competent to solemnly affirm and execute this Affidavit on oath.`
            });
            const aff = ld.affidavitDetails || raw.affidavitDetails || {};
            if (aff.oldName || aff.newName) {
              finalClauses.push({
                title: 'Particulars of Name Change',
                body: `That my former name recorded in earlier documents is "${formatProperName(aff.oldName || 'Previous Name')}" and I have adopted and shall henceforth be known as "${formatProperName(aff.newName || p1.fullName)}" for all official and personal purposes.`
              });
            }
            if (Array.isArray(aff.declarationStatements)) {
              aff.declarationStatements.forEach((st) => {
                const cs = cleanPdfText(st);
                if (cs && !isBannedText(cs)) {
                  finalClauses.push({ title: 'Solemn Affirmation', body: /^(that|i)\b/i.test(cs) ? cs : `That ${cs.charAt(0).toLowerCase()}${cs.slice(1)}` });
                }
              });
            }
          }
          for (const entry of flatEntries) {
            const nk = normKey(entry.key);
            if (CORE_SKIP_NORMS.has(nk) || isBannedKey(entry.key) || isBannedText(entry.value)) continue;
            if (entry.value.length > 90) {
              finalClauses.push({
                title: entry.label,
                body: category === 'affidavit' ? `That ${entry.label.toLowerCase()} is stated as follows: ${entry.value}` : entry.value
              });
            }
          }
          if (finalClauses.length === 0 && scheduleRows.length > 0) {
            finalClauses.push({
              title: 'Material Particulars',
              body: scheduleRows.map((r) => `${r.label}: ${r.value}`).join('; ')
            });
          }
          if (category === 'affidavit') {
            finalClauses.push({
              title: 'Truth & Non-Concealment',
              body: 'That the statements made hereinabove are true and correct to the best of my personal knowledge and belief, nothing material has been concealed therefrom, and this Affidavit is executed voluntarily.'
            });
          } else if (category === 'agreement') {
            finalClauses.push({
              title: 'Governing Law & Jurisdiction',
              body: `This Agreement shall be governed by the laws of India, and any dispute arising hereunder shall be subject to the exclusive jurisdiction of competent courts at ${execPlace}.`
            });
          }
        }

        finalClauses.forEach((c, idx) => drawClause(idx + 1, c.title, c.body));

        // Verification Clause (Affidavits / Declarations)
        if (category === 'affidavit' || category === 'declaration') {
          const n = Math.max(1, finalClauses.length);
          const paraRef = n === 1 ? 'paragraph 1' : `paragraphs 1 to ${n}`;
          let verText = cleanPdfText(safeStr(ld.verificationClause));
          if (!verText && category === 'affidavit') {
            verText = `Verified at ${execLoc} on this ${execDate} that the contents of ${paraRef} of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom.`;
          } else if (verText) {
            verText = verText.replace(/^verification\s*:?\s*/i, '');
            verText = verText.replace(/\b(paragraphs?|paras?|clauses?)\s*(\d+)\s*(?:to|[-])\s*\d+\b/gi, (_m, w, sNum) =>
              n === 1 ? `${w.replace(/s$/i, '')} 1` : `${w} ${sNum} to ${n}`
            );
          }
          if (verText) {
            ensureSpace(50);
            doc.y += 4;
            doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('VERIFICATION', activeLeft(), doc.y, { width: activeWidth() });
            doc.y += 2;
            writeParagraph(verText, { gapAfter: 7 });
          }
        }

        // Closing Statement
        const rawWits = Array.isArray(ld.witnesses) ? ld.witnesses : Array.isArray(raw.witnesses) ? raw.witnesses : [];
        const validWits = rawWits.filter((w) => w && typeof w === 'object' && (w.name || w.fullName || w.address || w.phone));
        const closing =
          category === 'affidavit'
            ? 'Solemnly affirmed and signed by the Deponent.'
            : category === 'noc'
              ? `Issued and signed by the Owner / Issuer at ${execLoc} on this ${execDate}.`
              : hasP2
                ? `IN WITNESS WHEREOF, the First Party (${roles.p1Short}) and the Second Party (${roles.p2Short}) have executed and signed this Agreement at ${execLoc} on this ${execDate}${validWits.length > 0 ? ' in the presence of the witnesses named below' : ''}.`
                : `IN WITNESS WHEREOF, the Declarant has executed and signed this instrument at ${execLoc} on this ${execDate}.`;

        writeParagraph(closing, { font: 'Times-Bold', fontSize: 9.5, color: '#0f172a', gapAfter: 6 });

        const sigs = [
          {
            roleLabel: roles.p1Full,
            displayName: p1.fullName || roles.p1Short,
            subLabel: p1.authorizedSignatory ? `Auth. Signatory: ${p1.authorizedSignatory}${p1.designation ? ` (${p1.designation})` : ''}` : ''
          }
        ];
        if (hasP2 && p2) {
          sigs.push({
            roleLabel: roles.p2Full,
            displayName: p2.fullName || roles.p2Short,
            subLabel: p2.authorizedSignatory ? `Auth. Signatory: ${p2.authorizedSignatory}${p2.designation ? ` (${p2.designation})` : ''}` : ''
          });
        }
        drawSignatures(sigs);

        if (validWits.length > 0) {
          drawTable(
            validWits.map((w, i) => ({
              label: `${i + 1}. ${formatProperName(safeStr(w.name || w.fullName || `Witness ${i + 1}`))}`,
              value: `${[safeStr(w.address), safeStr(w.phone) ? `Tel: ${safeStr(w.phone)}` : ''].filter(Boolean).join(' | ') || 'Attesting Witness'}   |   Signature: ______________`
            })),
            'Witnesses'
          );
        }
      }

      // Write clean Page X of Y footer on EVERY generated page (margins.bottom = 0 prevents blank trailing pages)
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.moveTo(STD_MARGIN_LEFT, 800).lineTo(A4_WIDTH - STD_MARGIN_RIGHT, 800).lineWidth(0.5).stroke('#cbd5e1');
        doc.font('Helvetica').fontSize(7.2).fillColor('#64748b').text(
          `${docTitleForFooter} | Page ${i + 1} of ${range.count}`,
          STD_MARGIN_LEFT,
          806,
          { width: A4_WIDTH - STD_MARGIN_LEFT - STD_MARGIN_RIGHT, align: 'center', lineBreak: false }
        );
        doc.page.margins.bottom = savedBottom;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
