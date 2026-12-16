/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Order Category, Sub-Category, and Form vs Request Classifier
 * Shared across Frontend (Vite/TS) and Backend (Express / Vercel API ESM JS)
 */

const LEGAL_TITLE_PATTERNS = [
  /used\s*phone.*sales/i,
  /laptop.*gadget.*sales/i,
  /old\s*bike.*sales/i,
  /bike\s*sales\s*and\s*purchase/i,
  /vehicle\s*sales?\s*(and|&)\s*purchase/i,
  /name\s*change/i,
  /address\s*proof\s*correction/i,
  /address\s*correction/i,
  /date\s*of\s*birth.*correction/i,
  /dob.*correction/i,
  /loss\s*of\s*document/i,
  /declaration\s*letter/i,
  /general\s*consent/i,
  /gap\s*year/i,
  /गैप\s*ईयर/,
  /anti[\s-]*ragging/i,
  /एंटी\s*रैगिंग/,
  /income\s*affidavit/i,
  /income\s*and\s*unemployment/i,
  /इनकम\s*एफिडेविट/,
  /unemployment/i,
  /अनएम्प्लॉयमेंट/,
  /first\s*girl\s*child/i,
  /single\s*girl\s*child/i,
  /फर्स्ट\s*गर्ल\s*चाइल्ड/,
  /first\s*child/i,
  /single\s*child/i,
  /फर्स्ट\s*चाइल्ड/,
  /brand\s*sponsor/i,
  /influencer\s*collab/i,
  /content\s*right/i,
  /contractor\s*right/i,
  /copyright\s*transfer/i,
  /freelanc/i,
  /non[\s-]*disclosure/i,
  /\bnda\b/i,
  /video\s*\/?\s*audio\s*release/i,
  /audio\s*\/?\s*video\s*release/i,
  /landlord\s*noc/i,
  /noc\s*for\s*(gst|business)/i,
  /11th?\s*month\s*rent/i,
  /rent(al)?\s*agreement/i,
  /sublease\s*agreement/i,
  /proprietorship\s*declaration/i,
  /founder\s*(and|&)\s*co[\s-]*founder/i,
  /vendor\s*(and|&)\s*supplier/i,
  /equipment\s*(and|&)\s*machinery/i,
  /machinery\s*lease/i,
  /partnership\s*deed/i,
  /job\s*work\s*(and|&)\s*manufacturing/i,
  /software\s*(and|&)\s*it\s*service/i,
  /website\s*(and|&)\s*app\s*terms/i,
  /terms\s*of\s*service\s*(and|&)\s*privacy/i,
  /employment\s*contract/i,
  /power\s*of\s*attorney/i,
  /indemnity\s*bond/i,
  /commercial\s*office\s*lease/i,
  /service\s*level\s*agreement/i,
  /arbitration\s*reference/i,
  /\baffidavit\b/i,
  /एफिडेविट/,
  /\bnoc\b/i,
  /\bdeed\b/i
];

const REGISTRATION_SUBCATEGORY_RULES = [
  {
    subCategory: 'filing_notices',
    patterns: [
      /gst\s*filing/i,
      /income\s*tax\s*return\s*filing/i,
      /\bitr\s*filing/i,
      /other\s*filing/i,
      /income\s*tax\s*notice/i,
      /gst\s*notice/i,
      /any\s*other\s*notice/i,
      /notice\s*handling/i,
      /notice\s*reply/i,
      /tax\s*filing/i,
      /return\s*filing/i,
      /\bfiling\b/i,
      /\bnotice\b/i
    ]
  },
  {
    subCategory: 'insurance_registration',
    patterns: [
      /car\s*insurance/i,
      /bike\s*insurance/i,
      /truck\s*insurance/i,
      /miscellaneous\s*vehicle\s*insurance/i,
      /other\s*vehicle\s*insurance/i,
      /vehicle\s*insurance/i,
      /motor\s*insurance/i,
      /two\s*wheeler\s*insurance/i,
      /four\s*wheeler\s*insurance/i,
      /\binsurance\b/i
    ]
  },
  {
    subCategory: 'bank_loans',
    patterns: [
      /current\s*account\s*file/i,
      /mudra\s*loan\s*file/i,
      /mudra\s*loan\s*online/i,
      /mudra\s*loan/i,
      /bank\s*(and|&)\s*loan/i,
      /loan\s*file/i,
      /business\s*loan/i
    ]
  },
  {
    subCategory: 'website',
    patterns: [
      /web\s*development/i,
      /website\s*development/i,
      /logo\s*making/i,
      /logo\s*design/i,
      /purchase\s*domain/i,
      /domain\s*(and|&)?\s*hosting/i,
      /banner\s*making/i,
      /banner\s*design/i
    ]
  },
  {
    subCategory: 'all_states',
    patterns: [
      /gst\s*registration/i,
      /msme\s*(udyam)?\s*registration/i,
      /udyam\s*(msme)?\s*registration/i,
      /private\s*limited\s*(company)?\s*registration/i,
      /limited\s*liability\s*partnership\s*registration/i,
      /\bllp\s*registration/i,
      /trademark\s*(certificate|registration)/i,
      /fssai\s*(food)?\s*(license|registration)/i,
      /food\s*license/i,
      /company\s*registration/i,
      /compliance\s*lead/i
    ]
  }
];

const BASIC_REQUEST_KEYS = new Set(
  [
    'id',
    'orderid',
    'order_id',
    'docketid',
    'docket_id',
    'referencecode',
    'reference_code',
    'category',
    'subcategory',
    'sub_category',
    'legalgroup',
    'legal_group',
    'submissionkind',
    'submission_kind',
    'submissiontype',
    'submission_type',
    'submissionmode',
    'submission_mode',
    'requesttype',
    'request_type',
    'entrytype',
    'entry_type',
    'leadmode',
    'formmode',
    'mode',
    'type',
    'isrequest',
    'is_request',
    'isrequestonly',
    'is_request_only',
    'quickrequest',
    'quick_request',
    'callbackrequest',
    'isfullform',
    'formtype',
    'form_type',
    'formname',
    'form_name',
    'doctype',
    'doc_type',
    'documenttype',
    'document_type',
    'documenttitle',
    'document_title',
    'documentname',
    'document_name',
    'servicename',
    'service_name',
    'servicetitle',
    'service_title',
    'servicetype',
    'service_type',
    'title',
    'selectedform',
    'selectedservice',
    'selectedagreement',
    'agreementname',
    'affidavitname',
    'clientname',
    'client_name',
    'customername',
    'customer_name',
    'applicantname',
    'applicant_name',
    'fullname',
    'full_name',
    'fulllegalname',
    'name',
    'firstparty',
    'first_party',
    'clientphone',
    'client_phone',
    'phone',
    'phonenumber',
    'mobile',
    'mobilenumber',
    'mobile_number',
    'contact',
    'contactnumber',
    'contact_number',
    'whatsapp',
    'whatsappnumber',
    'clientemail',
    'client_email',
    'email',
    'emailaddress',
    'email_address',
    'address',
    'fulladdress',
    'full_address',
    'residentialaddress',
    'city',
    'state',
    'pincode',
    'pin',
    'notes',
    'note',
    'message',
    'remarks',
    'comment',
    'comments',
    'description',
    'source',
    'status',
    'createdat',
    'created_at',
    'updatedat',
    'updated_at',
    'receivedat',
    'timestamp',
    'stampdutyvalue',
    'stampdutyamount',
    'stamp_duty_value',
    'hmacverified',
    'signatureverified',
    'isdecrypted',
    'signature',
    'hmac',
    'hmacsignature',
    'encryptedpayload',
    'rawpayload',
    'originalreceivedpayload',
    'legaldata',
    'registrationdata',
    'stampdata',
    'consentproof',
    'consent_proof',
    'proofdata',
    'proof',
    'photourl',
    'mediaurls',
    'uploadedfiles',
    'esignstatus'
  ]
);

function normKey(k) {
  return String(k || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function isFilledVal(val) {
  if (val === undefined || val === null) return false;
  if (typeof val === 'boolean') return true;
  if (typeof val === 'number') return !Number.isNaN(val);
  if (typeof val === 'string') {
    const t = val.trim();
    if (!t) return false;
    return !/^(client|customer|n\/a|na|unknown|none|null|undefined|not provided|not filled|nil|-+|_+)$/i.test(t);
  }
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') return Object.values(val).some(isFilledVal);
  return false;
}

export function normalizeRegistrationSubCategory(rawSub, textHint = '') {
  const clean = String(rawSub || '').trim().toLowerCase();
  if (clean) {
    if (clean === 'all_states' || clean === 'registrations' || clean === 'registration' || clean === 'licenses') {
      return 'all_states';
    }
    if (clean === 'filing_notices' || clean === 'filing' || clean === 'notices' || clean === 'filings_notices') {
      return 'filing_notices';
    }
    if (clean === 'insurance_registration' || clean === 'insurance' || clean === 'vehicle_insurance') {
      return 'insurance_registration';
    }
    if (clean === 'bank_loans' || clean === 'bank' || clean === 'loans' || clean === 'banking') {
      return 'bank_loans';
    }
    if (clean === 'website' || clean === 'web' || clean === 'design' || clean === 'branding') {
      return 'website';
    }
  }

  const hint = String(textHint || '').trim();
  if (hint) {
    for (const rule of REGISTRATION_SUBCATEGORY_RULES) {
      if (rule.patterns.some((re) => re.test(hint))) {
        return rule.subCategory;
      }
    }
  }
  return undefined;
}

export function classifyOrderCategoryAndSubCategory(source = {}) {
  const raw = source?.rawPayload || {};
  const orig = raw?.originalReceivedPayload || {};

  const combinedTitleText = [
    source.formName,
    source.docType,
    source.documentTitle,
    source.serviceName,
    source.serviceTitle,
    source.formType,
    source.documentType,
    source.legalData?.documentTitle,
    source.legalData?.documentType,
    source.registrationData?.serviceTitle,
    source.registrationData?.serviceType,
    raw.formName,
    raw.docType,
    raw.documentTitle,
    raw.serviceName,
    raw.serviceTitle,
    orig.formName,
    orig.serviceName
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(' | ');

  const explicitCategory = String(
    source.category || raw.category || orig.category || ''
  )
    .trim()
    .toLowerCase();

  const matchesLegalTitle = LEGAL_TITLE_PATTERNS.some((re) => re.test(combinedTitleText));
  const matchedRegSub = normalizeRegistrationSubCategory(
    source.subCategory || raw.subCategory || orig.subCategory,
    combinedTitleText
  );

  const hasExplicitRegKeyword = REGISTRATION_SUBCATEGORY_RULES.some((rule) =>
    rule.patterns.some((re) => re.test(combinedTitleText))
  );

  let category = 'legal';
  if (explicitCategory === 'registration' || explicitCategory === 'compliance') {
    category = 'registration';
  } else if (matchesLegalTitle) {
    category = 'legal';
  } else if (hasExplicitRegKeyword || (source.registrationData && !source.legalData)) {
    category = 'registration';
  } else if (explicitCategory === 'legal') {
    category = 'legal';
  }

  let subCategory =
    source.subCategory || raw.subCategory || orig.subCategory || undefined;
  if (category === 'registration') {
    subCategory = matchedRegSub || normalizeRegistrationSubCategory(subCategory, combinedTitleText) || 'all_states';
  }

  return {
    category,
    subCategory
  };
}

function collectExtraFieldEntries(obj, outMap) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
  for (const [k, v] of Object.entries(obj)) {
    const nk = normKey(k);
    if (!nk || BASIC_REQUEST_KEYS.has(nk)) continue;
    if (isFilledVal(v)) {
      outMap.set(nk, v);
    }
  }
}

export function classifySubmissionKind(order = {}) {
  const raw = order?.rawPayload || {};
  const orig = raw?.originalReceivedPayload || {};

  // 1. Check explicit flags sent from Website 1 or stored on order
  const explicitStrings = [
    order.submissionKind,
    order.submissionType,
    order.submissionMode,
    order.requestType,
    order.entryType,
    order.leadMode,
    order.formMode,
    raw.submissionKind,
    raw.submissionType,
    raw.submissionMode,
    raw.requestType,
    raw.entryType,
    raw.leadMode,
    raw.formMode,
    orig.submissionKind,
    orig.submissionType,
    orig.submissionMode,
    orig.requestType,
    orig.entryType
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .map((v) => v.trim().toLowerCase());

  for (const flag of explicitStrings) {
    if (
      /^(request|quick[_\s-]*request|request[_\s-]*only|lead[_\s-]*request|callback|call[_\s-]*back|short[_\s-]*request|simple[_\s-]*request)$/i.test(
        flag
      )
    ) {
      return 'request';
    }
    if (/^(form|full[_\s-]*form|complete[_\s-]*form|normal[_\s-]*form|detailed[_\s-]*form|wizard)$/i.test(flag)) {
      return 'form';
    }
  }

  const boolRequestFlags = [
    order.isRequest,
    order.isRequestOnly,
    order.quickRequest,
    order.callbackRequest,
    raw.isRequest,
    raw.isRequestOnly,
    raw.quickRequest,
    raw.callbackRequest,
    orig.isRequest,
    orig.isRequestOnly,
    orig.quickRequest,
    orig.callbackRequest
  ];
  if (boolRequestFlags.some((b) => b === true)) return 'request';
  if (order.isFullForm === true || raw.isFullForm === true || orig.isFullForm === true) {
    return 'form';
  }

  // 2. Structural evidence of a Full Form submission
  const legalData = order.legalData || {};
  const regData = order.registrationData || {};

  if (order.stampData?.verified) return 'form';
  if (Array.isArray(order.uploadedFiles) && order.uploadedFiles.length > 0) return 'form';
  if (Array.isArray(order.mediaUrls) && order.mediaUrls.length > 0) return 'form';
  if (isFilledVal(order.photoUrl)) return 'form';

  // Full legal clauses, second party, property, affidavit, or witness data
  if (Array.isArray(legalData.clauses) && legalData.clauses.length > 0) return 'form';
  if (legalData.party2 && typeof legalData.party2 === 'object' && isFilledVal(legalData.party2)) return 'form';
  if (legalData.propertyDetails && typeof legalData.propertyDetails === 'object' && isFilledVal(legalData.propertyDetails)) {
    return 'form';
  }
  if (legalData.affidavitDetails && typeof legalData.affidavitDetails === 'object' && isFilledVal(legalData.affidavitDetails)) {
    return 'form';
  }
  if (Array.isArray(legalData.witnesses) && legalData.witnesses.length > 0) return 'form';

  const p1 = legalData.party1 || raw.party1 || {};
  if (
    isFilledVal(p1.relativeName) ||
    isFilledVal(p1.fatherName) ||
    isFilledVal(p1.age) ||
    isFilledVal(p1.pan) ||
    isFilledVal(p1.aadhaarLast4) ||
    isFilledVal(p1.entityType) ||
    isFilledVal(p1.poaHolderName)
  ) {
    return 'form';
  }
  if (isFilledVal(order.stampDutyPaidBy)) return 'form';

  // Full Registration form fields
  if (
    isFilledVal(regData.panNumber) ||
    isFilledVal(regData.aadhaarNumber) ||
    isFilledVal(regData.businessName) ||
    isFilledVal(regData.businessAddress) ||
    isFilledVal(regData.annualTurnover) ||
    isFilledVal(regData.taxYearOrAssessmentYear) ||
    isFilledVal(regData.filingAckNumber) ||
    isFilledVal(regData.bankDetails) ||
    isFilledVal(regData.vehicleDetails) ||
    (Array.isArray(regData.documentChecklist) && regData.documentChecklist.length > 0)
  ) {
    return 'form';
  }

  // Blocks / structuredBlocks / qaDocument rich inspection
  const extraNonBasic = new Map();
  const blocksObj =
    (raw.Blocks && typeof raw.Blocks === 'object' && !Array.isArray(raw.Blocks) ? raw.Blocks : null) ||
    (raw.blocks && typeof raw.blocks === 'object' && !Array.isArray(raw.blocks) ? raw.blocks : null) ||
    (orig.Blocks && typeof orig.Blocks === 'object' && !Array.isArray(orig.Blocks) ? orig.Blocks : null);
  if (blocksObj) {
    for (const blockVal of Object.values(blocksObj)) {
      collectExtraFieldEntries(blockVal, extraNonBasic);
    }
  }

  const structuredList =
    legalData.structuredBlocks || order.structuredBlocks || raw.structuredBlocks || orig.structuredBlocks;
  if (Array.isArray(structuredList)) {
    for (const sec of structuredList) {
      if (!sec || typeof sec !== 'object') continue;
      if (Array.isArray(sec.fields)) {
        for (const f of sec.fields) {
          if (!f || typeof f !== 'object') continue;
          const fk = normKey(f.key || f.name || f.label);
          const fv = f.value ?? f.answer ?? f.text;
          if (fk && !BASIC_REQUEST_KEYS.has(fk) && isFilledVal(fv)) {
            extraNonBasic.set(fk, fv);
          }
        }
      }
      if (Array.isArray(sec.rows)) {
        for (const r of sec.rows) {
          if (!r || typeof r !== 'object') continue;
          const rk = normKey(r.key || r.name || r.label);
          const rv = r.value ?? r.val ?? r.answer;
          if (rk && !BASIC_REQUEST_KEYS.has(rk) && isFilledVal(rv)) {
            extraNonBasic.set(rk, rv);
          }
        }
      }
    }
  }

  const qaSections = raw.qaDocument?.sections || orig.qaDocument?.sections;
  if (Array.isArray(qaSections)) {
    for (const sec of qaSections) {
      if (!sec || typeof sec !== 'object') continue;
      const items = sec.fields || sec.items || sec.questions || [];
      if (Array.isArray(items)) {
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          const ik = normKey(item.key || item.name || item.label || item.question);
          const iv = item.value ?? item.answer ?? item.text;
          if (ik && !BASIC_REQUEST_KEYS.has(ik) && isFilledVal(iv)) {
            extraNonBasic.set(ik, iv);
          }
        }
      }
    }
  }

  for (const container of [
    raw,
    orig,
    raw.formData,
    raw.fields,
    raw.answers,
    raw.details,
    raw.extraFields,
    legalData.extraFields,
    regData.extraFields
  ]) {
    collectExtraFieldEntries(container, extraNonBasic);
  }

  // If 2 or more custom form-specific fields exist beyond identity/contact/address/formName -> Form
  if (extraNonBasic.size >= 2) {
    return 'form';
  }

  return 'request';
}
