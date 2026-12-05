import { DocumentClause, LegalOrderData, Order } from '../../types';
import {
  extractCompleteOrderInspection,
  extractNestedOrderContext,
  humanizeFieldName,
  isValueEmpty,
  normalizeKey,
} from '../../utils/formFieldExtractor';
import {
  cleanLegalProseText,
  isBannedNoiseKey,
  isBannedNoiseText,
  isPlatformIndemnityText,
} from '../../utils/legalDocumentHelpers';
import {
  AddressData,
  CustomKeyValueTerm,
  normalizeStateForSelect,
  parseFlatAddressToAddressData,
  UploadedDocumentPayload,
} from './w1Metadata';
import {
  AdditionalFieldItem,
  createDefaultCallbackRequestState,
  createDefaultCommercialNocState,
  createDefaultDocumentWizardState,
  createDefaultGstNocState,
  createDefaultRentLeaseState,
  createDefaultServiceFormState,
  W1CallbackRequestState,
  W1CommercialNocState,
  W1CoOccupant,
  W1CoOwner,
  W1CustomClause,
  W1DocumentWizardState,
  W1FormKind,
  W1FormState,
  W1GstNocState,
  W1RentLeaseState,
  W1ServiceFormState,
  W1WitnessState,
} from './orderFormTypes';
import { DEFAULT_COMPANY_ENTITY_DETAILS } from './CompanyEntityFields';
import { DEFAULT_AGREEMENT_VALIDITY } from './AgreementValiditySection';
import { DEFAULT_LATE_PAYMENT_FEES } from './LatePaymentFeesSection';
import { createInitialPropertyBoundaries } from './PropertyBoundariesSection';

function isRecord(v: unknown): v is Record<string, any> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function asStr(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return '';
  const s = String(v).trim();
  if (!s || /^not\s*(provided|filled|applicable|available|specified)$/i.test(s) || s === '—') {
    return '';
  }
  return s;
}

function asBool(v: unknown, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const low = v.trim().toLowerCase();
    if (['true', 'yes', '1', 'checked', 'confirmed', 'accepted'].includes(low)) return true;
    if (['false', 'no', '0', 'unchecked'].includes(low)) return false;
  }
  return fallback;
}

function asNumber(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[^0-9.-]/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

function deepMergeDefined<T extends Record<string, any>>(base: T, patch: unknown): T {
  if (!isRecord(patch)) return base;
  const out: Record<string, any> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(base[k]) && Array.isArray(v)) {
      out[k] = v;
    } else if (isRecord(base[k]) && isRecord(v)) {
      out[k] = deepMergeDefined(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function parseDeliveryPreference(rawVal: unknown): 'digital' | 'physical' | 'hybrid' {
  const low = asStr(rawVal).toLowerCase();
  if (low.includes('hybrid') || low.includes('mixed') || low.includes('both') || low.includes('standard')) {
    return 'hybrid';
  }
  if (low.includes('physical') || low.includes('courier') || low.includes('speed post')) {
    return 'physical';
  }
  return 'digital';
}

function parseProcurementMode(rawVal: unknown): 'estamp' | 'physical_upload' {
  const low = asStr(rawVal).toLowerCase();
  if (low.includes('upload') || low.includes('physical') || low.includes('own')) {
    return 'physical_upload';
  }
  return 'estamp';
}

function coerceFilePayload(v: unknown): UploadedDocumentPayload | null {
  if (!v) return null;
  if (isRecord(v) && (v.dataUrl || v.url || v.name || v.fileName)) {
    return {
      fileName: asStr(v.fileName || v.name) || 'Attached Document',
      mimeType: asStr(v.mimeType || v.type) || 'application/octet-stream',
      sizeBytes: typeof v.sizeBytes === 'number' ? v.sizeBytes : typeof v.size === 'number' ? v.size : 0,
      dataUrl: asStr(v.dataUrl || v.url),
    };
  }
  if (typeof v === 'string' && v.trim()) {
    return {
      fileName: v.split('/').pop() || 'Attached Document',
      mimeType: 'application/octet-stream',
      sizeBytes: 0,
      dataUrl: v.trim(),
    };
  }
  return null;
}

interface LookupContext {
  scopes: Record<string, any>[];
  labelMap: Map<string, { label: string; value: any }>;
  consumedLabels: Set<string>;
  getRaw: (...keys: string[]) => any;
  getRawStr: (...keys: string[]) => string;
  getLabel: (...labels: string[]) => string;
  getAny: (keys: string[], labels?: string[]) => string;
  getBoolAny: (keys: string[], labels?: string[], fallback?: boolean) => boolean;
}

function buildLookupContext(order: Order): LookupContext {
  const raw = isRecord(order.rawPayload) ? order.rawPayload : {};
  const mainDocSec = isRecord(raw.documentSections?.['Main Document'])
    ? raw.documentSections['Main Document']
    : {};
  const blocks = isRecord(raw.Blocks)
    ? raw.Blocks
    : isRecord(mainDocSec.Blocks)
    ? mainDocSec.Blocks
    : {};

  const scopes: Record<string, any>[] = [];
  const pushScope = (obj: unknown) => {
    if (isRecord(obj)) scopes.push(obj);
  };

  pushScope(raw);
  pushScope(raw.formData);
  pushScope(raw.fields);
  pushScope(raw.answers);
  pushScope(raw.data);
  pushScope(raw.details);
  pushScope(mainDocSec);
  pushScope(mainDocSec.formData);
  for (const val of Object.values(blocks)) {
    pushScope(val);
  }
  pushScope(order.legalData?.extraFields);
  pushScope(order.registrationData?.extraFields);

  const labelMap = new Map<string, { label: string; value: any }>();
  const addLabelEntry = (label: string, val: unknown) => {
    if (!label || isValueEmpty(val) && typeof val !== 'boolean') return;
    const norm = normalizeKey(label);
    if (!norm) return;
    if (!labelMap.has(norm)) {
      labelMap.set(norm, { label, value: val });
    }
  };

  const scanSectionsArray = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const sec of arr) {
      if (!isRecord(sec)) continue;
      if (Array.isArray(sec.fields)) {
        for (const f of sec.fields) {
          if (!isRecord(f)) continue;
          const lbl = asStr(f.fieldLabel || f.label || f.name || f.key);
          const v = f.fieldValue !== undefined ? f.fieldValue : f.value;
          addLabelEntry(lbl, v);
        }
      }
    }
  };

  scanSectionsArray(raw.sections);
  scanSectionsArray(raw.Sections);
  scanSectionsArray(mainDocSec.sections);
  scanSectionsArray(mainDocSec.Sections);

  const nested = extractNestedOrderContext(order);
  for (const item of nested.allCleanFields) {
    addLabelEntry(item.label || item.key, item.value);
    addLabelEntry(item.key, item.value);
  }

  const inspection = extractCompleteOrderInspection(order);
  for (const sec of inspection.sections) {
    for (const f of sec.fields) {
      if (!f.isEmpty) {
        addLabelEntry(f.label, f.value);
        addLabelEntry(f.key, f.value);
      }
    }
  }

  const consumedLabels = new Set<string>();

  const getRaw = (...keys: string[]): any => {
    for (const k of keys) {
      for (const scope of scopes) {
        if (scope[k] !== undefined && scope[k] !== null && scope[k] !== '') {
          return scope[k];
        }
      }
    }
    return undefined;
  };

  const getRawStr = (...keys: string[]): string => {
    for (const k of keys) {
      const v = getRaw(k);
      const s = asStr(v);
      if (s) {
        consumedLabels.add(normalizeKey(k));
        return s;
      }
    }
    return '';
  };

  const getLabel = (...labels: string[]): string => {
    for (const lbl of labels) {
      const norm = normalizeKey(lbl);
      const hit = labelMap.get(norm);
      if (hit) {
        const s = asStr(hit.value);
        if (s) {
          consumedLabels.add(norm);
          return s;
        }
      }
    }
    return '';
  };

  const getAny = (keys: string[], labels: string[] = []): string => {
    const direct = getRawStr(...keys);
    if (direct) {
      for (const l of labels) consumedLabels.add(normalizeKey(l));
      return direct;
    }
    const viaLabel = getLabel(...labels, ...keys);
    return viaLabel;
  };

  const getBoolAny = (
    keys: string[],
    labels: string[] = [],
    fallback = false
  ): boolean => {
    const direct = getRaw(...keys);
    if (direct !== undefined) {
      for (const k of keys) consumedLabels.add(normalizeKey(k));
      for (const l of labels) consumedLabels.add(normalizeKey(l));
      return asBool(direct, fallback);
    }
    for (const lbl of [...labels, ...keys]) {
      const norm = normalizeKey(lbl);
      const hit = labelMap.get(norm);
      if (hit) {
        consumedLabels.add(norm);
        return asBool(hit.value, fallback);
      }
    }
    return fallback;
  };

  return {
    scopes,
    labelMap,
    consumedLabels,
    getRaw,
    getRawStr,
    getLabel,
    getAny,
    getBoolAny,
  };
}

function classifyOrderKind(order: Order, ctx: LookupContext): W1FormKind {
  const formType = asStr(order.formType).toLowerCase();
  const formName = asStr(order.formName).toLowerCase();
  const rawType = ctx.getRawStr('wizardType', 'formType', 'serviceType', 'requestType').toLowerCase();
  const combined = `${formType} ${formName} ${rawType}`;

  if (
    combined.includes('callback') ||
    combined.includes('quick callback') ||
    (ctx.getRawStr('selectedItem') && ctx.getRawStr('district') && !ctx.getRawStr('firstPartyName', 'landlordName'))
  ) {
    return 'callback_request';
  }

  if (combined.includes('gst') && combined.includes('noc')) {
    return 'gst_noc';
  }

  if (
    (combined.includes('commercial') && combined.includes('noc')) ||
    combined.includes('noc_commercial')
  ) {
    return 'commercial_noc';
  }

  if (
    !combined.includes('equipment') &&
    (combined.includes('11th month rent') ||
      combined.includes('11th month rental') ||
      combined.includes('rent agreement') ||
      combined.includes('rent & lease') ||
      combined.includes('residential house / flat lease') ||
      combined.includes('paying guest') ||
      combined.includes('commercial shop / office rent') ||
      combined.includes('commercial lease') ||
      combined.includes('rental_11_months') ||
      combined.includes('rent_lease') ||
      Boolean(ctx.getRaw('leaseTenure', 'monthlyRent', 'furnishingStatus')))
  ) {
    return 'rent_lease';
  }

  if (
    order.category === 'registration' ||
    Boolean(order.registrationData) ||
    combined.includes('insurance') ||
    combined.includes('itr') ||
    combined.includes('gst filing') ||
    combined.includes('gst registration') ||
    combined.includes('udyam') ||
    combined.includes('trademark') ||
    combined.includes('msme') ||
    combined.includes('fssai') ||
    combined.includes('shop act') ||
    combined.includes('income tax') ||
    order.subCategory === 'filing_notices' ||
    order.subCategory === 'insurance_registration' ||
    order.subCategory === 'bank_loans'
  ) {
    return 'service_form';
  }

  return 'document_wizard';
}

function hydrateWitness(
  rawW: any,
  fallbackW: { name?: string; address?: string; phone?: string } | undefined
): W1WitnessState {
  const addr = asStr(rawW?.address || fallbackW?.address);
  return {
    name: asStr(rawW?.name || rawW?.fullName || fallbackW?.name),
    fatherName: asStr(rawW?.fatherName || rawW?.father_name),
    profession: asStr(rawW?.profession || rawW?.occupation),
    email: asStr(rawW?.email),
    isAbove18: asBool(rawW?.isAbove18 ?? rawW?.above18, Boolean(rawW?.name || fallbackW?.name)),
    mobile: asStr(rawW?.mobile || rawW?.phone || fallbackW?.phone),
    address: addr,
    addressDetails: rawW?.addressDetails || (addr ? parseFlatAddressToAddressData(addr) : null),
  };
}

function resolveWitnessesPair(
  order: Order,
  ctx: LookupContext,
  nestedWitnesses: Array<{ name: string; address: string; phone?: string }>
): [W1WitnessState, W1WitnessState] {
  const rawArr = Array.isArray(ctx.getRaw('witnesses'))
    ? ctx.getRaw('witnesses')
    : Array.isArray(order.legalData?.witnesses)
    ? order.legalData.witnesses
    : nestedWitnesses;

  const w1Raw = ctx.getRaw('witness1') || rawArr?.[0];
  const w2Raw = ctx.getRaw('witness2') || rawArr?.[1];

  const w1 = hydrateWitness(w1Raw, nestedWitnesses[0]);
  const w2 = hydrateWitness(w2Raw, nestedWitnesses[1]);

  if (!w1.name) {
    w1.name = ctx.getAny(['witness1Name', 'w1Name'], ['Witness 1 Name', 'Witness 1 Full Name']);
    w1.fatherName = w1.fatherName || ctx.getAny(['witness1FatherName', 'w1FatherName'], ["Witness 1 Father's Name"]);
    w1.mobile = w1.mobile || ctx.getAny(['witness1Mobile', 'w1Mobile'], ['Witness 1 Mobile Number', 'Witness 1 Phone']);
    w1.address = w1.address || ctx.getAny(['witness1Address', 'w1Address'], ['Witness 1 Address']);
  }
  if (!w2.name) {
    w2.name = ctx.getAny(['witness2Name', 'w2Name'], ['Witness 2 Name', 'Witness 2 Full Name']);
    w2.fatherName = w2.fatherName || ctx.getAny(['witness2FatherName', 'w2FatherName'], ["Witness 2 Father's Name"]);
    w2.mobile = w2.mobile || ctx.getAny(['witness2Mobile', 'w2Mobile'], ['Witness 2 Mobile Number', 'Witness 2 Phone']);
    w2.address = w2.address || ctx.getAny(['witness2Address', 'w2Address'], ['Witness 2 Address']);
  }

  return [w1, w2];
}

function hydrateCoOwnersList(rawList: unknown): W1CoOwner[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => isRecord(item) || typeof item === 'string')
    .map((item, idx) =>
      isRecord(item)
        ? {
            id: asStr(item.id) || `co_${idx}`,
            name: asStr(item.name || item.fullName),
            fatherName: asStr(item.fatherName || item.father_name),
            pan: asStr(item.pan),
            mobile: asStr(item.mobile || item.phone),
            address: asStr(item.address),
          }
        : {
            id: `co_${idx}`,
            name: String(item),
            fatherName: '',
            pan: '',
          }
    );
}

function hydrateCustomClausesList(
  rawList: unknown,
  legalClauses?: DocumentClause[]
): W1CustomClause[] {
  if (Array.isArray(rawList) && rawList.length > 0) {
    return rawList.map((c: any, idx: number) => ({
      id: asStr(c?.id) || `clause_${idx}`,
      header: asStr(c?.header || c?.title),
      description: asStr(c?.description || c?.body),
    }));
  }
  if (Array.isArray(legalClauses)) {
    return legalClauses
      .filter((c) => c.isCustom)
      .map((c, idx) => ({
        id: c.id || `clause_${idx}`,
        header: c.title || '',
        description: c.body || '',
      }));
  }
  return [];
}

function collectRemainingAdditionalFields(
  order: Order,
  ctx: LookupContext
): AdditionalFieldItem[] {
  const skipNorms = new Set<string>([
    'id',
    'orderid',
    'referencecode',
    'createdat',
    'updatedat',
    'source',
    'signatureverified',
    'status',
    'category',
    'legalgroup',
    'subcategory',
    'formtype',
    'formname',
    'documenttitle',
    'documenttype',
    'selecteddoctitle',
    'doctitle',
    'selectedstate',
    'state',
    'stampdutyvalue',
    'stampvalue',
    'stampdutyamount',
    'stampdutypaidby',
    'stampcostborneby',
    'stamppapermode',
    'stampprocurementmode',
    'deliverypreference',
    'deliverytype',
    'shippingaddress',
    'shippingpincode',
    'shippingphone',
    'clientname',
    'clientphone',
    'clientemail',
    'sections',
    'steps',
    'blocks',
    'structuredblocks',
    'documentsections',
    'availableoptions',
    'consentproof',
    'proofsummary',
    'proofofdocument',
    'checkboxes',
    'party1',
    'party2',
    'propertydetails',
    'affidavitdetails',
    'witnesses',
    'clauses',
    'uploadedfiles',
    'mediaurls',
    'photourl',
    'encryptedpayload',
  ]);

  const seen = new Set<string>();
  const result: AdditionalFieldItem[] = [];

  const inspection = extractCompleteOrderInspection(order);
  const additionalSec = inspection.sections.find((s) =>
    s.id.includes('additional') || s.id.includes('extra')
  );

  const candidates: Array<{ key: string; label: string; value: any }> = [];
  if (additionalSec) {
    for (const f of additionalSec.fields) {
      if (!f.isEmpty) {
        candidates.push({ key: f.key, label: f.label, value: f.value });
      }
    }
  }

  for (const [normKey, entry] of ctx.labelMap.entries()) {
    if (ctx.consumedLabels.has(normKey) || skipNorms.has(normKey)) continue;
    candidates.push({
      key: entry.label,
      label: entry.label,
      value: entry.value,
    });
  }

  for (const item of candidates) {
    const norm = normalizeKey(item.label || item.key);
    if (!norm || seen.has(norm) || ctx.consumedLabels.has(norm) || skipNorms.has(norm)) {
      continue;
    }
    if (isBannedNoiseKey(item.key) || isBannedNoiseKey(item.label)) continue;

    if (typeof item.value === 'object' && item.value !== null) {
      // Never dump raw nested JSON objects in Additional Submitted Particulars
      continue;
    }

    const strVal =
      typeof item.value === 'boolean'
        ? item.value
          ? 'Yes'
          : 'No'
        : cleanLegalProseText(String(item.value ?? '').trim());

    if (
      !strVal ||
      isBannedNoiseText(strVal) ||
      isPlatformIndemnityText(strVal) ||
      strVal.startsWith('{') ||
      strVal.startsWith('[')
    ) {
      continue;
    }

    seen.add(norm);
    result.push({
      key: item.key,
      label: item.label || humanizeFieldName(item.key),
      value: strVal,
      type: typeof item.value === 'boolean' ? 'checkbox' : 'text',
    });
  }

  return result;
}

export function hydrateOrderToW1State(order: Order): W1FormState {
  const ctx = buildLookupContext(order);
  const nested = extractNestedOrderContext(order);
  const kind = classifyOrderKind(order, ctx);
  const stateVal = normalizeStateForSelect(
    nested.state || order.state || ctx.getAny(['selectedState', 'state'], ['Selected State / Union Territory']) || 'Uttar Pradesh'
  );
  const [w1, w2] = resolveWitnessesPair(order, ctx, nested.witnesses);

  const deliveryPref = parseDeliveryPreference(
    ctx.getAny(['deliveryPreference', 'deliveryType'], ['Delivery Preference', 'Legal Execution Mode'])
  );
  const shippingAddress = ctx.getAny(['shippingAddress'], ['Courier Shipping Address', 'Doorstep Courier Shipping Address']);
  const shippingPincode = ctx.getAny(['shippingPincode'], ['Shipping Pincode']);
  const shippingPhone = ctx.getAny(['shippingPhone'], ['Courier Contact Mobile', 'Courier Contact Mobile Number']);

  const stampNum =
    order.stampDutyValue ||
    nested.stampDutyValue ||
    asNumber(ctx.getAny(['stampValue', 'stampDutyAmount', 'stampDutyValue'], ['Stamp Paper Value']), 100);

  // ---------------- CALLBACK REQUEST ----------------
  if (kind === 'callback_request') {
    const subMode =
      ctx.getRawStr('subMode', 'mode') === 'document' ? 'document' : 'registration';
    const state = createDefaultCallbackRequestState(
      ctx.getAny(['selectedItem', 'formName'], ['Selected Service', 'Selected Item']) || order.formName,
      subMode
    );
    state.categoryLabel = ctx.getAny(['categoryLabel'], ['Category']) || state.categoryLabel;
    state.fullName = nested.party1.fullName || order.clientName || ctx.getAny(['fullName', 'name'], ['Full Name']);
    state.mobile = nested.party1.phone || order.clientPhone || ctx.getAny(['mobile', 'phone'], ['Mobile Number']);
    state.email = nested.party1.email || order.clientEmail || ctx.getAny(['email'], ['Email Address']);
    state.pincode = ctx.getAny(['pincode'], ['PIN Code']) || nested.party1.pincode;
    state.stateName = stateVal;
    state.customState = ctx.getAny(['customState']);
    state.district = ctx.getAny(['district', 'city'], ['District', 'City']);
    state.relatedQuestion = ctx.getAny(['relatedQuestion'], ['Related Question']);
    state.relatedAnswer = ctx.getAny(['relatedAnswer', 'remarks', 'description'], ['Requirement Details', 'Related Answer']);
    state.documentChecklist = (order.registrationData?.documentChecklist || []).map((d) => ({
      id: d.id,
      label: d.label,
      checked: Boolean(d.uploaded || d.verified),
    }));
    state.additionalFields = collectRemainingAdditionalFields(order, ctx);
    return state;
  }

  // ---------------- SERVICE FORM (INSURANCE / GST FILING / ITR / OTHER) ----------------
  if (kind === 'service_form') {
    const reg = order.registrationData;
    const combined = `${order.subCategory || ''} ${order.formType || ''} ${order.formName || ''}`.toLowerCase();
    const catId = combined.includes('insurance')
      ? 'insurance'
      : combined.includes('gst filing')
      ? 'gst_filing'
      : combined.includes('itr') || combined.includes('income tax')
      ? 'itr_filing'
      : combined.includes('filing') || order.subCategory === 'filing_notices'
      ? 'other_filing'
      : order.subCategory || 'registration';

    const state = createDefaultServiceFormState(
      catId,
      reg?.serviceType || humanizeFieldName(catId),
      reg?.serviceTitle || order.formName
    );

    state.name = reg?.applicantName || nested.party1.fullName || order.clientName;
    state.phone = reg?.contactNumber || nested.party1.phone || order.clientPhone;
    state.email = reg?.email || nested.party1.email || order.clientEmail;

    state.vehicleNumber = reg?.vehicleDetails?.registrationNumber || ctx.getAny(['vehicleNumber', 'registrationNumber'], ['Vehicle Registration Number']);
    state.chassisNumber = reg?.vehicleDetails?.chassisNumber || ctx.getAny(['chassisNumber'], ['Chassis Number']);
    state.engineNumber = ctx.getAny(['engineNumber'], ['Engine Number']);
    state.policyExpired = ctx.getAny(['policyExpired']).toLowerCase() === 'yes' ? 'yes' : 'no';
    state.policyType =
      reg?.vehicleDetails?.policyType?.toLowerCase().includes('third') ||
      ctx.getAny(['policyType']).toLowerCase().includes('third')
        ? 'third_party'
        : 'comprehensive';
    state.insuranceNotes = reg?.officerNotes || ctx.getAny(['insuranceNotes', 'notes'], ['Insurance Notes']);

    state.gstin = ctx.getAny(['gstin', 'gstinNumber'], ['GSTIN']);
    state.gstFrequency = ctx.getAny(['gstFrequency']).toLowerCase() === 'quarterly' ? 'quarterly' : 'monthly';
    const rawMonths = ctx.getRaw('selectedMonths');
    state.selectedMonths = Array.isArray(rawMonths) ? rawMonths.map(String) : [];
    state.selectedQuarter = ctx.getAny(['selectedQuarter']) || state.selectedQuarter;

    state.panNumber = reg?.panNumber || nested.party1.pan || ctx.getAny(['panNumber', 'pan'], ['PAN Number']);
    state.assessmentYear = reg?.taxYearOrAssessmentYear || ctx.getAny(['assessmentYear'], ['Assessment Year']) || state.assessmentYear;
    state.incomeSource = ctx.getAny(['incomeSource'], ['Primary Income Source']) || state.incomeSource;
    state.taxAddress = reg?.businessAddress || nested.party1.address || ctx.getAny(['taxAddress', 'address'], ['Address']);

    state.otherFilingAddress = reg?.businessAddress || ctx.getAny(['otherFilingAddress', 'address']);
    state.whichFilingDetails = reg?.officerNotes || ctx.getAny(['whichFilingDetails', 'filingDetails'], ['Which Filing Details']);

    state.businessName = reg?.businessName || ctx.getAny(['businessName'], ['Business Name']);
    state.businessActivity = ctx.getAny(['businessActivity'], ['Business Activity']);
    state.businessAddress = reg?.businessAddress || nested.party1.address || ctx.getAny(['businessAddress']);
    state.generalDetails = reg?.officerNotes || ctx.getAny(['generalDetails', 'officerNotes', 'remarks']);
    state.documentChecklist = (reg?.documentChecklist || []).map((d) => ({
      id: d.id,
      label: d.label,
      checked: Boolean(d.uploaded || d.verified),
    }));
    state.additionalFields = collectRemainingAdditionalFields(order, ctx);
    return state;
  }

  // ---------------- GST NOC ----------------
  if (kind === 'gst_noc') {
    const state = createDefaultGstNocState(order.formName || 'Landlord NOC for GST Registration');
    state.selectedState = stateVal;
    state.premisesType = ctx.getAny(['premisesType'], ['Premises Type']) || state.premisesType;
    state.stampProcurementMode = parseProcurementMode(nested.stampPaperMode || ctx.getAny(['stampProcurementMode']));
    state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));
    state.stampValue = stampNum;
    state.stampCostBorneBy = nested.stampDutyPaidBy || order.stampDutyPaidBy || state.stampCostBorneBy;
    state.customSplitText = ctx.getAny(['customSplitText']);

    state.ownershipStatus = ctx.getAny(['ownershipStatus', 'landlordOwnershipStatus'], ['Ownership Status']) || state.ownershipStatus;
    state.landlordName = nested.party1.fullName || ctx.getAny(['landlordName'], ['Landlord Full Legal Name']);
    state.landlordFatherName = nested.party1.relativeName || ctx.getAny(['landlordFatherName'], ["Landlord Father's Name"]);
    state.landlordPan = nested.party1.pan || ctx.getAny(['landlordPan'], ['Landlord PAN']);
    state.landlordMobile = nested.party1.phone || ctx.getAny(['landlordMobile'], ['Landlord Mobile']);
    state.landlordEmail = nested.party1.email || ctx.getAny(['landlordEmail'], ['Landlord Email']);
    state.landlordAddress = nested.party1.address || ctx.getAny(['landlordAddress'], ['Landlord Address']);
    state.landlordAddressDetails = state.landlordAddress ? parseFlatAddressToAddressData(state.landlordAddress) : null;
    state.coOwners = hydrateCoOwnersList(ctx.getRaw('coOwners'));
    state.corpSubType = ctx.getAny(['corpSubType']) || state.corpSubType;
    state.corpCompanyName = ctx.getAny(['corpCompanyName']);
    state.corpCin = ctx.getAny(['corpCin']);
    state.corpGstin = ctx.getAny(['corpGstin']);
    state.corpIncDate = ctx.getAny(['corpIncDate']);
    state.corpDesignation = ctx.getAny(['corpDesignation']) || state.corpDesignation;
    state.corpAuthDate = ctx.getAny(['corpAuthDate']);
    state.landlordEntityAuthConfirmed = ctx.getBoolAny(['landlordEntityAuthConfirmed'], [], false);
    state.boardResolutionFile = coerceFilePayload(ctx.getRaw('boardResolutionFile'));

    state.constitutionOfBusiness = ctx.getAny(['constitutionOfBusiness'], ['Constitution of Business']) || state.constitutionOfBusiness;
    state.proposedTradeName = ctx.getAny(['proposedTradeName', 'tradeName'], ['Proposed Trade Name']) || nested.party2?.fullName || '';
    state.legalBusinessName = ctx.getAny(['legalBusinessName', 'granteeLegalName'], ['Legal Business Name']);
    state.granteePan = ctx.getAny(['granteePan'], ['Grantee PAN']) || nested.party2?.pan || '';
    state.granteeEmail = ctx.getAny(['granteeEmail'], ['Grantee Email']) || nested.party2?.email || '';
    state.granteeCin = ctx.getAny(['granteeCin']);
    state.granteeGstin = ctx.getAny(['granteeGstin']);
    state.granteeIncDate = ctx.getAny(['granteeIncDate']);
    state.granteeAddress = ctx.getAny(['granteeAddress'], ['Grantee Address']) || nested.party2?.address || '';
    state.granteeAddressDetails = state.granteeAddress ? parseFlatAddressToAddressData(state.granteeAddress) : null;
    state.applicantName = ctx.getAny(['applicantName', 'granteeSignatoryName'], ['Applicant / Authorized Signatory']) || nested.party2?.fullName || '';
    state.granteeDesignation = ctx.getAny(['granteeDesignation']) || state.granteeDesignation;
    state.granteeAuthDate = ctx.getAny(['granteeAuthDate']);
    state.signingAuthorityFile = coerceFilePayload(ctx.getRaw('signingAuthorityFile'));
    state.granteeEntityAuthConfirmed = ctx.getBoolAny(['granteeEntityAuthConfirmed'], [], false);

    state.premisesAddress = ctx.getAny(['premisesAddress', 'propertyAddress'], ['Premises Address']) || order.legalData?.propertyDetails?.fullAddress || '';
    state.wardNumber = ctx.getAny(['wardNumber'], ['Municipal Ward / Zone']);
    state.propertyTaxAssessmentNo = ctx.getAny(['propertyTaxAssessmentNo'], ['Property Tax / Assessment No.']);
    state.buildingBoundaries = deepMergeDefined(createInitialPropertyBoundaries(), ctx.getRaw('buildingBoundaries'));
    state.ownershipDocType = ctx.getAny(['ownershipDocType'], ['Supporting Ownership / Utility Document Type']) || state.ownershipDocType;
    state.utilityDocFile = coerceFilePayload(ctx.getRaw('utilityDocFile'));
    state.docOwnerNameString = ctx.getAny(['docOwnerNameString'], ['Owner Name Printed on Utility Bill']);

    state.clauseRule9Physical = ctx.getBoolAny(['clauseRule9Physical'], ['Physical Verification by GST Officer'], true);
    state.clauseRule18Banner = ctx.getBoolAny(['clauseRule18Banner'], ['Display of GSTIN Signboard'], true);
    state.clauseSec35Books = ctx.getBoolAny(['clauseSec35Books'], ['Maintenance of Books of Accounts'], true);
    state.clauseTaxIndemnity = ctx.getBoolAny(['clauseTaxIndemnity'], ['Tax Liability Indemnity'], true);
    state.agreementValidity = deepMergeDefined(DEFAULT_AGREEMENT_VALIDITY, ctx.getRaw('agreementValidity'));
    state.signatoryAuthorized = ctx.getBoolAny(['signatoryAuthorized'], [], false);
    state.customGstClauses = hydrateCustomClausesList(ctx.getRaw('customGstClauses', 'customClauses'), order.legalData?.clauses);

    state.deliveryPreference = deliveryPref;
    state.shippingAddress = shippingAddress;
    state.shippingPincode = shippingPincode;
    state.shippingPhone = shippingPhone;
    state.additionalFields = collectRemainingAdditionalFields(order, ctx);
    return state;
  }

  // ---------------- COMMERCIAL NOC ----------------
  if (kind === 'commercial_noc') {
    const state = createDefaultCommercialNocState(order.formName || 'Landlord NOC for Commercial & Business Setup');
    state.selectedState = stateVal;
    const rawPurposes = ctx.getRaw('purposes');
    if (Array.isArray(rawPurposes)) state.purposes = rawPurposes.map(String);
    state.propertyClassification = ctx.getAny(['propertyClassification'], ['Property Classification']) || state.propertyClassification;
    state.stampProcurementMode = parseProcurementMode(nested.stampPaperMode || ctx.getAny(['stampProcurementMode']));
    state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));
    state.stampValue = stampNum;
    state.stampCostBorneBy = nested.stampDutyPaidBy || order.stampDutyPaidBy || state.stampCostBorneBy;
    state.customSplitText = ctx.getAny(['customSplitText']);

    state.landlordOwnershipType = ctx.getAny(['landlordOwnershipType'], ['Landlord Ownership Type']) || state.landlordOwnershipType;
    state.landlordName = nested.party1.fullName || ctx.getAny(['landlordName']);
    state.landlordFatherName = nested.party1.relativeName || ctx.getAny(['landlordFatherName']);
    state.landlordDobOrAge = nested.party1.ageOrDob || ctx.getAny(['landlordDobOrAge']);
    state.landlordPan = nested.party1.pan || ctx.getAny(['landlordPan']);
    state.landlordMobile = nested.party1.phone || ctx.getAny(['landlordMobile']);
    state.landlordEmail = nested.party1.email || ctx.getAny(['landlordEmail']);
    state.landlordAddress = nested.party1.address || ctx.getAny(['landlordAddress']);
    state.landlordAddressDetails = state.landlordAddress ? parseFlatAddressToAddressData(state.landlordAddress) : null;
    state.coOwners = hydrateCoOwnersList(ctx.getRaw('coOwners'));
    state.landlordCompanyName = ctx.getAny(['landlordCompanyName']);
    state.landlordRegNo = ctx.getAny(['landlordRegNo']);
    state.landlordGstin = ctx.getAny(['landlordGstin']);
    state.landlordIncDate = ctx.getAny(['landlordIncDate']);
    state.landlordDesignation = ctx.getAny(['landlordDesignation']) || state.landlordDesignation;
    state.landlordAuthDate = ctx.getAny(['landlordAuthDate']);
    state.landlordEntityAuthConfirmed = ctx.getBoolAny(['landlordEntityAuthConfirmed']);
    state.clearTitleDeclared = ctx.getBoolAny(['clearTitleDeclared'], [], true);

    state.businessConstitution = ctx.getAny(['businessConstitution'], ['Constitution of Business']) || state.businessConstitution;
    state.proposedBusinessName = ctx.getAny(['proposedBusinessName'], ['Proposed Business / Trade Name']) || nested.party2?.fullName || '';
    state.granteeLegalName = ctx.getAny(['granteeLegalName'], ['Legal Entity Name']);
    state.granteePan = ctx.getAny(['granteePan']) || nested.party2?.pan || '';
    state.granteeCin = ctx.getAny(['granteeCin']);
    state.granteeGstin = ctx.getAny(['granteeGstin']);
    state.granteeIncDate = ctx.getAny(['granteeIncDate']);
    state.granteeEmail = ctx.getAny(['granteeEmail']) || nested.party2?.email || '';
    state.natureOfOperations = ctx.getAny(['natureOfOperations']) || state.natureOfOperations;
    state.customNatureOfOperations = ctx.getAny(['customNatureOfOperations']);
    state.granteeAddress = ctx.getAny(['granteeAddress']) || nested.party2?.address || '';
    state.granteeAddressDetails = state.granteeAddress ? parseFlatAddressToAddressData(state.granteeAddress) : null;
    state.granteeSignatoryName = ctx.getAny(['granteeSignatoryName']) || nested.party2?.fullName || '';
    state.granteeSignatoryFatherName = ctx.getAny(['granteeSignatoryFatherName']) || nested.party2?.relativeName || '';
    state.granteeDesignation = ctx.getAny(['granteeDesignation']) || state.granteeDesignation;
    state.granteeAuthDate = ctx.getAny(['granteeAuthDate']);
    state.authorizationDocFile = coerceFilePayload(ctx.getRaw('authorizationDocFile'));
    state.granteeEntityAuthConfirmed = ctx.getBoolAny(['granteeEntityAuthConfirmed']);

    state.premisesAddress = ctx.getAny(['premisesAddress', 'propertyAddress']) || order.legalData?.propertyDetails?.fullAddress || '';
    state.wardNumber = ctx.getAny(['wardNumber']);
    state.propertyTaxAssessmentNo = ctx.getAny(['propertyTaxAssessmentNo']);
    state.superBuiltupArea = ctx.getAny(['superBuiltupArea']);
    state.carpetArea = ctx.getAny(['carpetArea']);
    state.buildingBoundaries = deepMergeDefined(createInitialPropertyBoundaries(), ctx.getRaw('buildingBoundaries'));

    state.clauseMultiAgency = ctx.getBoolAny(['clauseMultiAgency'], [], true);
    state.clausePhysicalVerification = ctx.getBoolAny(['clausePhysicalVerification'], [], true);
    state.clauseSignboard = ctx.getBoolAny(['clauseSignboard'], [], true);
    state.clauseBooks = ctx.getBoolAny(['clauseBooks'], [], true);
    state.clauseStructural = ctx.getBoolAny(['clauseStructural'], [], true);
    state.nocDuration = ctx.getAny(['nocDuration']) || state.nocDuration;
    state.customNocDuration = ctx.getAny(['customNocDuration']);
    const subPerm = ctx.getAny(['sublettingPermission']);
    state.sublettingPermission = subPerm === 'Allowed' ? 'Allowed' : 'Not Allowed';
    state.propertyTaxEscalation = ctx.getAny(['propertyTaxEscalation']) || state.propertyTaxEscalation;
    state.landlordIndemnityAccepted = ctx.getBoolAny(['landlordIndemnityAccepted'], [], true);
    state.signatoryAuthorized = ctx.getBoolAny(['signatoryAuthorized'], [], false);
    state.customNocClauses = hydrateCustomClausesList(ctx.getRaw('customNocClauses', 'customClauses'), order.legalData?.clauses);

    state.witness1 = w1;
    state.witness2 = w2;
    state.deliveryPreference = deliveryPref;
    state.shippingAddress = shippingAddress;
    state.shippingPincode = shippingPincode;
    state.shippingPhone = shippingPhone;
    state.additionalFields = collectRemainingAdditionalFields(order, ctx);
    return state;
  }

  // ---------------- RENT & LEASE ----------------
  if (kind === 'rent_lease') {
    const lowerTitle = (order.formName || '').toLowerCase();
    const isCommercial =
      lowerTitle.includes('commercial') ||
      lowerTitle.includes('shop') ||
      lowerTitle.includes('office') ||
      lowerTitle.includes('warehouse') ||
      lowerTitle.includes('godown') ||
      ctx.getRawStr('docCategory') === 'commercial';

    const state = createDefaultRentLeaseState(
      order.formName || (isCommercial ? 'Commercial Shop / Office Rent Agreement' : '11th Month Rent Agreement'),
      isCommercial ? 'commercial' : 'residential'
    );
    state.selectedState = stateVal;
    const tp = ctx.getAny(['tenancyPurpose', 'purposeOfTenancy'], ['Purpose of Tenancy']).toLowerCase();
    state.tenancyPurpose = tp.includes('mixed') ? 'mixed' : tp.includes('commercial') ? 'commercial' : state.tenancyPurpose;
    state.mixedUseArea = ctx.getAny(['mixedUseArea']);
    state.stampProcurementMode = parseProcurementMode(nested.stampPaperMode || ctx.getAny(['stampProcurementMode']));
    state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));
    state.stampValue = stampNum;
    state.stampCostBorneBy = nested.stampDutyPaidBy || order.stampDutyPaidBy || state.stampCostBorneBy;
    state.customSplitText = ctx.getAny(['customSplitText']);

    state.landlordEntityType = nested.party1.entityType || ctx.getAny(['landlordEntityType']) || state.landlordEntityType;
    state.landlordName = nested.party1.fullName || ctx.getAny(['landlordName']);
    state.landlordFatherName = nested.party1.relativeName || ctx.getAny(['landlordFatherName']);
    state.landlordDob = nested.party1.ageOrDob || ctx.getAny(['landlordDob']);
    state.landlordPan = nested.party1.pan || ctx.getAny(['landlordPan']);
    state.landlordMobile = nested.party1.phone || ctx.getAny(['landlordMobile']);
    state.landlordEmail = nested.party1.email || ctx.getAny(['landlordEmail']);
    state.landlordAddress = nested.party1.address || ctx.getAny(['landlordAddress']);
    state.landlordAddressDetails = state.landlordAddress ? parseFlatAddressToAddressData(state.landlordAddress) : null;
    state.landlordSignatoryName = ctx.getAny(['landlordSignatoryName']);
    state.landlordDesignation = ctx.getAny(['landlordDesignation']) || state.landlordDesignation;
    state.landlordCustomDesignation = ctx.getAny(['landlordCustomDesignation']);
    state.landlordIncorporationDate = ctx.getAny(['landlordIncorporationDate']);
    state.landlordCompanyDetails = deepMergeDefined(DEFAULT_COMPANY_ENTITY_DETAILS, ctx.getRaw('landlordCompanyDetails'));
    state.landlordEntityAuthConfirmed = ctx.getBoolAny(['landlordEntityAuthConfirmed']);
    state.coOwners = hydrateCoOwnersList(ctx.getRaw('coOwners'));
    state.isSignedThroughPOA = nested.party1.signedByPoa || ctx.getBoolAny(['isSignedThroughPOA', 'signedByPoa']);
    state.poaHolderName = nested.party1.poaHolderName || ctx.getAny(['poaHolderName']);
    state.poaHolderFatherName = ctx.getAny(['poaHolderFatherName']);
    state.poaDate = ctx.getAny(['poaDate']);
    state.poaRegistrationDetails = ctx.getAny(['poaRegistrationDetails']);
    state.poaFile = coerceFilePayload(ctx.getRaw('poaFile'));
    state.ownershipProofType = nested.party1.propertyOwnershipProofType || ctx.getAny(['ownershipProofType', 'propertyOwnershipProofType']) || state.ownershipProofType;
    state.propertyDocFile = coerceFilePayload(ctx.getRaw('propertyDocFile'));

    state.tenantName = nested.party2?.fullName || ctx.getAny(['tenantName']);
    state.tenantFatherName = nested.party2?.relativeName || ctx.getAny(['tenantFatherName']);
    state.tenantDob = nested.party2?.ageOrDob || ctx.getAny(['tenantDob']);
    state.tenantPan = nested.party2?.pan || ctx.getAny(['tenantPan']);
    state.tenantMobile = nested.party2?.phone || ctx.getAny(['tenantMobile']);
    state.tenantEmail = nested.party2?.email || ctx.getAny(['tenantEmail']);
    state.tenantAddress = nested.party2?.address || ctx.getAny(['tenantAddress']);
    state.tenantAddressDetails = state.tenantAddress ? parseFlatAddressToAddressData(state.tenantAddress) : null;

    const rawOcc = ctx.getRaw('coOccupants', 'occupants', 'occupantDetails');
    if (Array.isArray(rawOcc)) {
      state.coOccupants = rawOcc.map((o: any, idx: number): W1CoOccupant => ({
        id: asStr(o?.id) || `occ_${idx}`,
        name: asStr(o?.name || o?.fullName),
        fatherName: asStr(o?.fatherName || o?.relationship || o?.relation),
        dob: asStr(o?.dob || o?.age),
        pan: asStr(o?.pan || o?.idNumber),
      }));
    }

    state.commSubType = ctx.getAny(['commSubType']) || state.commSubType;
    state.commCompanyName = ctx.getAny(['commCompanyName']) || (isCommercial ? state.tenantName : '');
    state.commSignatoryName = ctx.getAny(['commSignatoryName']) || state.tenantName;
    state.commSignatoryFatherName = ctx.getAny(['commSignatoryFatherName']) || state.tenantFatherName;
    state.commDesignation = ctx.getAny(['commDesignation']) || state.commDesignation;
    state.commCustomDesignation = ctx.getAny(['commCustomDesignation']);
    state.commPan = ctx.getAny(['commPan']) || state.tenantPan;
    state.commCin = ctx.getAny(['commCin']);
    state.commGstin = ctx.getAny(['commGstin']);
    state.commIncDate = ctx.getAny(['commIncDate']);
    state.commAuthDate = ctx.getAny(['commAuthDate']);
    state.commEmail = ctx.getAny(['commEmail']) || state.tenantEmail;
    state.commMobile = ctx.getAny(['commMobile']) || state.tenantMobile;
    state.commRegisteredAddress = ctx.getAny(['commRegisteredAddress']) || state.tenantAddress;
    state.authDocFile = coerceFilePayload(ctx.getRaw('authDocFile'));
    state.commEntityAuthConfirmed = ctx.getBoolAny(['commEntityAuthConfirmed']);

    const prop = order.legalData?.propertyDetails;
    state.propertyAddress = prop?.fullAddress || ctx.getAny(['propertyAddress', 'premisesAddress'], ['Rented Property Address', 'Complete Property Address']);
    state.propertyType = prop?.premisesType || ctx.getAny(['propertyType', 'premisesType'], ['Property Type']) || state.propertyType;

    const furnRaw = ctx.getAny(['furnishingStatus'], ['Furnishing Status']).toLowerCase();
    if (furnRaw.includes('unfurnish')) state.furnishingStatus = 'Unfurnished';
    else if (furnRaw.includes('semi')) state.furnishingStatus = 'Semi-Furnished';
    else if (furnRaw.includes('furnish')) state.furnishingStatus = 'Fully Furnished';

    const fiRaw = ctx.getRaw('furnishedItems');
    state.furnishedItems = Array.isArray(fiRaw) ? JSON.stringify(fiRaw) : asStr(fiRaw);
    state.buildingBoundaries = deepMergeDefined(createInitialPropertyBoundaries(), ctx.getRaw('buildingBoundaries'));

    state.leaseTenure = ctx.getAny(['leaseTenure'], ['Lease Tenure']) || (prop?.agreementDurationMonths ? `${prop.agreementDurationMonths} Months` : state.leaseTenure);
    state.customTenure = ctx.getAny(['customTenure']);
    state.leaseStartDate = ctx.getAny(['leaseStartDate', 'leaseCommencementDate'], ['Lease Commencement Date']);
    state.monthlyRent = (prop?.monthlyRentOrConsideration !== undefined ? String(prop.monthlyRentOrConsideration) : '') || ctx.getAny(['monthlyRent'], ['Monthly Rent']);
    state.rentDueDate = ctx.getAny(['rentDueDate'], ['Monthly Rent Due Date']) || state.rentDueDate;
    state.securityDeposit = (prop?.securityDeposit !== undefined ? String(prop.securityDeposit) : '') || ctx.getAny(['securityDeposit'], ['Security Deposit']);
    state.noticePeriod = ctx.getAny(['noticePeriod'], ['Termination Notice Period']) || (prop?.noticePeriodDays ? `${prop.noticePeriodDays} Days` : state.noticePeriod);
    state.paymentMode = ctx.getAny(['paymentMode'], ['Rent Payment Mode']) || state.paymentMode;

    const rawUtils = ctx.getRaw('utilityBillsPaidByTenant');
    if (Array.isArray(rawUtils)) state.utilityBillsPaidByTenant = rawUtils.map(String);
    state.societyMaintenanceBy = ctx.getAny(['societyMaintenanceBy'], ['Society Maintenance']) || state.societyMaintenanceBy;
    state.maintenanceAmount = ctx.getAny(['maintenanceAmount'], ['Monthly Maintenance']);
    state.smallRepairCostBy = ctx.getAny(['smallRepairCostBy']) || state.smallRepairCostBy;
    state.bigRepairCostBy = ctx.getAny(['bigRepairCostBy']) || state.bigRepairCostBy;
    state.rentEscalation = ctx.getAny(['rentEscalation']) || state.rentEscalation;
    state.delayedRentInterest = ctx.getAny(['delayedRentInterest']) || state.delayedRentInterest;

    state.clauseSubletting = ctx.getBoolAny(['clauseSubletting'], [], true);
    state.clausePetsAllowed = ctx.getBoolAny(['clausePetsAllowed'], [], false);
    state.clauseStructural = ctx.getBoolAny(['clauseStructural'], [], true);
    state.clauseInspection = ctx.getBoolAny(['clauseInspection'], [], true);
    state.clauseForceMajeure = ctx.getBoolAny(['clauseForceMajeure'], [], true);

    const lockInRaw = ctx.getAny(['lockInPeriod']);
    if (lockInRaw.toLowerCase() === 'yes' || Number(prop?.lockInPeriodMonths) > 0) {
      state.lockInPeriod = 'Yes';
      state.lockInDuration = ctx.getAny(['lockInDuration']) || (prop?.lockInPeriodMonths ? `${prop.lockInPeriodMonths} Months` : '');
      state.lockInFine = ctx.getAny(['lockInFine']);
    }
    state.latePaymentFees = deepMergeDefined(DEFAULT_LATE_PAYMENT_FEES, ctx.getRaw('latePaymentFees'));
    state.signatoryAuthorized = ctx.getBoolAny(['signatoryAuthorized'], [], false);
    state.customClauses = hydrateCustomClausesList(ctx.getRaw('customClauses'), order.legalData?.clauses);

    state.witness1 = w1;
    state.witness2 = w2;
    state.deliveryPreference = deliveryPref;
    state.shippingAddress = shippingAddress;
    state.shippingPincode = shippingPincode;
    state.shippingPhone = shippingPhone;
    state.additionalFields = collectRemainingAdditionalFields(order, ctx);
    return state;
  }

  // ---------------- DOCUMENT WIZARD (23 TEMPLATES + GENERIC) ----------------
  const docTitle =
    order.legalData?.documentTitle ||
    ctx.getAny(['selectedDocTitle', 'documentTitle'], ['Selected Document Type']) ||
    order.formName ||
    'Used Electronics/Gadget Sales and Purchase Agreement';
  const state = createDefaultDocumentWizardState(
    docTitle,
    nested.documentCategory || ctx.getAny(['documentCategory'], ['Document Category']) || 'Legal Documents'
  );

  state.selectedState = stateVal;
  state.stampProcurementMode = parseProcurementMode(nested.stampPaperMode || ctx.getAny(['stampProcurementMode']));
  state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));
  state.stampValue = stampNum;
  state.stampCostBorneBy = nested.stampDutyPaidBy || order.stampDutyPaidBy || 'First Party';
  state.customSplitText = ctx.getAny(['customSplitText']);

  // First Party
  const fpTypeRaw = (nested.party1.entityType || ctx.getAny(['firstPartyEntityType', 'firstPartyType'], ['First Party Entity Type'])).toLowerCase();
  state.firstPartyType = fpTypeRaw.includes('company') || fpTypeRaw.includes('firm') ? 'Company / Firm' : 'Individual';
  state.firstPartyName = nested.party1.fullName || ctx.getAny(['firstPartyName'], ['First Party Full Legal Name', 'First Party Full Legal Name (Present Name)']);
  state.firstPartyFatherName = nested.party1.relativeName || ctx.getAny(['firstPartyFatherName'], ["First Party Father's / Husband's Name"]);
  state.firstPartyDobOrAge = nested.party1.ageOrDob || ctx.getAny(['firstPartyAgeOrIncDate', 'firstPartyDobOrAge'], ['First Party Age / Date of Birth']);
  state.firstPartyPan = nested.party1.pan || ctx.getAny(['firstPartyPan'], ['First Party PAN Card Number', 'First Party Company / Firm PAN Card']);
  state.firstPartyEmail = nested.party1.email || ctx.getAny(['firstPartyEmail'], ['First Party Email Address']);
  state.firstPartyMobile = nested.party1.phone || ctx.getAny(['firstPartyMobile'], ['First Party Mobile Number']);
  state.firstPartyAddress = nested.party1.address || ctx.getAny(['firstPartyAddress'], ['First Party Complete Permanent Address', 'First Party Registered Office / Business Address']);
  state.firstPartyAddressDetails =
    ctx.getRaw('firstPartyAddressDetails') ||
    (state.firstPartyAddress ? parseFlatAddressToAddressData(state.firstPartyAddress) : null);

  state.firstPartyCompanyName = ctx.getAny(['firstPartyCompanyName'], ['First Party Registered Company / Firm Name']) || (state.firstPartyType === 'Company / Firm' ? state.firstPartyName : '');
  state.firstPartySignatoryName = ctx.getAny(['firstPartySignatory', 'firstPartySignatoryName'], ['First Party Authorized Signatory / Proprietor Name']);
  state.firstPartyDesignation = ctx.getAny(['firstPartyDesignation'], ['First Party Signatory Designation']) || state.firstPartyDesignation;
  state.firstPartyCustomDesignation = ctx.getAny(['firstPartyCustomDesignation']);
  state.firstPartyIncorporationDate = ctx.getAny(['firstPartyIncorporationDate', 'firstPartyAgeOrIncDate'], ['First Party Date of Incorporation']) || state.firstPartyDobOrAge;
  state.firstPartyCompanyDetails = deepMergeDefined(DEFAULT_COMPANY_ENTITY_DETAILS, ctx.getRaw('firstPartyCompanyDetails'));
  state.firstPartyEntityAuthConfirmed = ctx.getBoolAny(['firstPartyEntityAuthConfirmed'], ['First Party Entity Signing Authorization Confirmed']);

  const relRaw = ctx.getAny(['firstChildRelation', 'singleGirlChildRelation', 'firstChildDeponentRelation'], ['First Party Relation to First Child', 'First Party Relation to Girl Child']);
  if (relRaw.toLowerCase().startsWith('father')) state.firstChildDeponentRelation = 'Father';
  else if (relRaw.toLowerCase().startsWith('mother')) state.firstChildDeponentRelation = 'Mother';
  else if (relRaw) state.firstChildDeponentRelation = 'Other Guardian';
  state.firstChildDeponentOtherRelation = ctx.getAny(['firstChildOtherRelation', 'singleGirlChildOtherRelation', 'firstChildDeponentOtherRelation'], ['First Party Relation with Child', 'First Party Relation with Girl Child']);

  // Conditional Role / Guardian
  state.minorGuardianDetails = deepMergeDefined(state.minorGuardianDetails, ctx.getRaw('minorGuardianDetails'));
  state.antiRaggingRoleDetails = deepMergeDefined(state.antiRaggingRoleDetails, ctx.getRaw('antiRaggingRoleDetails'));

  // Second Party
  const spTypeRaw = (nested.party2?.entityType || ctx.getAny(['secondPartyEntityType', 'secondPartyType'], ['Second Party Entity Type'])).toLowerCase();
  state.secondPartyType = spTypeRaw.includes('company') || spTypeRaw.includes('firm') ? 'Company / Firm' : 'Individual';
  state.secondPartyName = nested.party2?.fullName || ctx.getAny(['secondPartyName'], ['Second Party Full Legal Name', 'Second Party Registered Company / Firm Name']);
  state.secondPartyFatherName = nested.party2?.relativeName || ctx.getAny(['secondPartyFatherName'], ["Second Party Father's / Husband's Name"]);
  state.secondPartyDobOrAge = nested.party2?.ageOrDob || ctx.getAny(['secondPartyAgeOrIncDate', 'secondPartyDobOrAge'], ['Second Party Age / Date of Birth']);
  state.secondPartyPan = nested.party2?.pan || ctx.getAny(['secondPartyPan'], ['Second Party PAN Card Number', 'Second Party Company / Firm PAN Card']);
  state.secondPartyEmail = nested.party2?.email || ctx.getAny(['secondPartyEmail'], ['Second Party Email Address']);
  state.secondPartyMobile = nested.party2?.phone || ctx.getAny(['secondPartyMobile'], ['Second Party Mobile Number']);
  state.secondPartyAddress = nested.party2?.address || ctx.getAny(['secondPartyAddress'], ['Second Party Complete Permanent Address', 'Second Party Registered Office / Business Address']);
  state.secondPartyAddressDetails =
    ctx.getRaw('secondPartyAddressDetails') ||
    (state.secondPartyAddress ? parseFlatAddressToAddressData(state.secondPartyAddress) : null);

  state.secondPartyCompanyName = ctx.getAny(['secondPartyCompanyName'], ['Second Party Registered Company / Firm Name']) || (state.secondPartyType === 'Company / Firm' ? state.secondPartyName : '');
  state.secondPartySignatoryName = ctx.getAny(['secondPartySignatory', 'secondPartySignatoryName'], ['Second Party Authorized Signatory / Proprietor Name']);
  state.secondPartyDesignation = ctx.getAny(['secondPartyDesignation'], ['Second Party Signatory Designation']) || state.secondPartyDesignation;
  state.secondPartyCustomDesignation = ctx.getAny(['secondPartyCustomDesignation']);
  state.secondPartyIncorporationDate = ctx.getAny(['secondPartyIncorporationDate', 'secondPartyAgeOrIncDate'], ['Second Party Date of Incorporation']) || state.secondPartyDobOrAge;
  state.secondPartyCompanyDetails = deepMergeDefined(DEFAULT_COMPANY_ENTITY_DETAILS, ctx.getRaw('secondPartyCompanyDetails'));
  state.secondPartyEntityAuthConfirmed = ctx.getBoolAny(['secondPartyEntityAuthConfirmed'], ['Second Party Entity Signing Authorization Confirmed']);

  // Generic Page 4 fields + custom terms
  state.purposeSummary = nested.purpose || ctx.getAny(['scopeOfWork', 'purposeSummary'], ['Deliverables & Scope of Work']);
  state.considerationAmount = ctx.getAny(['considerationAmount'], ['Financial Consideration / Fee (₹)']);
  state.jurisdictionCity = ctx.getAny(['exclusivityTerritory', 'jurisdictionCity'], ['Territory / Platforms']);
  state.effectiveDate = ctx.getAny(['durationMonths', 'effectiveDate'], ['Validity / Duration']);
  state.terminationNoticeDays = ctx.getAny(['noticePeriod', 'terminationNoticeDays'], ['Termination / Notice Period']);
  state.agreementValidity = deepMergeDefined(DEFAULT_AGREEMENT_VALIDITY, ctx.getRaw('agreementValidity'));
  state.signatoryAuthorized = ctx.getBoolAny(['signatoryAuthorized'], [], false);
  state.customClauses = hydrateCustomClausesList(ctx.getRaw('customClauses'), order.legalData?.clauses);

  const rawCustomTerms = ctx.getRaw('customTerms');
  if (Array.isArray(rawCustomTerms)) {
    state.customTerms = rawCustomTerms.map((t: any, idx: number): CustomKeyValueTerm => ({
      id: asStr(t?.id) || `term_${idx}`,
      title: asStr(t?.title),
      description: asStr(t?.description),
    }));
  }

  // Hydrate all 23 specialized Page 4 objects from JSON sub-objects if present
  state.contentRightsDetails = deepMergeDefined(state.contentRightsDetails, ctx.getRaw('contentRightsDetails'));
  state.copyrightTransferDetails = deepMergeDefined(state.copyrightTransferDetails, ctx.getRaw('copyrightTransferDetails'));
  state.creatorSponsorshipDetails = deepMergeDefined(state.creatorSponsorshipDetails, ctx.getRaw('creatorSponsorshipDetails', 'creatorDetails'));
  state.freelancerDetails = deepMergeDefined(state.freelancerDetails, ctx.getRaw('freelancerDetails'));
  state.ndaDetails = deepMergeDefined(state.ndaDetails, ctx.getRaw('ndaDetails'));
  state.videoAudioDetails = deepMergeDefined(state.videoAudioDetails, ctx.getRaw('videoAudioDetails'));
  state.proprietorshipDetails = deepMergeDefined(state.proprietorshipDetails, ctx.getRaw('proprietorshipDetails'));
  state.founderDetails = deepMergeDefined(state.founderDetails, ctx.getRaw('founderDetails'));
  state.equipmentLeaseDetails = deepMergeDefined(state.equipmentLeaseDetails, ctx.getRaw('equipmentLeaseDetails'));
  state.generalConsentDetails = deepMergeDefined(state.generalConsentDetails, ctx.getRaw('generalConsentDetails'));
  state.declarationLetterDetails = deepMergeDefined(state.declarationLetterDetails, ctx.getRaw('declarationLetterDetails'));
  state.oldVehicleDetails = deepMergeDefined(state.oldVehicleDetails, ctx.getRaw('oldVehicleDetails', 'oldVehicleDeclarationDetails'));
  state.usedElectronicsDetails = deepMergeDefined(state.usedElectronicsDetails, ctx.getRaw('usedElectronicsDetails'));
  state.nameChangeDetails = deepMergeDefined(state.nameChangeDetails, ctx.getRaw('nameChangeDetails'));
  state.nameChangeProofFile = coerceFilePayload(ctx.getRaw('nameChangeProofFile'));
  state.addressProofDetails = deepMergeDefined(state.addressProofDetails, ctx.getRaw('addressProofDetails'));
  state.dobCorrectionDetails = deepMergeDefined(state.dobCorrectionDetails, ctx.getRaw('dobCorrectionDetails'));
  state.lossOfDocumentDetails = deepMergeDefined(state.lossOfDocumentDetails, ctx.getRaw('lossOfDocumentDetails'));
  state.antiRaggingDetails = deepMergeDefined(state.antiRaggingDetails, ctx.getRaw('antiRaggingDetails'));
  state.gapYearDetails = deepMergeDefined(state.gapYearDetails, ctx.getRaw('gapYearDetails'));
  state.incomeAffidavitDetails = deepMergeDefined(state.incomeAffidavitDetails, ctx.getRaw('incomeAffidavitDetails', 'incomeDetails'));
  state.unemploymentDetails = deepMergeDefined(state.unemploymentDetails, ctx.getRaw('unemploymentDetails'));
  state.firstChildDetails = deepMergeDefined(state.firstChildDetails, ctx.getRaw('firstChildDetails'));
  state.singleGirlChildDetails = deepMergeDefined(state.singleGirlChildDetails, ctx.getRaw('singleGirlChildDetails'));

  // Label-based fallback hydration for high-priority Page 4 fields if Website A only sent section labels
  if (!state.usedElectronicsDetails.modelNameAndVariant) {
    state.usedElectronicsDetails.gadgetCategory = ctx.getAny(['gadgetCategory'], ['Gadget Category', 'Item Category']) || state.usedElectronicsDetails.gadgetCategory;
    state.usedElectronicsDetails.brandName = ctx.getAny(['brandName', 'gadgetBrand'], ['Brand Name']) || state.usedElectronicsDetails.brandName;
    state.usedElectronicsDetails.modelNameAndVariant = ctx.getAny(['modelNameAndVariant', 'modelName', 'gadgetModel'], ['Model Name', 'Model Number', 'Device Model']) || state.usedElectronicsDetails.modelNameAndVariant;
    state.usedElectronicsDetails.serialOrImei1 = ctx.getAny(['serialOrImei1', 'serialOrImei', 'serialNumber'], ['Serial Number / IMEI', 'IMEI / Serial No.']) || state.usedElectronicsDetails.serialOrImei1;
    state.usedElectronicsDetails.totalSaleAmount = ctx.getAny(['totalSaleAmount', 'totalPrice', 'salePrice'], ['Total Price (₹)', 'Sale Price']) || state.usedElectronicsDetails.totalSaleAmount;
    state.usedElectronicsDetails.handoverCity = ctx.getAny(['handoverCity'], ['Handover City', 'Place of Execution']) || state.usedElectronicsDetails.handoverCity;
    state.usedElectronicsDetails.handoverDate = ctx.getAny(['handoverDate'], ['Handover Date']) || state.usedElectronicsDetails.handoverDate;
  }

  if (!state.nameChangeDetails.newFirstName && order.legalData?.affidavitDetails?.newName) {
    const parts = order.legalData.affidavitDetails.newName.trim().split(/\s+/);
    state.nameChangeDetails.newFirstName = parts[0] || '';
    state.nameChangeDetails.newLastName = parts.slice(1).join(' ');
  }
  if (!state.nameChangeDetails.reasonForChange && order.legalData?.affidavitDetails?.reasonForAffidavit) {
    state.nameChangeDetails.reasonForChange = 'Other Reason';
    state.nameChangeDetails.reasonOtherDetail = order.legalData.affidavitDetails.reasonForAffidavit;
  }

  // Fallback verification city/state from nested context for affidavits if blank
  const verState = nested.state || stateVal;
  const verCity = nested.verificationPlace || nested.executionPlace;
  if (!state.nameChangeDetails.verificationState && verState) state.nameChangeDetails.verificationState = verState;
  if (!state.nameChangeDetails.verificationCity && verCity) state.nameChangeDetails.verificationCity = verCity;
  if (!state.addressProofDetails.verificationState && verState) state.addressProofDetails.verificationState = verState;
  if (!state.addressProofDetails.verificationCity && verCity) state.addressProofDetails.verificationCity = verCity;
  if (!state.dobCorrectionDetails.verificationState && verState) state.dobCorrectionDetails.verificationState = verState;
  if (!state.dobCorrectionDetails.verificationCity && verCity) state.dobCorrectionDetails.verificationCity = verCity;
  if (!state.gapYearDetails.verificationState && verState) state.gapYearDetails.verificationState = verState;
  if (!state.gapYearDetails.verificationCity && verCity) state.gapYearDetails.verificationCity = verCity;
  if (!state.incomeAffidavitDetails.verificationState && verState) state.incomeAffidavitDetails.verificationState = verState;
  if (!state.incomeAffidavitDetails.verificationCity && verCity) state.incomeAffidavitDetails.verificationCity = verCity;

  state.witness1 = w1;
  state.witness2 = w2;
  state.deliveryPreference = deliveryPref;
  state.shippingAddress = shippingAddress;
  state.shippingPincode = shippingPincode;
  state.shippingPhone = shippingPhone;
  state.additionalFields = collectRemainingAdditionalFields(order, ctx);
  return state;
}

function buildAdditionalExtraMap(items: AdditionalFieldItem[]): Record<string, any> {
  const map: Record<string, any> = {};
  for (const item of items) {
    if (!item.key.trim()) continue;
    map[item.key] =
      item.type === 'checkbox'
        ? item.value === 'Yes' || item.value === 'true'
        : item.value;
  }
  return map;
}

function buildLabelUpdates(
  pairs: Array<[string[], string | number | boolean | undefined | null]>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [labels, rawVal] of pairs) {
    if (rawVal === undefined || rawVal === null) continue;
    const strVal =
      typeof rawVal === 'boolean' ? (rawVal ? 'Yes' : 'No') : String(rawVal).trim();
    for (const lbl of labels) {
      const norm = normalizeKey(lbl);
      if (norm) out[norm] = strVal;
    }
  }
  return out;
}

function syncNestedRawContainers(
  prevRaw: Record<string, any>,
  patch: Record<string, any>,
  labelUpdates: Record<string, string>
): Record<string, any> {
  const nextRaw: Record<string, any> = { ...prevRaw, ...patch };

  if (isRecord(prevRaw.formData)) {
    nextRaw.formData = { ...prevRaw.formData, ...patch };
  }

  const updateBlocksObject = (blocksObj: Record<string, any>): Record<string, any> => {
    const nextBlocks: Record<string, any> = { ...blocksObj };
    for (const [bKey, bVal] of Object.entries(nextBlocks)) {
      if (!isRecord(bVal)) continue;
      const updatedBlock = { ...bVal };
      for (const k of Object.keys(updatedBlock)) {
        if (patch[k] !== undefined) {
          updatedBlock[k] = patch[k];
        }
      }
      nextBlocks[bKey] = updatedBlock;
    }
    return nextBlocks;
  };

  if (isRecord(prevRaw.Blocks)) {
    nextRaw.Blocks = updateBlocksObject(prevRaw.Blocks);
  }

  const updateSectionsArray = (arr: unknown): unknown => {
    if (!Array.isArray(arr)) return arr;
    return arr.map((sec) => {
      if (!isRecord(sec) || !Array.isArray(sec.fields)) return sec;
      return {
        ...sec,
        fields: sec.fields.map((f: any) => {
          if (!isRecord(f)) return f;
          const lbl = asStr(f.fieldLabel || f.label || f.name || f.key);
          const norm = normalizeKey(lbl);
          if (norm && labelUpdates[norm] !== undefined) {
            return {
              ...f,
              ...(f.fieldValue !== undefined ? { fieldValue: labelUpdates[norm] } : {}),
              ...(f.value !== undefined ? { value: labelUpdates[norm] } : {}),
            };
          }
          return f;
        }),
      };
    });
  };

  if (Array.isArray(prevRaw.sections)) {
    nextRaw.sections = updateSectionsArray(prevRaw.sections);
  }
  if (Array.isArray(prevRaw.Sections)) {
    nextRaw.Sections = updateSectionsArray(prevRaw.Sections);
  }
  if (isRecord(prevRaw.documentSections?.['Main Document'])) {
    const md = prevRaw.documentSections['Main Document'];
    nextRaw.documentSections = {
      ...prevRaw.documentSections,
      'Main Document': {
        ...md,
        ...(isRecord(md.Blocks) ? { Blocks: updateBlocksObject(md.Blocks) } : {}),
        ...(Array.isArray(md.sections) ? { sections: updateSectionsArray(md.sections) } : {}),
        ...(Array.isArray(md.Sections) ? { Sections: updateSectionsArray(md.Sections) } : {}),
      },
    };
  }

  return nextRaw;
}

export function serializeW1StateToOrder(
  baseOrder: Order,
  w1: W1FormState
): Order {
  const nowIso = new Date().toISOString();
  const prevRaw = isRecord(baseOrder.rawPayload) ? { ...baseOrder.rawPayload } : {};
  const extraFieldsMap = buildAdditionalExtraMap(w1.additionalFields);

  const toLegalWitnesses = (w1Item: W1WitnessState, w2Item: W1WitnessState) =>
    [w1Item, w2Item]
      .filter((w) => w.name.trim() || w.address.trim() || w.mobile.trim())
      .map((w) => ({
        name: w.name,
        address: w.address,
        phone: w.mobile,
      }));

  // ---------------- CALLBACK REQUEST ----------------
  if (w1.kind === 'callback_request') {
    const chosenState = w1.stateName === 'Other' ? w1.customState : w1.stateName;
    const patch = {
      subMode: w1.subMode,
      selectedItem: w1.selectedItem,
      categoryLabel: w1.categoryLabel,
      fullName: w1.fullName,
      mobile: w1.mobile,
      email: w1.email,
      pincode: w1.pincode,
      state: chosenState,
      stateName: w1.stateName,
      customState: w1.customState,
      district: w1.district,
      relatedQuestion: w1.relatedQuestion,
      relatedAnswer: w1.relatedAnswer,
      ...extraFieldsMap,
    };
    const labelUpdates = buildLabelUpdates([
      [['Full Name', 'Applicant Full Name', 'Name'], w1.fullName],
      [['Mobile Number', 'Mobile', 'Phone', 'Contact Number'], w1.mobile],
      [['Email Address', 'Email'], w1.email],
      [['Pincode', 'PIN Code'], w1.pincode],
      [['State', 'Selected State / Union Territory'], chosenState],
      [['District', 'City / District'], w1.district],
      [['Selected Item', 'Service Title'], w1.selectedItem],
      [['Requirement Details', 'Additional Notes'], w1.relatedAnswer],
    ]);
    return {
      ...baseOrder,
      formName: w1.selectedItem || baseOrder.formName,
      state: chosenState || baseOrder.state,
      clientName: w1.fullName || baseOrder.clientName,
      clientPhone: w1.mobile || baseOrder.clientPhone,
      clientEmail: w1.email || baseOrder.clientEmail,
      registrationData: baseOrder.registrationData
        ? {
            ...baseOrder.registrationData,
            serviceTitle: w1.selectedItem,
            applicantName: w1.fullName,
            contactNumber: w1.mobile,
            email: w1.email,
            officerNotes: w1.relatedAnswer,
            extraFields: {
              ...(baseOrder.registrationData.extraFields || {}),
              ...extraFieldsMap,
            },
          }
        : baseOrder.registrationData,
      rawPayload: syncNestedRawContainers(prevRaw, patch, labelUpdates),
      updatedAt: nowIso,
    };
  }

  // ---------------- SERVICE FORM ----------------
  if (w1.kind === 'service_form') {
    const prevReg = baseOrder.registrationData;
    const updatedChecklist = w1.documentChecklist.map((d) => ({
      id: d.id,
      label: d.label,
      required: false,
      uploaded: d.checked,
      verified: d.checked,
    }));

    const updatedRegData = {
      serviceType: w1.categoryTitle || prevReg?.serviceType || baseOrder.formType,
      serviceTitle: w1.selectedTitle || prevReg?.serviceTitle || baseOrder.formName,
      applicantName: w1.name,
      panNumber: w1.panNumber,
      aadhaarNumber: prevReg?.aadhaarNumber || '',
      contactNumber: w1.phone,
      email: w1.email,
      businessName: w1.businessName || prevReg?.businessName,
      constitutionType: prevReg?.constitutionType || 'Proprietorship',
      businessAddress: w1.businessAddress || w1.taxAddress || w1.otherFilingAddress || prevReg?.businessAddress,
      annualTurnover: prevReg?.annualTurnover,
      taxYearOrAssessmentYear: w1.assessmentYear,
      vehicleDetails:
        w1.categoryId === 'insurance'
          ? {
              registrationNumber: w1.vehicleNumber,
              vehicleMakeModel: prevReg?.vehicleDetails?.vehicleMakeModel || w1.selectedTitle,
              manufacturingYear: prevReg?.vehicleDetails?.manufacturingYear || '',
              chassisNumber: w1.chassisNumber,
              policyType: (w1.policyType === 'third_party'
                ? 'Third Party Zero-Dep'
                : 'Comprehensive') as 'Comprehensive' | 'Third Party Zero-Dep',
            }
          : prevReg?.vehicleDetails,
      documentChecklist: updatedChecklist.length > 0 ? updatedChecklist : prevReg?.documentChecklist || [],
      officerNotes: w1.generalDetails || w1.whichFilingDetails || w1.insuranceNotes || prevReg?.officerNotes,
      filingAckNumber: prevReg?.filingAckNumber,
      extraFields: {
        ...(prevReg?.extraFields || {}),
        gstin: w1.gstin,
        gstFrequency: w1.gstFrequency,
        selectedMonths: w1.selectedMonths,
        selectedQuarter: w1.selectedQuarter,
        incomeSource: w1.incomeSource,
        engineNumber: w1.engineNumber,
        policyExpired: w1.policyExpired,
        businessActivity: w1.businessActivity,
        ...extraFieldsMap,
      },
    };

    const patch = {
      categoryId: w1.categoryId,
      categoryTitle: w1.categoryTitle,
      selectedTitle: w1.selectedTitle,
      name: w1.name,
      phone: w1.phone,
      email: w1.email,
      vehicleNumber: w1.vehicleNumber,
      chassisNumber: w1.chassisNumber,
      engineNumber: w1.engineNumber,
      policyExpired: w1.policyExpired,
      policyType: w1.policyType,
      insuranceNotes: w1.insuranceNotes,
      gstin: w1.gstin,
      gstFrequency: w1.gstFrequency,
      selectedMonths: w1.selectedMonths,
      selectedQuarter: w1.selectedQuarter,
      panNumber: w1.panNumber,
      assessmentYear: w1.assessmentYear,
      incomeSource: w1.incomeSource,
      taxAddress: w1.taxAddress,
      otherFilingAddress: w1.otherFilingAddress,
      whichFilingDetails: w1.whichFilingDetails,
      businessName: w1.businessName,
      businessActivity: w1.businessActivity,
      businessAddress: w1.businessAddress,
      generalDetails: w1.generalDetails,
      documentChecklist: w1.documentChecklist,
      ...extraFieldsMap,
    };

    const labelUpdates = buildLabelUpdates([
      [['Full Name', 'Applicant Name', 'Name'], w1.name],
      [['Phone', 'Mobile Number', 'Contact Number'], w1.phone],
      [['Email', 'Email Address'], w1.email],
      [['PAN Number', 'Income Tax PAN'], w1.panNumber],
      [['GSTIN'], w1.gstin],
      [['Business Name', 'Trade Name'], w1.businessName],
      [['Business Address', 'Address', 'Tax Address'], w1.businessAddress || w1.taxAddress || w1.otherFilingAddress],
      [['Vehicle Registration Number', 'Vehicle Number'], w1.vehicleNumber],
      [['Chassis Number'], w1.chassisNumber],
      [['Engine Number'], w1.engineNumber],
      [['Assessment Year'], w1.assessmentYear],
    ]);

    return {
      ...baseOrder,
      formName: w1.selectedTitle || baseOrder.formName,
      clientName: w1.name || baseOrder.clientName,
      clientPhone: w1.phone || baseOrder.clientPhone,
      clientEmail: w1.email || baseOrder.clientEmail,
      registrationData: updatedRegData,
      rawPayload: syncNestedRawContainers(prevRaw, patch, labelUpdates),
      updatedAt: nowIso,
    };
  }

  // ---------------- GST NOC ----------------
  if (w1.kind === 'gst_noc') {
    const activeStamp =
      w1.stampValue === -1
        ? Number(w1.customStampValue) || baseOrder.stampDutyValue || 100
        : w1.stampValue;

    const updatedLegalData: LegalOrderData = {
      ...(baseOrder.legalData || ({} as LegalOrderData)),
      documentType: baseOrder.legalData?.documentType || 'noc_gst',
      documentTitle: w1.docTitle,
      stampDutyAmount: activeStamp,
      state: w1.selectedState,
      executionDate: baseOrder.legalData?.executionDate || '',
      executionPlace: baseOrder.legalData?.executionPlace || '',
      party1: {
        ...(baseOrder.legalData?.party1 || {}),
        fullName: w1.landlordName,
        relativeName: w1.landlordFatherName,
        pan: w1.landlordPan,
        phone: w1.landlordMobile,
        email: w1.landlordEmail,
        address: w1.landlordAddress,
      },
      party2: {
        ...(baseOrder.legalData?.party2 || {}),
        fullName: w1.proposedTradeName || w1.legalBusinessName || w1.applicantName,
        pan: w1.granteePan,
        phone: baseOrder.legalData?.party2?.phone || w1.shippingPhone || '',
        email: w1.granteeEmail,
        address: w1.granteeAddress,
      },
      propertyDetails: {
        ...(baseOrder.legalData?.propertyDetails || {}),
        premisesType: w1.premisesType,
        fullAddress: w1.premisesAddress,
      },
      clauses: w1.customGstClauses.map((c) => ({
        id: c.id,
        title: c.header,
        body: c.description,
        isCustom: true,
      })),
      extraFields: {
        ...(baseOrder.legalData?.extraFields || {}),
        ...w1,
        ...extraFieldsMap,
      },
    };

    const patch = {
      ...w1,
      documentTitle: w1.docTitle,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: w1.stampCostBorneBy,
      paidBy: w1.stampCostBorneBy,
      party1: updatedLegalData.party1,
      party2: updatedLegalData.party2,
      propertyDetails: updatedLegalData.propertyDetails,
      ...extraFieldsMap,
    };

    const labelUpdates = buildLabelUpdates([
      [['Document Title', 'Form Name'], w1.docTitle],
      [['Selected State / Union Territory', 'State', 'Execution State'], w1.selectedState],
      [['Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
      [['Stamp Duty Paid By', 'Stamp Cost Borne By'], w1.stampCostBorneBy],
      [['Landlord Full Legal Name', 'Landlord Name', 'First Party Full Legal Name', 'Owner Name'], w1.landlordName],
      [['Landlord Father / Husband Name', 'Landlord Father Name'], w1.landlordFatherName],
      [['Landlord PAN', 'First Party PAN'], w1.landlordPan],
      [['Landlord Mobile', 'Landlord Phone', 'First Party Mobile'], w1.landlordMobile],
      [['Landlord Email', 'First Party Email'], w1.landlordEmail],
      [['Landlord Permanent Address', 'Landlord Address', 'First Party Address'], w1.landlordAddress],
      [['Applicant Name', 'Second Party Full Legal Name', 'Legal Business Name'], w1.proposedTradeName || w1.legalBusinessName || w1.applicantName],
      [['Proposed Trade Name'], w1.proposedTradeName],
      [['Legal Business Name'], w1.legalBusinessName],
      [['Grantee PAN', 'Second Party PAN'], w1.granteePan],
      [['Grantee Email', 'Second Party Email'], w1.granteeEmail],
      [['Grantee Address', 'Second Party Address'], w1.granteeAddress],
      [['Premises Type', 'Property Type'], w1.premisesType],
      [['Premises Address', 'Property Address', 'Complete Premises Address'], w1.premisesAddress],
    ]);

    return {
      ...baseOrder,
      formName: w1.docTitle || baseOrder.formName,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: w1.stampCostBorneBy,
      clientName: w1.landlordName || baseOrder.clientName,
      clientPhone: w1.landlordMobile || baseOrder.clientPhone,
      clientEmail: w1.landlordEmail || baseOrder.clientEmail,
      legalData: updatedLegalData,
      rawPayload: syncNestedRawContainers(prevRaw, patch, labelUpdates),
      updatedAt: nowIso,
    };
  }

  // ---------------- COMMERCIAL NOC ----------------
  if (w1.kind === 'commercial_noc') {
    const activeStamp =
      w1.stampValue === -1
        ? Number(w1.customStampValue) || baseOrder.stampDutyValue || 100
        : w1.stampValue;
    const witnesses = toLegalWitnesses(w1.witness1, w1.witness2);

    const updatedLegalData: LegalOrderData = {
      ...(baseOrder.legalData || ({} as LegalOrderData)),
      documentType: baseOrder.legalData?.documentType || 'noc_commercial',
      documentTitle: w1.docTitle,
      stampDutyAmount: activeStamp,
      state: w1.selectedState,
      executionDate: baseOrder.legalData?.executionDate || '',
      executionPlace: baseOrder.legalData?.executionPlace || '',
      party1: {
        ...(baseOrder.legalData?.party1 || {}),
        fullName: w1.landlordName,
        relativeName: w1.landlordFatherName,
        age: w1.landlordDobOrAge,
        pan: w1.landlordPan,
        phone: w1.landlordMobile,
        email: w1.landlordEmail,
        address: w1.landlordAddress,
      },
      party2: {
        ...(baseOrder.legalData?.party2 || {}),
        fullName: w1.proposedBusinessName || w1.granteeLegalName || w1.granteeSignatoryName,
        relativeName: w1.granteeSignatoryFatherName,
        pan: w1.granteePan,
        phone: baseOrder.legalData?.party2?.phone || w1.shippingPhone || '',
        email: w1.granteeEmail,
        address: w1.granteeAddress,
      },
      propertyDetails: {
        ...(baseOrder.legalData?.propertyDetails || {}),
        premisesType: w1.propertyClassification,
        fullAddress: w1.premisesAddress,
      },
      clauses: w1.customNocClauses.map((c) => ({
        id: c.id,
        title: c.header,
        body: c.description,
        isCustom: true,
      })),
      witnesses,
      extraFields: {
        ...(baseOrder.legalData?.extraFields || {}),
        ...w1,
        ...extraFieldsMap,
      },
    };

    const patch = {
      ...w1,
      documentTitle: w1.docTitle,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: w1.stampCostBorneBy,
      paidBy: w1.stampCostBorneBy,
      party1: updatedLegalData.party1,
      party2: updatedLegalData.party2,
      propertyDetails: updatedLegalData.propertyDetails,
      witnesses: [w1.witness1, w1.witness2],
      witness1Name: w1.witness1.name,
      witness1Address: w1.witness1.address,
      witness1Mobile: w1.witness1.mobile,
      witness2Name: w1.witness2.name,
      witness2Address: w1.witness2.address,
      witness2Mobile: w1.witness2.mobile,
      ...extraFieldsMap,
    };

    const labelUpdates = buildLabelUpdates([
      [['Document Title', 'Form Name'], w1.docTitle],
      [['Selected State / Union Territory', 'State', 'Execution State'], w1.selectedState],
      [['Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
      [['Stamp Duty Paid By', 'Stamp Cost Borne By'], w1.stampCostBorneBy],
      [['Landlord Full Legal Name', 'Landlord Name', 'First Party Full Legal Name'], w1.landlordName],
      [['Landlord Father / Husband Name', 'Landlord Father Name'], w1.landlordFatherName],
      [['Landlord Age / DOB', 'Landlord DOB / Age'], w1.landlordDobOrAge],
      [['Landlord PAN', 'First Party PAN'], w1.landlordPan],
      [['Landlord Mobile', 'First Party Mobile'], w1.landlordMobile],
      [['Landlord Email', 'First Party Email'], w1.landlordEmail],
      [['Landlord Address', 'First Party Address'], w1.landlordAddress],
      [['Proposed Business Name', 'Second Party Full Legal Name', 'Grantee Legal Name'], w1.proposedBusinessName || w1.granteeLegalName || w1.granteeSignatoryName],
      [['Grantee PAN', 'Second Party PAN'], w1.granteePan],
      [['Grantee Email', 'Second Party Email'], w1.granteeEmail],
      [['Grantee Address', 'Second Party Address'], w1.granteeAddress],
      [['Property Classification', 'Premises Type'], w1.propertyClassification],
      [['Premises Address', 'Property Address'], w1.premisesAddress],
      [['Witness 1 Name'], w1.witness1.name],
      [['Witness 1 Address'], w1.witness1.address],
      [['Witness 1 Mobile'], w1.witness1.mobile],
      [['Witness 2 Name'], w1.witness2.name],
      [['Witness 2 Address'], w1.witness2.address],
      [['Witness 2 Mobile'], w1.witness2.mobile],
    ]);

    return {
      ...baseOrder,
      formName: w1.docTitle || baseOrder.formName,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: w1.stampCostBorneBy,
      clientName: w1.landlordName || baseOrder.clientName,
      clientPhone: w1.landlordMobile || baseOrder.clientPhone,
      clientEmail: w1.landlordEmail || baseOrder.clientEmail,
      legalData: updatedLegalData,
      rawPayload: syncNestedRawContainers(prevRaw, patch, labelUpdates),
      updatedAt: nowIso,
    };
  }

  // ---------------- RENT & LEASE ----------------
  if (w1.kind === 'rent_lease') {
    const activeStamp =
      w1.stampValue === -1
        ? Number(w1.customStampValue) || baseOrder.stampDutyValue || 100
        : w1.stampValue;
    const isComm = w1.docCategory === 'commercial';
    const p2Name = isComm ? w1.commCompanyName || w1.commSignatoryName : w1.tenantName;
    const p2Phone = isComm ? w1.commMobile : w1.tenantMobile;
    const p2Email = isComm ? w1.commEmail : w1.tenantEmail;
    const p2Addr = isComm ? w1.commRegisteredAddress : w1.tenantAddress;
    const p2Pan = isComm ? w1.commPan : w1.tenantPan;
    const witnesses = toLegalWitnesses(w1.witness1, w1.witness2);

    const updatedLegalData: LegalOrderData = {
      ...(baseOrder.legalData || ({} as LegalOrderData)),
      documentType: baseOrder.legalData?.documentType || 'rental_11_months',
      documentTitle: w1.docTitle,
      stampDutyAmount: activeStamp,
      state: w1.selectedState,
      executionDate: baseOrder.legalData?.executionDate || w1.leaseStartDate || '',
      executionPlace: baseOrder.legalData?.executionPlace || '',
      party1: {
        ...(baseOrder.legalData?.party1 || {}),
        fullName: w1.landlordName,
        relativeName: w1.landlordFatherName,
        age: w1.landlordDob,
        pan: w1.landlordPan,
        phone: w1.landlordMobile,
        email: w1.landlordEmail,
        address: w1.landlordAddress,
      },
      party2: {
        ...(baseOrder.legalData?.party2 || {}),
        fullName: p2Name,
        relativeName: isComm ? w1.commSignatoryFatherName : w1.tenantFatherName,
        age: w1.tenantDob,
        pan: p2Pan,
        phone: p2Phone,
        email: p2Email,
        address: p2Addr,
      },
      propertyDetails: {
        ...(baseOrder.legalData?.propertyDetails || {}),
        premisesType: w1.propertyType,
        fullAddress: w1.propertyAddress,
        monthlyRentOrConsideration: w1.monthlyRent,
        securityDeposit: w1.securityDeposit,
        lockInPeriodMonths: w1.lockInPeriod === 'Yes' ? w1.lockInDuration : '',
        agreementDurationMonths:
          w1.leaseTenure === 'Custom' ? w1.customTenure : w1.leaseTenure,
        noticePeriodDays: w1.noticePeriod,
      },
      clauses: w1.customClauses.map((c) => ({
        id: c.id,
        title: c.header,
        body: c.description,
        isCustom: true,
      })),
      witnesses,
      extraFields: {
        ...(baseOrder.legalData?.extraFields || {}),
        ...w1,
        ...extraFieldsMap,
      },
    };

    const patch = {
      ...w1,
      documentTitle: w1.docTitle,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: w1.stampCostBorneBy,
      paidBy: w1.stampCostBorneBy,
      party1: updatedLegalData.party1,
      party2: updatedLegalData.party2,
      propertyDetails: updatedLegalData.propertyDetails,
      witnesses: [w1.witness1, w1.witness2],
      witness1Name: w1.witness1.name,
      witness1Address: w1.witness1.address,
      witness1Mobile: w1.witness1.mobile,
      witness2Name: w1.witness2.name,
      witness2Address: w1.witness2.address,
      witness2Mobile: w1.witness2.mobile,
      occupantDetails: w1.coOccupants,
      ...extraFieldsMap,
    };

    const labelUpdates = buildLabelUpdates([
      [['Document Title', 'Form Name'], w1.docTitle],
      [['Selected State / Union Territory', 'State', 'Execution State'], w1.selectedState],
      [['Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
      [['Stamp Duty Paid By', 'Stamp Cost Borne By'], w1.stampCostBorneBy],
      [['Landlord Full Legal Name', 'Landlord Name', 'First Party Full Legal Name'], w1.landlordName],
      [['Landlord Father / Husband Name', 'Landlord Father Name'], w1.landlordFatherName],
      [['Landlord DOB / Age', 'Landlord Age / DOB'], w1.landlordDob],
      [['Landlord PAN', 'First Party PAN'], w1.landlordPan],
      [['Landlord Mobile', 'First Party Mobile'], w1.landlordMobile],
      [['Landlord Email', 'First Party Email'], w1.landlordEmail],
      [['Landlord Address', 'First Party Address'], w1.landlordAddress],
      [['Tenant Full Legal Name', 'Tenant Name', 'Second Party Full Legal Name'], p2Name],
      [['Tenant Father / Husband Name', 'Tenant Father Name'], isComm ? w1.commSignatoryFatherName : w1.tenantFatherName],
      [['Tenant DOB / Age', 'Tenant Age / DOB'], w1.tenantDob],
      [['Tenant PAN', 'Second Party PAN'], p2Pan],
      [['Tenant Mobile', 'Second Party Mobile'], p2Phone],
      [['Tenant Email', 'Second Party Email'], p2Email],
      [['Tenant Permanent Address', 'Tenant Address', 'Second Party Address'], p2Addr],
      [['Property Type', 'Premises Type'], w1.propertyType],
      [['Property Address', 'Rented Premises Address'], w1.propertyAddress],
      [['Monthly Rent', 'Monthly Rent (INR)'], w1.monthlyRent],
      [['Security Deposit', 'Security Deposit (INR)'], w1.securityDeposit],
      [['Lease Start Date', 'Start Date'], w1.leaseStartDate],
      [['Lease Tenure', 'Agreement Duration'], w1.leaseTenure === 'Custom' ? w1.customTenure : w1.leaseTenure],
      [['Notice Period', 'Notice Period (Days)'], w1.noticePeriod],
      [['Witness 1 Name'], w1.witness1.name],
      [['Witness 1 Address'], w1.witness1.address],
      [['Witness 1 Mobile'], w1.witness1.mobile],
      [['Witness 2 Name'], w1.witness2.name],
      [['Witness 2 Address'], w1.witness2.address],
      [['Witness 2 Mobile'], w1.witness2.mobile],
    ]);

    return {
      ...baseOrder,
      formName: w1.docTitle || baseOrder.formName,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: w1.stampCostBorneBy,
      clientName: w1.landlordName || baseOrder.clientName,
      clientPhone: w1.landlordMobile || baseOrder.clientPhone,
      clientEmail: w1.landlordEmail || baseOrder.clientEmail,
      legalData: updatedLegalData,
      rawPayload: syncNestedRawContainers(prevRaw, patch, labelUpdates),
      updatedAt: nowIso,
    };
  }

  // ---------------- DOCUMENT WIZARD ----------------
  const activeStamp =
    w1.stampValue === -1
      ? Number(w1.customStampValue) || baseOrder.stampDutyValue || 100
      : w1.stampValue;
  const p1DisplayName =
    w1.firstPartyType === 'Company / Firm'
      ? w1.firstPartyCompanyName || w1.firstPartyName
      : w1.firstPartyName;
  const p2DisplayName =
    w1.secondPartyType === 'Company / Firm'
      ? w1.secondPartyCompanyName || w1.secondPartyName
      : w1.secondPartyName;
  const witnesses = toLegalWitnesses(w1.witness1, w1.witness2);

  const nonCustomClauses = (baseOrder.legalData?.clauses || []).filter(
    (c) => !c.isCustom
  );
  const customTermsAsClauses: DocumentClause[] = w1.customTerms
    .filter((t) => t.title.trim() || t.description.trim())
    .map((t) => ({
      id: t.id,
      title: t.title || 'Custom Covenant',
      body: t.description,
      isCustom: true,
    }));

  const updatedLegalData: LegalOrderData = {
    ...(baseOrder.legalData || ({} as LegalOrderData)),
    documentType: baseOrder.legalData?.documentType || baseOrder.formType || 'custom_document',
    documentTitle: w1.selectedDocTitle,
    stampDutyAmount: activeStamp,
    state: w1.selectedState,
    executionDate:
      baseOrder.legalData?.executionDate ||
      w1.usedElectronicsDetails.handoverDate ||
      '',
    executionPlace:
      baseOrder.legalData?.executionPlace ||
      w1.usedElectronicsDetails.handoverCity ||
      w1.nameChangeDetails.verificationCity ||
      '',
    party1: {
      ...(baseOrder.legalData?.party1 || {}),
      fullName: p1DisplayName,
      relativeName: w1.firstPartyFatherName,
      age: w1.firstPartyDobOrAge,
      pan: w1.firstPartyPan,
      phone: w1.firstPartyMobile,
      email: w1.firstPartyEmail,
      address: w1.firstPartyAddress,
      pincode: w1.firstPartyAddressDetails?.pincode || baseOrder.legalData?.party1?.pincode || '',
    },
    ...(p2DisplayName || w1.secondPartyMobile || w1.secondPartyEmail || w1.secondPartyAddress
      ? {
          party2: {
            ...(baseOrder.legalData?.party2 || {}),
            fullName: p2DisplayName,
            relativeName: w1.secondPartyFatherName,
            age: w1.secondPartyDobOrAge,
            pan: w1.secondPartyPan,
            phone: w1.secondPartyMobile,
            email: w1.secondPartyEmail,
            address: w1.secondPartyAddress,
            pincode: w1.secondPartyAddressDetails?.pincode || baseOrder.legalData?.party2?.pincode || '',
          },
        }
      : {}),
    clauses: [...nonCustomClauses, ...customTermsAsClauses],
    witnesses,
    extraFields: {
      ...(baseOrder.legalData?.extraFields || {}),
      ...w1,
      ...extraFieldsMap,
    },
  };

  const patch = {
    ...w1,
    selectedDocTitle: w1.selectedDocTitle,
    documentTitle: w1.selectedDocTitle,
    selectedState: w1.selectedState,
    state: w1.selectedState,
    stampValue: activeStamp,
    stampDutyValue: activeStamp,
    stampDutyPaidBy: w1.stampCostBorneBy,
    paidBy: w1.stampCostBorneBy,
    firstPartyEntityType: w1.firstPartyType === 'Company / Firm' ? 'Company' : 'Individual',
    secondPartyEntityType: w1.secondPartyType === 'Company / Firm' ? 'Company' : 'Individual',
    party1: updatedLegalData.party1,
    ...(updatedLegalData.party2 ? { party2: updatedLegalData.party2 } : {}),
    witnesses: [w1.witness1, w1.witness2],
    witness1Name: w1.witness1.name,
    witness1Address: w1.witness1.address,
    witness1Mobile: w1.witness1.mobile,
    witness2Name: w1.witness2.name,
    witness2Address: w1.witness2.address,
    witness2Mobile: w1.witness2.mobile,
    deliveryType: w1.deliveryPreference,
    ...extraFieldsMap,
  };

  const labelUpdates = buildLabelUpdates([
    [['Document Title', 'Form Name', 'Selected Document'], w1.selectedDocTitle],
    [['Selected State / Union Territory', 'State', 'Execution State'], w1.selectedState],
    [['Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
    [['Stamp Duty Paid By', 'Stamp Cost Borne By'], w1.stampCostBorneBy],
    [['Stamp Paper Override / Procurement Mode', 'Stamp Paper Procurement Mode'], w1.stampProcurementMode],
    [['First Party Full Legal Name', 'First Party Name', 'Deponent Full Legal Name', 'Applicant Full Name'], p1DisplayName],
    [['First Party Entity Type', 'Entity Type'], w1.firstPartyType === 'Company / Firm' ? 'Company' : 'Individual'],
    [['First Party Father / Husband Name', 'Father / Husband Name'], w1.firstPartyFatherName],
    [['First Party Age / DOB', 'Age / DOB', 'Date of Birth / Age'], w1.firstPartyDobOrAge],
    [['First Party PAN', 'Income Tax PAN', 'PAN Number'], w1.firstPartyPan],
    [['First Party Mobile', 'Registered Phone', 'Phone', 'Mobile Number'], w1.firstPartyMobile],
    [['First Party Email', 'Email Address', 'Email'], w1.firstPartyEmail],
    [['First Party Full Address', 'Full Address', 'Residential Address'], w1.firstPartyAddress],
    [['Second Party Full Legal Name', 'Second Party Name'], p2DisplayName],
    [['Second Party Entity Type'], w1.secondPartyType === 'Company / Firm' ? 'Company' : 'Individual'],
    [['Second Party Father / Husband Name'], w1.secondPartyFatherName],
    [['Second Party Age / DOB'], w1.secondPartyDobOrAge],
    [['Second Party PAN'], w1.secondPartyPan],
    [['Second Party Mobile'], w1.secondPartyMobile],
    [['Second Party Email'], w1.secondPartyEmail],
    [['Second Party Full Address', 'Second Party Address'], w1.secondPartyAddress],
    [['Witness 1 Name'], w1.witness1.name],
    [['Witness 1 Address'], w1.witness1.address],
    [['Witness 1 Mobile'], w1.witness1.mobile],
    [['Witness 2 Name'], w1.witness2.name],
    [['Witness 2 Address'], w1.witness2.address],
    [['Witness 2 Mobile'], w1.witness2.mobile],
    [['Verification Date', 'Execution Date'], updatedLegalData.executionDate],
    [['Verification Place', 'Execution Place'], updatedLegalData.executionPlace],
  ]);

  return {
    ...baseOrder,
    formName: w1.selectedDocTitle || baseOrder.formName,
    state: w1.selectedState,
    stampDutyPaidBy: w1.stampCostBorneBy,
    stampDutyValue: activeStamp,
    clientName: p1DisplayName || baseOrder.clientName,
    clientPhone: w1.firstPartyMobile || baseOrder.clientPhone,
    clientEmail: w1.firstPartyEmail || baseOrder.clientEmail,
    legalData: updatedLegalData,
    rawPayload: syncNestedRawContainers(prevRaw, patch, labelUpdates),
    updatedAt: nowIso,
  };
}
