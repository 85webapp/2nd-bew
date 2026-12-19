/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Order Category, Sub-Category, and Form vs Request Classifier
 * Shared across Frontend (Vite/TS) and Backend (Express / Vercel API ESM JS)
 */

const LEGAL_TITLE_PATTERNS = [
  /used\s*phones?.*(?:laptop|gadget|gajist|electronic|sales|agreement)/i,
  /old\s*phones?.*(?:laptop|gadget|gajist|electronic|sales|agreement)/i,
  /used\s*electronics?.*(?:gadget|sales|purchase|agreement)/i,
  /(?:phone|mobile).*laptop.*(?:gadget|gajist|electronic|sales|agreement)/i,
  /laptop.*(?:gadget|gajist).*(?:sales|agreement|purchase)/i,
  /(?:gadget|gajist).*sales.*agreement/i,
  /used\s*(?:laptop|mobile|phone|gadget|electronic).*(?:sales|agreement)/i,
  /old\s*(?:laptop|mobile|phone|gadget|gajist|electronic).*(?:sales|agreement)/i,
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
  /sponsor(?:ship)?\s*(?:&|and)\s*promotion/i,
  /influencer\s*collab/i,
  /content\s*right/i,
  /contractor\s*right/i,
  /copyright\s*transfer/i,
  /freelanc/i,
  /client\s*service\s*contract/i,
  /non[\s-]*disclosure/i,
  /\bnda\b/i,
  /video\s*\/?\s*audio\s*release/i,
  /audio\s*\/?\s*video\s*release/i,
  /release\s*form/i,
  /landlord\s*noc/i,
  /noc\s*for\s*(?:gst|business|commercial)/i,
  /11(?:th)?\s*month\s*rent/i,
  /rent(al)?\s*agreement/i,
  /sublease\s*agreement/i,
  /proprietorship\s*declaration/i,
  /founder\s*(?:and|&)\s*co[\s-]*founder/i,
  /vendor\s*(?:and|&)\s*supplier/i,
  /equipment\s*(?:and|&)\s*machinery/i,
  /machinery\s*lease/i,
  /partnership\s*deed/i,
  /job\s*work\s*(?:and|&)\s*manufacturing/i,
  /software\s*(?:and|&)\s*it\s*service/i,
  /website\s*(?:and|&)\s*app\s*terms/i,
  /terms\s*of\s*service\s*(?:and|&)\s*privacy/i,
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
      /gst\s*(return\s*)?filing/i,
      /income\s*tax\s*return\s*filing/i,
      /\bitr\b/i,
      /\bgstr\b/i,
      /\btds\b/i,
      /\btcs\b/i,
      /other\s*filing/i,
      /income\s*tax\s*notice/i,
      /gst\s*notice/i,
      /any\s*other\s*notice/i,
      /notice\s*handling/i,
      /notice\s*reply/i,
      /tax\s*filing/i,
      /return\s*filing/i,
      /roc\s*filing/i,
      /annual\s*return/i,
      /tax\s*audit/i,
      /\baudit\b/i,
      /\baccounting\b/i,
      /\bbookkeeping\b/i,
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
      /business\s*loan/i,
      /\bpmegp\b/i,
      /\bcgtmse\b/i,
      /project\s*report/i,
      /\bcma\s*data\b/i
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
      /banner\s*design/i,
      /digital\s*branding/i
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
      /\bpvt\s*ltd\b/i,
      /one\s*person\s*company/i,
      /\bopc\s*registration/i,
      /section\s*8\s*(company)?/i,
      /trademark\s*(certificate|registration)/i,
      /\btrademark\b/i,
      /fssai\s*(food)?\s*(license|registration)/i,
      /food\s*license/i,
      /shop\s*(and|&)?\s*establishment/i,
      /\bgumasta\b/i,
      /import\s*export\s*code/i,
      /\biec\s*(code|registration)?\b/i,
      /\biso\s*(cert|registration|9001)?\b/i,
      /digital\s*signature|\bdsc\b/i,
      /\b(epfo|pf|esic|esi)\s*(registration)?\b/i,
      /\bstartup\s*india\b/i,
      /\bgem\s*registration\b/i,
      /trade\s*license/i,
      /labour\s*license/i,
      /drug\s*license/i,
      /\brera\s*registration\b/i,
      /\b(12a|80g)\s*(registration)?\b/i,
      /(ngo|trust|society)\s*registration/i,
      /company\s*registration/i,
      /compliance\s*lead/i,
      /\bregistration\b/i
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
    'maincategory',
    'main_category',
    'categorylabel',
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
    'submissionoverview',
    'submission_overview',
    'showstatus',
    'show_status',
    'showstatusbox',
    'show_status_box',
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
    'callback_request',
    'callbacktype',
    'callbacktime',
    'preferredtime',
    'preferredslot',
    'timeslot',
    'calltype',
    'urgency',
    'is1hourcall',
    'isfullform',
    'formtype',
    'form_type',
    'formname',
    'form_name',
    'doctype',
    'doc_type',
    'doctitle',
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
    'service',
    'serviceneeded',
    'title',
    'subject',
    'topic',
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
    'firstpartyname',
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
    'district',
    'state',
    'customstate',
    'pincode',
    'pin',
    'notes',
    'note',
    'message',
    'remarks',
    'comment',
    'comments',
    'description',
    'relatedquestion',
    'relatedanswer',
    'totalprice',
    'deliverytype',
    'delivery_type',
    'sections',
    'availablesubcategories',
    'availablecategories',
    'requestsource',
    'pageurl',
    'submittedat',
    'submitteddate',
    'submittedtime',
    'submittedtimestampiso',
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
    'esignstatus',
    'utmsource',
    'utmmedium',
    'utmcampaign',
    'utmterm',
    'utmcontent',
    'referrer',
    'useragent',
    'ip',
    'ipaddress',
    'device',
    'platform',
    'appversion',
    'language',
    'preferredlanguage',
    'callmeback',
    'is1hourrequest',
    'requestcallback',
    'callbackslot',
    'query',
    'requirement',
    'requirements',
    'enquiry',
    'inquiry',
    'servicecategory',
    'categoryname',
    'subcategoryname',
    'leadid',
    'sessionid',
    'draftreferenceid',
    'consentid',
    'noticeversion',
    'actionevent',
    'clienttimestamp',
    'servertimestamputc',
    'servertimestampist',
    'recordhash',
    'allaccepted',
    'checkbox1',
    'checkbox2',
    'checkbox3',
    'checkbox4',
    'checkbox5',
    'availableoptions'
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
    if (clean === 'filing_notices' || clean === 'filing' || clean === 'notices' || clean === 'filings_notices' || clean === 'filings & notices' || clean === 'filings') {
      return 'filing_notices';
    }
    if (clean === 'insurance_registration' || clean === 'insurance' || clean === 'vehicle_insurance' || clean === 'vehicle insurance') {
      return 'insurance_registration';
    }
    if (clean === 'bank_loans' || clean === 'bank' || clean === 'loans' || clean === 'banking' || clean === 'bank & loans') {
      return 'bank_loans';
    }
    if (clean === 'website' || clean === 'web' || clean === 'design' || clean === 'branding' || clean === 'website & design') {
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

const EXPLICIT_REG_CATEGORY_RE =
  /^(registrations?(?:\s*(?:&|and)\s*compliance(?:\s*lead)?)?|compliance(?:\s*lead)?|filings?(?:\s*(?:&|and)\s*notices?)?|notices?|vehicle\s*insurance|insurance|bank\s*(?:&|and)\s*loans?|website(?:\s*(?:&|and)\s*(?:design|branding))?|tax(?:\s*filings?)?|licenses?)$/i;
const EXPLICIT_LEGAL_CATEGORY_RE =
  /^(legal|agreements?(?:\s*(?:&|and)\s*affidavits?)?|affidavits?(?:\s*(?:&|and)\s*legal\s*formats?)?|rent\s*(?:&|and)\s*property|personal\s*(?:&|and)\s*student|student\s*affidavits?|business\s*agreements?|creator\s*(?:&|and)\s*digital|noc)$/i;

export function classifyOrderCategoryAndSubCategory(source = {}) {
  const raw = source?.rawPayload || {};
  const orig = raw?.originalReceivedPayload || {};
  const rawFormData = raw?.formData || orig?.formData || {};
  const overview = source?.submissionOverview || raw?.submissionOverview || orig?.submissionOverview || {};

  const titleCandidates = [
    source.formName,
    source.docType,
    source.documentTitle,
    source.docTitle,
    source.serviceName,
    source.serviceTitle,
    source.service,
    source.formType,
    source.documentType,
    source.selectedForm,
    source.selectedService,
    source.selectedAgreement,
    source.agreementName,
    source.subCategory,
    source.subject,
    source.topic,
    source.legalData?.documentTitle,
    source.legalData?.documentType,
    source.registrationData?.serviceTitle,
    source.registrationData?.serviceType,
    raw.formName,
    raw.docType,
    raw.documentTitle,
    raw.docTitle,
    raw.serviceName,
    raw.serviceTitle,
    raw.service,
    raw.selectedForm,
    raw.selectedService,
    raw.selectedAgreement,
    raw.agreementName,
    raw.subCategory,
    raw.subject,
    raw.topic,
    rawFormData.formName,
    rawFormData.docType,
    rawFormData.documentTitle,
    rawFormData.serviceName,
    rawFormData.serviceTitle,
    rawFormData.service,
    rawFormData.selectedForm,
    rawFormData.selectedService,
    rawFormData.selectedAgreement,
    overview.documentTitle,
    overview.subCategory,
    orig.formName,
    orig.docType,
    orig.documentTitle,
    orig.serviceName,
    orig.serviceTitle,
    orig.service,
    orig.selectedForm,
    orig.selectedService,
    orig.subCategory
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .map((v) =>
      v
        .replace(/\(\s*1[\s-]*hour(?:s|e)?\s*(?:call|callback|call\s*back|request)\s*\)/gi, '')
        .replace(/\(\s*quick\s*request\s*\)/gi, '')
        .trim()
    )
    .filter(Boolean);

  const combinedTitleText = titleCandidates.join(' | ');

  const requestTypeText = [
    source.requestType,
    raw.requestType,
    orig.requestType,
    overview.requestType
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(' | ');

  const payloadCategoryCandidates = [
    raw.mainCategory,
    raw.category,
    raw.categoryLabel,
    overview.mainCategory,
    orig.mainCategory,
    orig.category,
    source.mainCategory,
    source.categoryLabel,
    source.category
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .map((v) => v.trim());

  const showStatusVal = extractShowStatus(source);
  const showStatusIsReg = /registration|compliance\s*lead/i.test(showStatusVal);

  const hasExplicitRegCategory =
    payloadCategoryCandidates.some((c) => EXPLICIT_REG_CATEGORY_RE.test(c)) || showStatusIsReg;
  const hasExplicitLegalCategory = payloadCategoryCandidates.some((c) => EXPLICIT_LEGAL_CATEGORY_RE.test(c));

  const requestTypeIsReg =
    /\(\s*registration\s*\)/i.test(requestTypeText) ||
    /\b(registration|insurance|tax\s*\/\s*compliance|notice\s*handling|bank\s*loan|website\s*&\s*digital)\s*request\b/i.test(
      requestTypeText
    );
  const requestTypeIsLegal =
    /\(\s*agreement\s*\/?\s*affidavit\s*\)/i.test(requestTypeText) ||
    /\(\s*legal\s*\)/i.test(requestTypeText) ||
    /\b(affidavit|legal\s*agreement|rent\s*\/\s*lease|commercial\s*noc|noc)\s*request\b/i.test(requestTypeText);

  const matchesLegalTitle = LEGAL_TITLE_PATTERNS.some((re) => re.test(combinedTitleText));
  const matchedRegSub = normalizeRegistrationSubCategory(
    source.subCategory || raw.subCategory || orig.subCategory,
    `${combinedTitleText} | ${payloadCategoryCandidates.join(' | ')}`
  );

  const hasExplicitRegKeyword = REGISTRATION_SUBCATEGORY_RULES.some((rule) =>
    rule.patterns.some((re) => re.test(combinedTitleText))
  );

  let category = 'legal';
  if (matchesLegalTitle && !requestTypeIsReg) {
    category = 'legal';
  } else if (
    requestTypeIsReg ||
    hasExplicitRegCategory ||
    hasExplicitRegKeyword ||
    (source.registrationData && !source.legalData)
  ) {
    category = 'registration';
  } else if (requestTypeIsLegal || hasExplicitLegalCategory || source.legalData) {
    category = 'legal';
  }

  let subCategory =
    source.subCategory || raw.subCategory || orig.subCategory || undefined;
  if (category === 'registration') {
    subCategory =
      matchedRegSub ||
      normalizeRegistrationSubCategory(subCategory, `${combinedTitleText} | ${payloadCategoryCandidates.join(' | ')}`) ||
      'all_states';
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

const CALLBACK_TEXT_RE =
  /1[\s-]*hour(?:s|e)?\s*(?:call|callback|call\s*back|request)|\b(?:1[\s-]*hr|one[\s-]*hour)\s*(?:call|callback|request)|\bquick[\s-]*callback\b|\bcallback[\s-]*request\b/i;

const EXACT_REQUEST_FLAG_RE =
  /^(request|quick[_\s-]*request|request[_\s-]*only|lead[_\s-]*request|callback|call[_\s-]*back|short[_\s-]*request|simple[_\s-]*request)$/i;

const EXACT_FORM_FLAG_RE =
  /^(form|full[_\s-]*form|complete[_\s-]*form|normal[_\s-]*form|detailed[_\s-]*form|wizard)$/i;

function isCallbackRequestLike(order, raw, orig) {
  const overview = order.submissionOverview || raw.submissionOverview || orig.submissionOverview || {};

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
  if (boolRequestFlags.some((b) => b === true)) return true;

  const flagStrings = [
    order.submissionType,
    order.submissionMode,
    order.requestType,
    order.entryType,
    order.leadMode,
    order.formMode,
    order.deliveryType,
    raw.submissionType,
    raw.submissionMode,
    raw.requestType,
    raw.entryType,
    raw.leadMode,
    raw.formMode,
    raw.deliveryType,
    raw.totalPrice,
    orig.submissionType,
    orig.submissionMode,
    orig.requestType,
    orig.entryType,
    orig.deliveryType,
    orig.totalPrice,
    overview.requestType,
    order.formName,
    raw.formName,
    orig.formName
  ].filter((v) => typeof v === 'string' && v.trim());

  for (const s of flagStrings) {
    if (CALLBACK_TEXT_RE.test(s) || EXACT_REQUEST_FLAG_RE.test(s.trim())) {
      return true;
    }
  }

  const rawSections = raw.sections || orig.sections;
  if (Array.isArray(rawSections) && rawSections.length === 1) {
    const secTitle = String(rawSections[0]?.sectionTitle || rawSections[0]?.title || '');
    if (CALLBACK_TEXT_RE.test(secTitle)) {
      return true;
    }
  }

  return false;
}

const RENT_AGREEMENT_FORCE_FORM_RE = /11(?:th)?\s*month\s*rent|rent(?:al)?\s*agreement/i;

function isShowStatusKey(key) {
  const nk = normKey(key);
  return nk === 'showstatus' || nk === 'showstatusbox';
}

function cleanShowStatusValue(val) {
  if (typeof val === 'string') {
    const t = val.trim();
    if (!t || /^(n\/a|na|none|null|undefined|-+|_+)$/i.test(t)) return '';
    return t;
  }
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const inner = val.value ?? val.answer ?? val.text ?? val.status ?? val.label;
    if (typeof inner === 'string') return cleanShowStatusValue(inner);
  }
  return '';
}

function extractShowStatusFromContainer(node, depth = 0) {
  if (!node || depth > 2) return '';
  if (typeof node === 'string') return '';

  if (Array.isArray(node)) {
    for (const item of node) {
      if (!item || typeof item !== 'object') continue;
      const itemKey = item.key ?? item.name ?? item.label ?? item.question ?? item.field ?? item.title ?? item.heading;
      if (isShowStatusKey(itemKey)) {
        const directVal = cleanShowStatusValue(item.value ?? item.answer ?? item.text ?? item.status ?? item.content);
        if (directVal) return directVal;
      }
      const nestedVal = extractShowStatusFromContainer(item, depth + 1);
      if (nestedVal) return nestedVal;
    }
    return '';
  }

  if (typeof node === 'object') {
    // Direct key lookup first
    for (const [k, v] of Object.entries(node)) {
      if (isShowStatusKey(k)) {
        const directVal = cleanShowStatusValue(v);
        if (directVal) return directVal;
      }
    }
    // Check descriptive pair shape { key/label/question: 'Show Status', value/answer/text: '...' }
    const selfKey = node.key ?? node.name ?? node.label ?? node.question ?? node.field ?? node.title ?? node.heading;
    if (isShowStatusKey(selfKey)) {
      const directVal = cleanShowStatusValue(node.value ?? node.answer ?? node.text ?? node.status ?? node.content);
      if (directVal) return directVal;
    }
    // Inspect common item arrays within a section / overview / box
    for (const listKey of ['items', 'fields', 'rows', 'questions', 'entries']) {
      if (Array.isArray(node[listKey])) {
        const listVal = extractShowStatusFromContainer(node[listKey], depth + 1);
        if (listVal) return listVal;
      }
    }
  }
  return '';
}

/**
 * Extracts the internal `showStatus` routing marker sent by Website 1 across:
 * - top-level (`order`, `rawPayload`, `originalReceivedPayload`)
 * - `submissionOverview`
 * - `legalData`
 * - `Main Document` first section / block (and first section of `sections` / `qaDocument.sections`)
 */
export function extractShowStatus(source = {}) {
  if (!source || typeof source !== 'object') return '';
  const raw = source?.rawPayload && typeof source.rawPayload === 'object' ? source.rawPayload : {};
  const orig = raw?.originalReceivedPayload && typeof raw.originalReceivedPayload === 'object'
    ? raw.originalReceivedPayload
    : (source?.originalReceivedPayload && typeof source.originalReceivedPayload === 'object' ? source.originalReceivedPayload : {});

  const directSources = [source, raw, orig];

  // 1. Top-level direct properties
  for (const obj of directSources) {
    for (const [k, v] of Object.entries(obj)) {
      if (isShowStatusKey(k)) {
        const found = cleanShowStatusValue(v);
        if (found) return found;
      }
    }
  }

  // 2. submissionOverview & legalData
  for (const obj of directSources) {
    const overview = obj.submissionOverview || obj.submission_overview;
    if (overview) {
      const found = extractShowStatusFromContainer(overview);
      if (found) return found;
    }
    const legal = obj.legalData || obj.legal_data;
    if (legal) {
      const found = extractShowStatusFromContainer(legal);
      if (found) return found;
    }
  }

  // 3. Main Document first section / block
  for (const obj of directSources) {
    const docSections = obj.documentSections;
    const mainDoc =
      docSections?.['Main Document'] ||
      docSections?.mainDocument ||
      docSections?.['main document'] ||
      obj.mainDocument ||
      obj['Main Document'];
    if (mainDoc && typeof mainDoc === 'object') {
      const directMain = extractShowStatusFromContainer(mainDoc);
      if (directMain) return directMain;

      const firstCandidates = [
        Array.isArray(mainDoc.sections) ? mainDoc.sections[0] : null,
        Array.isArray(mainDoc.pages) ? mainDoc.pages[0] : null,
        Array.isArray(mainDoc.structuredBlocks) ? mainDoc.structuredBlocks[0] : null,
        mainDoc.Blocks && typeof mainDoc.Blocks === 'object' ? Object.values(mainDoc.Blocks)[0] : null,
        mainDoc.blocks && typeof mainDoc.blocks === 'object' ? Object.values(mainDoc.blocks)[0] : null
      ].filter(Boolean);
      for (const first of firstCandidates) {
        const found = extractShowStatusFromContainer(first);
        if (found) return found;
      }
    }

    const firstSectionCandidates = [
      Array.isArray(obj.sections) ? obj.sections[0] : null,
      Array.isArray(obj.qaDocument?.sections) ? obj.qaDocument.sections[0] : null,
      Array.isArray(obj.structuredBlocks) ? obj.structuredBlocks[0] : null,
      obj.Blocks && typeof obj.Blocks === 'object' ? Object.values(obj.Blocks)[0] : null,
      obj.blocks && typeof obj.blocks === 'object' ? Object.values(obj.blocks)[0] : null
    ].filter(Boolean);
    for (const first of firstSectionCandidates) {
      const found = extractShowStatusFromContainer(first);
      if (found) return found;
    }
  }

  return '';
}

export function classifySubmissionKind(order = {}) {
  const raw = order?.rawPayload || {};
  const orig = raw?.originalReceivedPayload || {};
  const overview = order.submissionOverview || raw.submissionOverview || orig.submissionOverview || {};

  const legalData = order.legalData || {};
  const regData = order.registrationData || {};

  const submissionTitleText = [
    order.formName,
    order.docType,
    order.documentType,
    order.documentTitle,
    order.serviceName,
    order.serviceTitle,
    order.selectedForm,
    order.selectedAgreement,
    order.agreementName,
    order.title,
    legalData.documentTitle,
    legalData.documentType,
    overview.documentTitle,
    overview.subCategory,
    raw.formName,
    raw.docType,
    raw.documentType,
    raw.documentTitle,
    raw.serviceName,
    raw.serviceTitle,
    raw.selectedForm,
    raw.selectedAgreement,
    raw.agreementName,
    raw.title,
    orig.formName,
    orig.docType,
    orig.documentType,
    orig.documentTitle,
    orig.serviceName,
    orig.selectedForm
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(' ');

  // Priority 0: 11th Month Rent Agreement / Rent Agreement ALWAYS routes to Forms
  if (RENT_AGREEMENT_FORCE_FORM_RE.test(submissionTitleText)) {
    return 'form';
  }

  // Priority 1: Explicit internal `showStatus` sent by Website 1
  const showStatusVal = extractShowStatus(order);
  if (showStatusVal) {
    if (/1[\s-]*hour|callback|call\s*back|quick[\s-]*request|^request$/i.test(showStatusVal)) {
      return 'request';
    }
    if (/^form$|full[\s-]*form|complete[\s-]*form|detailed[\s-]*form/i.test(showStatusVal)) {
      return 'form';
    }
  }

  // Structural evidence of a Full Form submission ("data jada = form")
  const hasFullFormExplicitFlag =
    order.isFullForm === true ||
    raw.isFullForm === true ||
    orig.isFullForm === true ||
    [
      order.submissionType,
      order.submissionMode,
      order.entryType,
      order.leadMode,
      order.formMode,
      raw.submissionType,
      raw.submissionMode,
      raw.entryType,
      raw.leadMode,
      raw.formMode,
      orig.submissionType,
      orig.submissionMode,
      orig.entryType
    ].some((v) => typeof v === 'string' && EXACT_FORM_FLAG_RE.test(v.trim()));

  const hasNonEmptyTermsOrChecklist = (node) => {
    if (!node || typeof node !== 'object') return false;
    const termKeys = [
      'termsResponses',
      'termsAndConditions',
      'checkboxResponses',
      'declarationResponses',
      'acceptedTerms',
      'termsAndDeclarations',
      'declarations',
      'checkboxes',
      'amenities',
      'fixtures',
      'selectedCheckboxes',
      'selectedOptions',
      'checkedItems',
      'tickedBoxes'
    ];
    for (const tk of termKeys) {
      const val = node[tk];
      if (Array.isArray(val) && val.length > 0) return true;
      if (val && typeof val === 'object' && Object.keys(val).length > 0) return true;
      if (typeof val === 'string' && val.trim().length > 10) return true;
    }
    return false;
  };

  const mainDocContainer =
    raw.documentSections?.['Main Document'] ||
    orig.documentSections?.['Main Document'] ||
    {};

  const hasTermsOrDeclarations = [
    order,
    raw,
    orig,
    legalData,
    raw.formData,
    raw.fields,
    raw.answers,
    orig.formData,
    mainDocContainer
  ].some(hasNonEmptyTermsOrChecklist);

  const pagesArr =
    (Array.isArray(raw.pages) && raw.pages) ||
    (Array.isArray(raw.formPages) && raw.formPages) ||
    (Array.isArray(orig.pages) && orig.pages) ||
    (Array.isArray(orig.formPages) && orig.formPages) ||
    [];
  const nonMetaSectionsCount = (list) => {
    if (!Array.isArray(list)) return 0;
    return list.filter((s) => {
      if (!s || typeof s !== 'object') return false;
      const t = String(s.sectionTitle || s.title || s.name || s.pageTitle || '').toLowerCase();
      if (/submission\s*overview|consent|proof|available\s*options|1[\s-]*hour.*(?:call|request)/i.test(t)) return false;
      const items = s.fields || s.items || s.questions || s.rows || [];
      return Array.isArray(items) ? items.some((it) => isFilledVal(it?.value ?? it?.answer ?? it?.text ?? it)) : isFilledVal(s);
    }).length;
  };

  const qaSecCount = nonMetaSectionsCount(raw.qaDocument?.sections || orig.qaDocument?.sections);
  const rawSecCount = nonMetaSectionsCount(raw.sections || orig.sections);
  const rawBlocksObj =
    (raw.Blocks && typeof raw.Blocks === 'object' && !Array.isArray(raw.Blocks) ? raw.Blocks : null) ||
    (raw.blocks && typeof raw.blocks === 'object' && !Array.isArray(raw.blocks) ? raw.blocks : null) ||
    (orig.Blocks && typeof orig.Blocks === 'object' && !Array.isArray(orig.Blocks) ? orig.Blocks : null);
  const nonMetaBlockCount = rawBlocksObj
    ? Object.entries(rawBlocksObj).filter(([bk, bv]) => {
        if (/proof|consent|overview|available/i.test(bk)) return false;
        return isFilledVal(bv);
      }).length
    : 0;
  const hasMultiPageStructure = pagesArr.length >= 2 || qaSecCount >= 2 || rawSecCount >= 2 || nonMetaBlockCount >= 2;

  const p1 = legalData.party1 || raw.party1 || {};
  const p2 = legalData.party2 || raw.party2 || {};
  const hasSecondPartyFields = Boolean(
    (p2 && typeof p2 === 'object' && isFilledVal(p2)) ||
      isFilledVal(raw.buyerName || raw.buyerFullName || raw.purchaserName || raw.secondPartyName || raw.secondParty || raw.tenantName || raw.lesseeName || orig.buyerName || orig.secondPartyName)
  );

  const isGadgetSalesAgreementTitle =
    /used\s*phones?.*(?:laptop|gadget|gajist|electronic|sales|agreement)|old\s*phones?.*(?:laptop|gadget|gajist|electronic|sales|agreement)|used\s*electronics?.*(?:gadget|sales|purchase|agreement)|(?:phone|mobile).*laptop.*(?:gadget|gajist|electronic|sales|agreement)|(?:gadget|gajist).*sales.*agreement/i.test(
      submissionTitleText
    );

  const hasRichLegalFormData = Boolean(
    hasTermsOrDeclarations ||
      hasMultiPageStructure ||
      hasSecondPartyFields ||
      order.stampData?.verified ||
      (Array.isArray(order.uploadedFiles) && order.uploadedFiles.length > 0) ||
      (Array.isArray(order.mediaUrls) && order.mediaUrls.length > 0) ||
      isFilledVal(order.photoUrl) ||
      (Array.isArray(legalData.clauses) && legalData.clauses.length > 0) ||
      (legalData.propertyDetails && typeof legalData.propertyDetails === 'object' && isFilledVal(legalData.propertyDetails)) ||
      (legalData.affidavitDetails && typeof legalData.affidavitDetails === 'object' && isFilledVal(legalData.affidavitDetails)) ||
      (Array.isArray(legalData.witnesses) && legalData.witnesses.length > 0) ||
      isFilledVal(p1.relativeName) ||
      isFilledVal(p1.fatherName) ||
      isFilledVal(p1.fatherHusbandName) ||
      isFilledVal(p1.fatherOrHusbandName) ||
      isFilledVal(p1.age) ||
      isFilledVal(p1.dob) ||
      isFilledVal(p1.dateOfBirth) ||
      isFilledVal(p1.pan) ||
      isFilledVal(p1.aadhaarLast4) ||
      isFilledVal(p1.aadhaar) ||
      isFilledVal(p1.entityType) ||
      isFilledVal(p1.poaHolderName) ||
      isFilledVal(raw.fatherName || raw.fatherHusbandName || raw.fatherOrHusbandName || orig.fatherName || orig.fatherHusbandName) ||
      isFilledVal(raw.dob || raw.dateOfBirth || orig.dob || orig.dateOfBirth) ||
      isFilledVal(
        raw.lostDocumentName ||
          raw.oldName ||
          raw.newName ||
          raw.gapDuration ||
          raw.deviceType ||
          raw.gadgetType ||
          raw.deviceBrand ||
          raw.deviceModel ||
          raw.imei ||
          raw.imeiNumber ||
          raw.serialNumber ||
          raw.serialNo ||
          raw.salePrice ||
          raw.sellingPrice ||
          raw.considerationAmount ||
          raw.sellerName ||
          raw.vehicleNumber ||
          raw.brandName ||
          raw.serviceDescription ||
          raw.scopeOfWork ||
          orig.deviceType ||
          orig.deviceBrand ||
          orig.deviceModel ||
          orig.imei ||
          orig.imeiNumber ||
          orig.serialNumber ||
          orig.salePrice ||
          orig.sellingPrice
      ) ||
      isFilledVal(order.stampDutyPaidBy)
  );

  const hasRichRegFormData = Boolean(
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
  );

  const hasStrongFullFormEvidence = hasFullFormExplicitFlag || hasRichLegalFormData || hasRichRegFormData;

  // 1. Explicit 1-Hour Callback / Quick Request takes precedence unless rich full-form data exists
  if (isCallbackRequestLike(order, raw, orig) && !hasStrongFullFormEvidence) {
    return 'request';
  }

  // 1B. Used Phone, Laptop and Gadgets Sales Agreement routes directly into Forms (unless explicit 1-hour callback request)
  if (isGadgetSalesAgreementTitle) {
    return 'form';
  }

  // 2. Undeniable Full Form evidence (Terms & Conditions, multi-page form, Party 2, IDs, clauses, etc.)
  if (hasStrongFullFormEvidence) {
    return 'form';
  }

  // 3. Blocks / structuredBlocks / qaDocument / sections substantive field count ("data jada = form, kam data = request")
  const extraNonBasic = new Map();
  if (rawBlocksObj) {
    for (const [bKey, blockVal] of Object.entries(rawBlocksObj)) {
      if (/proof|consent|available/i.test(bKey)) continue;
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

  const inspectSectionList = (secList) => {
    if (!Array.isArray(secList)) return;
    for (const sec of secList) {
      if (!sec || typeof sec !== 'object') continue;
      const secTitle = String(sec.sectionTitle || sec.title || '');
      if (CALLBACK_TEXT_RE.test(secTitle) || /submission\s*overview|consent|proof|available\s*options/i.test(secTitle)) continue;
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
  };

  inspectSectionList(raw.qaDocument?.sections || orig.qaDocument?.sections);
  inspectSectionList(raw.sections || orig.sections);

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

  // If substantial custom form-specific fields exist (>= 4 beyond name/phone/email/address/basic inquiry) -> Form
  // Otherwise, lightweight basic data -> Request ("data jada = form, kam data = request")
  if (extraNonBasic.size >= 4) {
    return 'form';
  }

  // 4. Fallback to explicit submissionKind stored on the order (only if not minimal data-less)
  const fallbackKinds = [order.submissionKind, raw.submissionKind, orig.submissionKind];
  for (const fk of fallbackKinds) {
    if (typeof fk === 'string') {
      const clean = fk.trim().toLowerCase();
      if (clean === 'request' || clean === 'form') return clean;
    }
  }

  return 'request';
}
