import { DocumentClause, LegalOrderData, Order } from '../../types';
import {
  extractCompleteOrderInspection,
  extractNestedOrderContext,
  humanizeFieldName,
  isValueEmpty,
  normalizeKey,
} from '../../utils/formFieldExtractor';
import {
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
  W1CommercialNocState,
  W1CoOccupant,
  W1CoOwner,
  W1CustomClause,
  W1FormKind,
  W1FormState,
  W1RentLeaseState,
  W1WitnessState,
} from './orderFormTypes';
import {
  COMPANY_DESIGNATION_OPTIONS,
  DEFAULT_COMPANY_ENTITY_DETAILS,
} from './CompanyEntityFields';
import { DEFAULT_AGREEMENT_VALIDITY } from './AgreementValiditySection';
import { DEFAULT_LATE_PAYMENT_FEES } from './LatePaymentFeesSection';
import {
  BoundaryPlaceType,
  createEmptyBoundaryValue,
  createInitialPropertyBoundaries,
  formatSingleBoundary,
  PropertyBoundariesState,
  SingleBoundaryValue,
} from './PropertyBoundariesSection';
import {
  ANTI_RAGGING_MINOR_DECLARE_TEXT,
  AntiRaggingParentRelation,
} from './page4/AntiRaggingRolePage';
import { MINOR_GUARDIAN_DECLARE_TEXT } from './page4/NameChangeMinorGuardianPage';

function isRecord(v: unknown): v is Record<string, any> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function asStr(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return '';
  const s = String(v).trim();
  if (
    !s ||
    /^not\s*(provided|filled|applicable|available|specified)$/i.test(s) ||
    s === '—'
  ) {
    return '';
  }
  return s;
}

function asBool(v: unknown, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const low = v.trim().toLowerCase();
    if (
      ['true', 'yes', '1', 'checked', 'confirmed', 'accepted'].includes(low)
    ) {
      return true;
    }
    if (['false', 'no', '0', 'unchecked'].includes(low)) return false;
  }
  return fallback;
}

function asNumber(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[^0-9.-]/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

function asOptNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === 'string' && v.trim()) {
    const cleaned = v.replace(/[^0-9.-]/g, '');
    if (!cleaned) return undefined;
    const n = Number(cleaned);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return undefined;
}

function deepMergeDefined<T extends Record<string, any>>(
  base: T,
  patch: unknown
): T {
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

function subVal(obj: unknown, ...keys: string[]): any {
  if (!isRecord(obj)) return undefined;
  for (const k of keys) {
    const val = obj[k];
    if (val !== undefined && val !== null && val !== '') {
      return val;
    }
  }
  return undefined;
}

function subStr(obj: unknown, ...keys: string[]): string {
  if (!isRecord(obj)) return '';
  for (const k of keys) {
    const s = asStr(obj[k]);
    if (s) return s;
  }
  return '';
}

function subBool(
  obj: unknown,
  keys: string[],
  fallback?: boolean
): boolean | undefined {
  if (!isRecord(obj)) return fallback;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
      return asBool(obj[k], fallback ?? false);
    }
  }
  return fallback;
}

function parseDeliveryPreference(
  rawVal: unknown
): 'digital' | 'physical' | 'hybrid' {
  const low = asStr(rawVal).toLowerCase();
  if (
    low.includes('hybrid') ||
    low.includes('mixed') ||
    low.includes('both') ||
    low.includes('standard')
  ) {
    return 'hybrid';
  }
  if (
    low.includes('physical') ||
    low.includes('courier') ||
    low.includes('speed post')
  ) {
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
  if (isRecord(v) && (v.dataUrl || v.url || v.name || v.fileName || v.base64Content)) {
    return {
      fileName: asStr(v.fileName || v.name) || 'Attached Document',
      mimeType: asStr(v.mimeType || v.fileType || v.type) || 'application/octet-stream',
      sizeBytes:
        typeof v.sizeBytes === 'number'
          ? v.sizeBytes
          : typeof v.fileSize === 'number'
          ? v.fileSize
          : typeof v.size === 'number'
          ? v.size
          : 0,
      dataUrl: asStr(v.dataUrl || v.url || v.base64Content),
      fieldLabel: asStr(v.fieldLabel || v.documentLabel) || undefined,
    };
  }
  if (typeof v === 'string' && v.trim()) {
    const trimmed = v.trim();
    const isUrlOrData =
      trimmed.startsWith('data:') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('/');
    return {
      fileName: isUrlOrData
        ? trimmed.split('/').pop() || 'Attached Document'
        : trimmed,
      mimeType: 'application/octet-stream',
      sizeBytes: 0,
      dataUrl: isUrlOrData ? trimmed : '',
    };
  }
  return null;
}

function extractPricingSummary(
  ...sources: unknown[]
): {
  stamp?: number;
  effectiveStamp?: number;
  eSign?: number;
  govtPurchasing?: number;
  platformFee?: number;
  courierFee?: number;
  totalPayable?: number;
} | null {
  let merged: Record<string, any> = {};
  for (let i = sources.length - 1; i >= 0; i--) {
    if (isRecord(sources[i])) {
      merged = deepMergeDefined(merged, sources[i]);
    }
  }
  if (Object.keys(merged).length === 0) return null;
  const stamp = asOptNumber(merged.stamp ?? merged.effectiveStamp);
  const effectiveStamp = asOptNumber(merged.effectiveStamp ?? merged.stamp);
  const eSign = asOptNumber(merged.eSign);
  const govtPurchasing = asOptNumber(merged.govtPurchasing);
  const platformFee = asOptNumber(merged.platformFee);
  const courierFee = asOptNumber(merged.courierFee);
  const totalPayable = asOptNumber(merged.totalPayable);

  if (
    stamp === undefined &&
    effectiveStamp === undefined &&
    eSign === undefined &&
    govtPurchasing === undefined &&
    platformFee === undefined &&
    courierFee === undefined &&
    totalPayable === undefined
  ) {
    return null;
  }

  return {
    ...(stamp !== undefined ? { stamp } : {}),
    ...(effectiveStamp !== undefined ? { effectiveStamp } : {}),
    ...(eSign !== undefined ? { eSign } : {}),
    ...(govtPurchasing !== undefined ? { govtPurchasing } : {}),
    ...(platformFee !== undefined ? { platformFee } : {}),
    ...(courierFee !== undefined ? { courierFee } : {}),
    ...(totalPayable !== undefined ? { totalPayable } : {}),
  };
}

function normalizeStampDenomination(
  amount: number,
  allowedPills: number[]
): { stampValue: number; customStampValue: string } {
  const rounded = Math.round(Number(amount) || 0);
  if (allowedPills.includes(rounded)) {
    return { stampValue: rounded, customStampValue: '' };
  }
  if (rounded > 0) {
    return { stampValue: -1, customStampValue: String(rounded) };
  }
  return { stampValue: allowedPills[2] || 100, customStampValue: '' };
}

function resolveDesignationPair(
  rawDesignation: string,
  fallbackDesignation = 'Authorized Signatory'
): { designation: string; customDesignation: string } {
  const clean = asStr(rawDesignation);
  if (!clean) {
    return { designation: fallbackDesignation, customDesignation: '' };
  }
  const exact = COMPANY_DESIGNATION_OPTIONS.find(
    (opt) => opt.toLowerCase() === clean.toLowerCase()
  );
  if (exact) {
    return { designation: exact, customDesignation: '' };
  }
  return { designation: 'Other', customDesignation: clean };
}

function normalizeDocWizardPaidBy(
  rawVal: string
): { stampCostBorneBy: string; customSplitText: string } {
  const clean = asStr(rawVal);
  const low = clean.toLowerCase();
  if (!clean) {
    return { stampCostBorneBy: 'First Party', customSplitText: '' };
  }
  if (
    low.includes('50') ||
    low.includes('shared') ||
    low.includes('split') ||
    low.includes('both') ||
    low.includes('equal')
  ) {
    return { stampCostBorneBy: '50-50%', customSplitText: '' };
  }
  if (low.includes('second')) {
    return { stampCostBorneBy: 'Second Party', customSplitText: '' };
  }
  if (low.includes('first')) {
    return { stampCostBorneBy: 'First Party', customSplitText: '' };
  }
  return { stampCostBorneBy: 'First Party', customSplitText: clean };
}

function normalizeRentLeasePaidBy(
  rawVal: string,
  explicitCustomSplit = ''
): { stampCostBorneBy: string; customSplitText: string } {
  const clean = asStr(rawVal);
  const low = clean.toLowerCase();
  const allowed = [
    'First Party (Landlord)',
    'Second Party (Tenant)',
    '50-50% Split',
    'Other / Mutually Decided',
  ];
  const exact = allowed.find((opt) => opt.toLowerCase() === low);
  if (exact) {
    return {
      stampCostBorneBy: exact,
      customSplitText: exact === 'Other / Mutually Decided' ? explicitCustomSplit : '',
    };
  }
  if (!clean) {
    return { stampCostBorneBy: 'First Party (Landlord)', customSplitText: explicitCustomSplit };
  }
  if (low.includes('50') || low.includes('shared') || low.includes('equal') || low === '50-50% split') {
    return { stampCostBorneBy: '50-50% Split', customSplitText: '' };
  }
  if (low.includes('second') || low.includes('tenant')) {
    return { stampCostBorneBy: 'Second Party (Tenant)', customSplitText: '' };
  }
  if (low.includes('first') || low.includes('landlord')) {
    return { stampCostBorneBy: 'First Party (Landlord)', customSplitText: '' };
  }
  if (low.includes('custom split') || low.includes('other')) {
    return { stampCostBorneBy: 'Other / Mutually Decided', customSplitText: explicitCustomSplit };
  }
  return {
    stampCostBorneBy: 'Other / Mutually Decided',
    customSplitText: explicitCustomSplit || clean,
  };
}

function normalizeCommercialNocPaidBy(
  rawVal: string,
  explicitCustomSplit = ''
): { stampCostBorneBy: string; customSplitText: string } {
  const clean = asStr(rawVal);
  const low = clean.toLowerCase();
  const allowed = [
    'First Party (Landlord / Owner)',
    'Second Party (Business Tenant / Grantee)',
    '50-50% Split',
    'Other / Mutually Decided',
  ];
  const exact = allowed.find((opt) => opt.toLowerCase() === low);
  if (exact) {
    return {
      stampCostBorneBy: exact,
      customSplitText: exact === 'Other / Mutually Decided' ? explicitCustomSplit : '',
    };
  }
  if (!clean) {
    return {
      stampCostBorneBy: 'First Party (Landlord / Owner)',
      customSplitText: explicitCustomSplit,
    };
  }
  if (low.includes('50') || low.includes('shared') || low.includes('equal')) {
    return { stampCostBorneBy: '50-50% Split', customSplitText: '' };
  }
  if (low.includes('second') || low.includes('grantee') || low.includes('tenant')) {
    return {
      stampCostBorneBy: 'Second Party (Business Tenant / Grantee)',
      customSplitText: '',
    };
  }
  if (low.includes('first') || low.includes('landlord') || low.includes('owner')) {
    return { stampCostBorneBy: 'First Party (Landlord / Owner)', customSplitText: '' };
  }
  if (low.includes('custom split') || low.includes('other')) {
    return { stampCostBorneBy: 'Other / Mutually Decided', customSplitText: explicitCustomSplit };
  }
  return {
    stampCostBorneBy: 'Other / Mutually Decided',
    customSplitText: explicitCustomSplit || clean,
  };
}

function normalizeGstNocPaidBy(
  rawVal: string,
  explicitCustomSplit = ''
): { stampCostBorneBy: string; customSplitText: string } {
  const clean = asStr(rawVal);
  const low = clean.toLowerCase();
  const allowed = [
    'First Party (Landlord / Owner)',
    'Second Party (Business Owner / Grantee)',
    'Shared Equally (50-50 Split)',
    'Custom Split',
  ];
  const exact = allowed.find((opt) => opt.toLowerCase() === low);
  if (exact) {
    return {
      stampCostBorneBy: exact,
      customSplitText: exact === 'Custom Split' ? explicitCustomSplit : '',
    };
  }
  if (!clean) {
    return {
      stampCostBorneBy: 'First Party (Landlord / Owner)',
      customSplitText: explicitCustomSplit,
    };
  }
  if (low.includes('50') || low.includes('shared') || low.includes('equal')) {
    return { stampCostBorneBy: 'Shared Equally (50-50 Split)', customSplitText: '' };
  }
  if (low.includes('second') || low.includes('grantee') || low.includes('business')) {
    return {
      stampCostBorneBy: 'Second Party (Business Owner / Grantee)',
      customSplitText: '',
    };
  }
  if (low.includes('first') || low.includes('landlord') || low.includes('owner')) {
    return { stampCostBorneBy: 'First Party (Landlord / Owner)', customSplitText: '' };
  }
  if (low.includes('custom split')) {
    return { stampCostBorneBy: 'Custom Split', customSplitText: explicitCustomSplit };
  }
  return { stampCostBorneBy: 'Custom Split', customSplitText: explicitCustomSplit || clean };
}

function parseBoundaryString(raw: string): SingleBoundaryValue {
  const s = asStr(raw);
  if (!s) return createEmptyBoundaryValue();
  const roadMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:ft|feet)?\s*(road.*)$/i);
  if (roadMatch) {
    return {
      placeType: 'Road',
      roadSizeFeet: `${roadMatch[1]} Ft`,
      categoryLabel: roadMatch[2]?.trim() || 'Road',
      ownerName: '',
    };
  }
  if (/^road$/i.test(s) || /\broad\b/i.test(s)) {
    const numMatch = s.match(/(\d+(?:\.\d+)?)/);
    return {
      placeType: 'Road',
      roadSizeFeet: numMatch ? `${numMatch[1]} Ft` : '',
      categoryLabel: 'Road',
      ownerName: '',
    };
  }
  const parenMatch = s.match(/^(Home|Blank Plot|Others)\s*\((.+)\)$/i);
  if (parenMatch) {
    const rawCat = parenMatch[1].toLowerCase();
    const placeType: BoundaryPlaceType =
      rawCat === 'home' ? 'Home' : rawCat === 'blank plot' ? 'Blank Plot' : 'Others';
    return {
      placeType,
      ownerName: parenMatch[2].trim(),
      categoryLabel: placeType,
      roadSizeFeet: '',
    };
  }
  const exactType = s.match(/^(Home|Blank Plot|Others)$/i);
  if (exactType) {
    const rawCat = exactType[1].toLowerCase();
    const placeType: BoundaryPlaceType =
      rawCat === 'home' ? 'Home' : rawCat === 'blank plot' ? 'Blank Plot' : 'Others';
    return {
      placeType,
      ownerName: '',
      categoryLabel: placeType,
      roadSizeFeet: '',
    };
  }
  return {
    placeType: 'Others',
    ownerName: s,
    categoryLabel: 'Others',
    roadSizeFeet: '',
  };
}

function hydrateBoundaries(
  ctx: LookupContext,
  ...candidates: unknown[]
): PropertyBoundariesState {
  const initial = createInitialPropertyBoundaries();
  const mergeBoundaryObj = (src: unknown, target: PropertyBoundariesState): PropertyBoundariesState => {
    if (!isRecord(src)) return target;
    const dirs: Array<keyof PropertyBoundariesState> = ['east', 'west', 'north', 'south'];
    const next: PropertyBoundariesState = { ...target };
    for (const dir of dirs) {
      if (isRecord(src[dir])) {
        next[dir] = deepMergeDefined(next[dir], src[dir]);
      } else if (typeof src[dir] === 'string' && src[dir].trim()) {
        next[dir] = parseBoundaryString(src[dir]);
      }
    }
    return next;
  };

  let out = initial;
  for (const cand of candidates) {
    if (!isRecord(cand)) continue;
    if (isRecord(cand.structured)) {
      out = mergeBoundaryObj(cand.structured, out);
    }
    out = mergeBoundaryObj(cand, out);
  }
  out = mergeBoundaryObj(ctx.getRaw('buildingBoundaries'), out);

  // Fill any still-empty direction from string bounds (eastBound / section labels)
  const strMap: Record<keyof PropertyBoundariesState, string> = {
    east:
      candidates.map((c) => subStr(c, 'eastBound', 'eastBoundary')).find(Boolean) ||
      ctx.getAny(['eastBound', 'eastBoundary'], ['East Boundary', 'East Building Boundary']),
    west:
      candidates.map((c) => subStr(c, 'westBound', 'westBoundary')).find(Boolean) ||
      ctx.getAny(['westBound', 'westBoundary'], ['West Boundary', 'West Building Boundary']),
    north:
      candidates.map((c) => subStr(c, 'northBound', 'northBoundary')).find(Boolean) ||
      ctx.getAny(['northBound', 'northBoundary'], ['North Boundary', 'North Building Boundary']),
    south:
      candidates.map((c) => subStr(c, 'southBound', 'southBoundary')).find(Boolean) ||
      ctx.getAny(['southBound', 'southBoundary'], ['South Boundary', 'South Building Boundary']),
  };

  (['east', 'west', 'north', 'south'] as const).forEach((dir) => {
    if (!out[dir].placeType && strMap[dir]) {
      out[dir] = parseBoundaryString(strMap[dir]);
    }
  });

  return out;
}

interface LookupContext {
  raw: Record<string, any>;
  mainDocSec: Record<string, any>;
  blocks: Record<string, any>;
  scopes: Record<string, any>[];
  subContainersLowToHigh: Record<string, any>[];
  sectionFields: Array<{ label: string; value: any }>;
  labelMap: Map<string, { label: string; value: any }>;
  consumedLabels: Set<string>;
  getRaw: (...keys: string[]) => any;
  getRawStr: (...keys: string[]) => string;
  getSubObj: (...keys: string[]) => Record<string, any> | undefined;
  getLabel: (...labels: string[]) => string;
  getAny: (keys: string[], labels?: string[]) => string;
  getBoolAny: (keys: string[], labels?: string[], fallback?: boolean) => boolean;
}

function buildLookupContext(order: Order): LookupContext {
  const raw = isRecord(order.rawPayload) ? order.rawPayload : {};
  const mainDocSec = isRecord(raw.documentSections?.['Main Document'])
    ? raw.documentSections['Main Document']
    : {};
  const sensitive = isRecord(raw.sensitiveData)
    ? raw.sensitiveData
    : isRecord(raw.sensitivePayload)
    ? raw.sensitivePayload
    : isRecord(raw.payload)
    ? raw.payload
    : isRecord(mainDocSec.sensitiveData)
    ? mainDocSec.sensitiveData
    : isRecord(mainDocSec.sensitivePayload)
    ? mainDocSec.sensitivePayload
    : {};
  const blocks = isRecord(raw.Blocks)
    ? raw.Blocks
    : isRecord(sensitive.Blocks)
    ? sensitive.Blocks
    : isRecord(mainDocSec.Blocks)
    ? mainDocSec.Blocks
    : {};

  // Strictly flat scopes (never push nested party/entity sub-objects here to avoid key collisions)
  const scopes: Record<string, any>[] = [];
  const pushScope = (obj: unknown) => {
    if (isRecord(obj)) scopes.push(obj);
  };

  pushScope(raw);
  pushScope(sensitive);
  pushScope(sensitive.formData);
  pushScope(sensitive.data);
  pushScope(sensitive.details);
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

  const subContainersLowToHigh: Record<string, any>[] = [
    ...(isRecord(order.registrationData?.extraFields) ? [order.registrationData.extraFields] : []),
    ...(isRecord(order.legalData?.extraFields) ? [order.legalData.extraFields] : []),
    ...Object.values(blocks).filter(isRecord),
    ...(isRecord(mainDocSec.formData) ? [mainDocSec.formData] : []),
    ...(Object.keys(mainDocSec).length > 0 ? [mainDocSec] : []),
    ...(isRecord(raw.details) ? [raw.details] : []),
    ...(isRecord(raw.data) ? [raw.data] : []),
    ...(isRecord(raw.answers) ? [raw.answers] : []),
    ...(isRecord(raw.fields) ? [raw.fields] : []),
    ...(isRecord(raw.formData) ? [raw.formData] : []),
    ...(isRecord(sensitive.details) ? [sensitive.details] : []),
    ...(isRecord(sensitive.data) ? [sensitive.data] : []),
    ...(isRecord(sensitive.formData) ? [sensitive.formData] : []),
    ...(Object.keys(sensitive).length > 0 ? [sensitive] : []),
    ...(Object.keys(raw).length > 0 ? [raw] : []),
  ];

  const sectionFields: Array<{ label: string; value: any }> = [];
  const labelMap = new Map<string, { label: string; value: any }>();

  const addLabelEntry = (label: string, val: unknown, recordInSectionList = false) => {
    if (!label) return;
    if (recordInSectionList) {
      sectionFields.push({ label, value: val });
    }
    if (isValueEmpty(val) && typeof val !== 'boolean') return;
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
          addLabelEntry(lbl, v, true);
        }
      }
    }
  };

  scanSectionsArray(raw.sections);
  scanSectionsArray(raw.Sections);
  scanSectionsArray(sensitive.sections);
  scanSectionsArray(sensitive.Sections);
  scanSectionsArray(mainDocSec.sections);
  scanSectionsArray(mainDocSec.Sections);

  const nested = extractNestedOrderContext(order);
  for (const item of nested.allCleanFields) {
    addLabelEntry(item.label || item.key, item.value, false);
    addLabelEntry(item.key, item.value, false);
  }

  const inspection = extractCompleteOrderInspection(order);
  for (const sec of inspection.sections) {
    for (const f of sec.fields) {
      if (!f.isEmpty) {
        addLabelEntry(f.label, f.value, false);
        addLabelEntry(f.key, f.value, false);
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

  const getSubObj = (...keys: string[]): Record<string, any> | undefined => {
    let merged: Record<string, any> = {};
    let found = false;
    for (const container of subContainersLowToHigh) {
      for (const k of keys) {
        const candidate = container[k];
        if (isRecord(candidate)) {
          merged = deepMergeDefined(merged, candidate);
          found = true;
        }
      }
    }
    return found ? merged : undefined;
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
    return getLabel(...labels, ...keys);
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
    raw,
    mainDocSec,
    blocks,
    scopes,
    subContainersLowToHigh,
    sectionFields,
    labelMap,
    consumedLabels,
    getRaw,
    getRawStr,
    getSubObj,
    getLabel,
    getAny,
    getBoolAny,
  };
}

function classifyOrderKind(order: Order, ctx: LookupContext): W1FormKind {
  const formType = asStr(order.formType).toLowerCase();
  const formName = asStr(order.formName).toLowerCase();
  const orderCat = asStr(order.category).toLowerCase();
  const rawType = ctx
    .getRawStr(
      'wizardType',
      'formType',
      'serviceType',
      'requestType',
      'categoryId',
      'category',
      'categoryTitle',
      'service',
      'selectedTitle'
    )
    .toLowerCase();
  const combined = `${orderCat} ${formType} ${formName} ${rawType}`;

  if (
    combined.includes('callback') ||
    combined.includes('quick callback') ||
    (ctx.getRawStr('selectedItem') &&
      ctx.getRawStr('district') &&
      !ctx.getRawStr('firstPartyName', 'landlordName') &&
      !ctx.getSubObj('firstParty', 'landlord'))
  ) {
    return 'callback_request';
  }

  if (
    (combined.includes('gst') && combined.includes('noc')) ||
    Boolean(ctx.getSubObj('premises') && ctx.getSubObj('trade'))
  ) {
    return 'gst_noc';
  }

  if (
    (combined.includes('commercial') && combined.includes('noc')) ||
    combined.includes('noc_commercial') ||
    Boolean(ctx.getSubObj('grantee') && ctx.getSubObj('purposes'))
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
      Boolean(
        ctx.getSubObj('leaseTerms') ||
          ctx.getRaw('leaseTenure', 'monthlyRent', 'furnishingStatus')
      ))
  ) {
    return 'rent_lease';
  }

  if (
    order.category === 'registration' ||
    Boolean(order.registrationData) ||
    combined.includes('insurance') ||
    combined.includes('itr') ||
    combined.includes('gst filing') ||
    combined.includes('gst return') ||
    combined.includes('gstr-') ||
    combined.includes('gst_filing') ||
    combined.includes('itr_filing') ||
    combined.includes('other_filing') ||
    combined.includes('other filing') ||
    combined.includes('gst registration') ||
    combined.includes('udyam') ||
    combined.includes('trademark') ||
    combined.includes('msme') ||
    combined.includes('fssai') ||
    combined.includes('shop act') ||
    combined.includes('income tax') ||
    combined.includes('tax notice') ||
    combined.includes('legal notice') ||
    combined.includes('bank loan') ||
    combined.includes('digital branding') ||
    order.subCategory === 'filing_notices' ||
    order.subCategory === 'insurance_registration' ||
    order.subCategory === 'bank_loans' ||
    Boolean(
      ctx.getRaw('gstFrequency', 'vehicleNumber', 'assessmentYear', 'whichFilingDetails')
    )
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
  const name = asStr(rawW?.name || rawW?.fullName || fallbackW?.name);
  return {
    name,
    fatherName: asStr(rawW?.fatherName || rawW?.father_name),
    profession: asStr(rawW?.profession || rawW?.occupation),
    email: asStr(rawW?.email),
    isAbove18: asBool(rawW?.isAbove18 ?? rawW?.above18, Boolean(name)),
    mobile: asStr(rawW?.mobile || rawW?.phone || fallbackW?.phone),
    address: addr,
    addressDetails:
      rawW?.addressDetails || (addr ? parseFlatAddressToAddressData(addr) : null),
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
    w1.name = ctx.getAny(
      ['witness1Name', 'w1Name'],
      ['Witness 1 Full Legal Name', 'Witness 1 Name', 'Witness 1 Full Name']
    );
  }
  w1.fatherName =
    w1.fatherName ||
    ctx.getAny(
      ['witness1FatherName', 'w1FatherName'],
      ["Witness 1 Father's / Husband's Name", "Witness 1 Father's Name"]
    );
  w1.profession =
    w1.profession ||
    ctx.getAny(
      ['witness1Profession', 'w1Profession'],
      ['Witness 1 Profession', 'Witness 1 Profession / Job Title']
    );
  w1.email =
    w1.email ||
    ctx.getAny(['witness1Email', 'w1Email'], ['Witness 1 Email Address']);
  w1.mobile =
    w1.mobile ||
    ctx.getAny(
      ['witness1Mobile', 'w1Mobile'],
      ['Witness 1 Mobile Number', 'Witness 1 Phone']
    );
  w1.address =
    w1.address ||
    ctx.getAny(
      ['witness1Address', 'w1Address'],
      ['Witness 1 Residential Address', 'Witness 1 Address']
    );
  if (w1.address && !w1.addressDetails) {
    w1.addressDetails = parseFlatAddressToAddressData(w1.address);
  }
  if (!w1.isAbove18) {
    w1.isAbove18 = ctx.getBoolAny(
      ['witness1Above18', 'w1Above18'],
      ['Witness 1 is above 18+', 'Witness 1 Confirmed Above 18+'],
      Boolean(w1.name)
    );
  }

  if (!w2.name) {
    w2.name = ctx.getAny(
      ['witness2Name', 'w2Name'],
      ['Witness 2 Full Legal Name', 'Witness 2 Name', 'Witness 2 Full Name']
    );
  }
  w2.fatherName =
    w2.fatherName ||
    ctx.getAny(
      ['witness2FatherName', 'w2FatherName'],
      ["Witness 2 Father's / Husband's Name", "Witness 2 Father's Name"]
    );
  w2.profession =
    w2.profession ||
    ctx.getAny(
      ['witness2Profession', 'w2Profession'],
      ['Witness 2 Profession', 'Witness 2 Profession / Job Title']
    );
  w2.email =
    w2.email ||
    ctx.getAny(['witness2Email', 'w2Email'], ['Witness 2 Email Address']);
  w2.mobile =
    w2.mobile ||
    ctx.getAny(
      ['witness2Mobile', 'w2Mobile'],
      ['Witness 2 Mobile Number', 'Witness 2 Phone']
    );
  w2.address =
    w2.address ||
    ctx.getAny(
      ['witness2Address', 'w2Address'],
      ['Witness 2 Residential Address', 'Witness 2 Address']
    );
  if (w2.address && !w2.addressDetails) {
    w2.addressDetails = parseFlatAddressToAddressData(w2.address);
  }
  if (!w2.isAbove18) {
    w2.isAbove18 = ctx.getBoolAny(
      ['witness2Above18', 'w2Above18'],
      ['Witness 2 is above 18+', 'Witness 2 Confirmed Above 18+'],
      Boolean(w2.name)
    );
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

function normalizeRelationChoice(
  rawRel: string
): 'Father' | 'Mother' | 'Other Guardian' | '' {
  const low = asStr(rawRel).toLowerCase();
  if (!low) return '';
  if (low.startsWith('father')) return 'Father';
  if (low.startsWith('mother')) return 'Mother';
  return 'Other Guardian';
}

function normalizeRentTenure(
  rawTenure: string,
  fallbackMonths?: string | number
): { leaseTenure: string; customTenure: string } {
  const clean = asStr(rawTenure);
  const low = clean.toLowerCase();
  const options = [
    '11 Months',
    '6 Months',
    '1 Year (12 Months)',
    '2 Years (24 Months)',
    '3 Years (36 Months)',
    '5 Years (60 Months)',
  ];
  const exact = options.find((o) => o.toLowerCase() === low);
  if (exact) return { leaseTenure: exact, customTenure: '' };
  if (low === '12 months' || low === '1 year') {
    return { leaseTenure: '1 Year (12 Months)', customTenure: '' };
  }
  if (low === '24 months' || low === '2 years') {
    return { leaseTenure: '2 Years (24 Months)', customTenure: '' };
  }
  if (low === '36 months' || low === '3 years') {
    return { leaseTenure: '3 Years (36 Months)', customTenure: '' };
  }
  if (low === '60 months' || low === '5 years') {
    return { leaseTenure: '5 Years (60 Months)', customTenure: '' };
  }
  if (clean && clean !== 'Custom' && clean !== 'Custom Tenure') {
    return { leaseTenure: 'Custom', customTenure: clean };
  }
  const fb = asStr(fallbackMonths);
  if (fb) {
    if (fb === '11') return { leaseTenure: '11 Months', customTenure: '' };
    if (fb === '6') return { leaseTenure: '6 Months', customTenure: '' };
    if (fb === '12') return { leaseTenure: '1 Year (12 Months)', customTenure: '' };
    if (fb === '24') return { leaseTenure: '2 Years (24 Months)', customTenure: '' };
    if (fb === '36') return { leaseTenure: '3 Years (36 Months)', customTenure: '' };
    if (fb === '60') return { leaseTenure: '5 Years (60 Months)', customTenure: '' };
    return { leaseTenure: 'Custom', customTenure: fb };
  }
  return { leaseTenure: '', customTenure: '' };
}

function normalizeRentLandlordEntityType(raw: string): string {
  const clean = asStr(raw);
  const low = clean.toLowerCase();
  if (!clean) return '';
  if (low === 'individual') return 'Individual';
  if (low.includes('joint')) return 'Joint Owners (Co-Owners)';
  if (low.includes('partnership') || low.includes('llp')) return 'Partnership Firm / LLP';
  if (low.includes('private') || low.includes('public') || low.includes('company')) {
    return 'Private / Public Ltd Company';
  }
  if (low.includes('trust') || low.includes('society') || low.includes('aop')) {
    return 'Trust / Society / AOP';
  }
  if (low === 'huf' || low.includes('hindu undivided')) return 'HUF (Hindu Undivided Family)';
  return clean;
}

function normalizeRentPaymentMode(raw: string): string {
  const clean = asStr(raw);
  const low = clean.toLowerCase();
  if (!clean) return '';
  if (low.includes('cheque')) return 'Account Payee Cheque';
  if (low.includes('cash')) return 'Cash Receipt';
  if (low.includes('neft') || low.includes('rtgs')) return 'NEFT / RTGS / IMPS Bank Transfer';
  if (low.includes('upi') || low.includes('netbanking') || low.includes('any')) {
    return 'UPI / NetBanking / Bank Transfer';
  }
  return clean;
}

function normalizeSocietyMaintenance(raw: string): string {
  const clean = asStr(raw);
  const low = clean.toLowerCase();
  if (!clean) return '';
  if (low.includes('included')) return 'Included in Rent';
  if (low === 'owner' || low.includes('landlord')) return 'Paid by Landlord';
  if (low === 'tenant' || low.includes('tenant')) return 'Paid by Tenant Directly';
  return clean;
}

function normalizeRepairBearer(raw: string): 'Tenant' | 'Landlord' | '' {
  const low = asStr(raw).toLowerCase();
  if (!low) return '';
  if (low.includes('owner') || low.includes('landlord')) return 'Landlord';
  if (low.includes('tenant')) return 'Tenant';
  return '';
}

function hydrateUtilityBillsList(rawVal: unknown, ctx: LookupContext): string[] {
  const picked = new Set<string>();
  const addItem = (item: string) => {
    const clean = item.replace(/^Tenant pays\s+/i, '').trim();
    if (clean) picked.add(clean);
  };

  if (Array.isArray(rawVal)) {
    for (const entry of rawVal) {
      const s = asStr(entry);
      if (!s) continue;
      if (/^owner pays\s+/i.test(s)) continue;
      addItem(s);
    }
  }

  for (const sf of ctx.sectionFields) {
    const match = sf.label.match(/^Utility Bill\s*[—-]\s*Tenant pays\s+(.+)$/i);
    if (match && asBool(sf.value, false)) {
      addItem(match[1]);
    }
  }

  return Array.from(picked);
}

export function hydrateOrderToW1State(order: Order): W1FormState {
  const ctx = buildLookupContext(order);
  const nested = extractNestedOrderContext(order);
  const kind = classifyOrderKind(order, ctx);
  const stateVal = normalizeStateForSelect(
    ctx.getAny(['selectedState', 'state'], ['Selected State / Union Territory']) ||
      nested.state ||
      order.state ||
      'Uttar Pradesh'
  );
  const [w1, w2] = resolveWitnessesPair(order, ctx, nested.witnesses);

  const deliverySub = ctx.getSubObj('delivery');
  const deliveryPref = parseDeliveryPreference(
    subStr(deliverySub, 'type', 'executionMode', 'deliveryPreference') ||
      ctx.getAny(
        ['deliveryPreference', 'deliveryType'],
        [
          'Delivery Mode Selected',
          'Legal Execution Mode',
          'Execution & Delivery Mode',
          'Delivery & Execution Preference',
          'Delivery Preference',
        ]
      )
  );
  const shippingRecipientName =
    subStr(deliverySub, 'recipientName') ||
    ctx.getAny(['shippingRecipientName'], ['Shipping Recipient Name']);
  const shippingAddress =
    subStr(deliverySub, 'shippingAddress') ||
    ctx.getAny(
      ['shippingAddress'],
      [
        'Shipping Street Address',
        'Shipping Postal Address',
        'Courier Shipping Address',
        'Doorstep Courier Shipping Address',
      ]
    );
  const shippingPincode =
    subStr(deliverySub, 'pincode', 'shippingPincode') ||
    ctx.getAny(
      ['shippingPincode'],
      ['Shipping Pincode', 'Shipping PIN Code', 'Courier Delivery PIN Code']
    );
  const shippingPhone =
    subStr(deliverySub, 'shippingPhone', 'phone') ||
    ctx.getAny(
      ['shippingPhone'],
      [
        'Shipping Delivery Phone',
        'Shipping Contact Mobile',
        'Shipping Contact Phone',
        'Courier Contact Mobile',
        'Courier Contact Mobile Number',
      ]
    );

  const pricingSummary = extractPricingSummary(
    ctx.getRaw('pricing'),
    ctx.getSubObj('pricing')
  );

  const stampNum =
    pricingSummary?.effectiveStamp ||
    pricingSummary?.stamp ||
    order.stampDutyValue ||
    nested.stampDutyValue ||
    asNumber(
      ctx.getAny(
        ['stampValue', 'stampDutyAmount', 'stampDutyValue'],
        [
          'Selected Stamp Paper Value (INR)',
          'Final Stamp Paper Value (INR)',
          'Stamp Paper Value (INR)',
          'Stamp Paper Value',
        ]
      ),
      100
    );

  // ---------------- CALLBACK REQUEST ----------------
  if (kind === 'callback_request') {
    const subMode =
      ctx.getRawStr('subMode', 'mode') === 'document' ? 'document' : 'registration';
    const selectedItem =
      ctx.getAny(
        ['selectedItem', 'service', 'subCategory', 'documentTitle'],
        [
          'Selected Registration Service',
          'Selected Document / Agreement',
          'Selected Service',
          'Selected Item',
        ]
      ) || order.formName;

    const state = createDefaultCallbackRequestState(selectedItem, subMode);
    state.categoryLabel =
      ctx.getAny(['categoryLabel', 'mainCategory', 'category'], ['Category']) ||
      state.categoryLabel;
    state.fullName =
      nested.party1.fullName ||
      order.clientName ||
      ctx.getAny(['fullName', 'clientName', 'name'], ['Full Name']);
    state.mobile =
      nested.party1.phone ||
      order.clientPhone ||
      ctx.getAny(['mobile', 'clientPhone', 'phone'], ['Mobile Number (10 Digits)', 'Mobile Number']);
    state.email =
      nested.party1.email ||
      order.clientEmail ||
      ctx.getAny(['email', 'clientEmail'], ['Email Address']);
    state.pincode =
      ctx.getAny(['pincode'], ['PIN Code (6 Digits)', 'PIN Code']) ||
      nested.party1.pincode;
    state.stateName = stateVal;
    state.customState = ctx.getAny(['customState']);
    state.district = ctx.getAny(['district', 'city'], ['District / City', 'District', 'City']);
    state.relatedQuestion = ctx.getAny(['relatedQuestion'], ['Related Question']);
    state.relatedAnswer = ctx.getAny(
      ['relatedAnswer', 'remarks', 'description'],
      ['Requirement Details', 'Related Answer']
    );

    // Website 1 stores the question/answer inside section label `Related Question: <question>`
    if (!state.relatedQuestion || !state.relatedAnswer) {
      const rqField = ctx.sectionFields.find((sf) =>
        /^Related Question:\s*/i.test(sf.label)
      );
      if (rqField) {
        if (!state.relatedQuestion) {
          state.relatedQuestion = rqField.label
            .replace(/^Related Question:\s*/i, '')
            .trim();
        }
        if (!state.relatedAnswer) {
          state.relatedAnswer = asStr(rqField.value);
        }
      }
    }

    state.documentChecklist = (order.registrationData?.documentChecklist || []).map((d) => ({
      id: d.id,
      label: d.label,
      checked: Boolean(d.uploaded || d.verified),
    }));
    state.additionalFields = [];
    return state;
  }

  // ---------------- SERVICE FORM (INSURANCE / GST FILING / ITR / OTHER) ----------------
  if (kind === 'service_form') {
    const reg = order.registrationData;
    const combined = `${order.subCategory || ''} ${order.formType || ''} ${order.formName || ''} ${ctx.getAny(['category', 'service'], ['Category', 'Selected Service'])}`.toLowerCase();
    const catId = combined.includes('insurance')
      ? 'insurance'
      : combined.includes('gst filing')
      ? 'gst_filing'
      : combined.includes('itr') || combined.includes('income tax')
      ? 'itr_filing'
      : combined.includes('other filing')
      ? 'other_filing'
      : combined.includes('notice')
      ? 'notices'
      : combined.includes('website') || combined.includes('digital branding')
      ? 'website'
      : combined.includes('loan') || combined.includes('finance')
      ? 'bank-loans'
      : combined.includes('filing') || order.subCategory === 'filing_notices'
      ? 'other_filing'
      : order.subCategory || 'registrations';

    const state = createDefaultServiceFormState(
      catId,
      ctx.getAny(['category', 'categoryTitle'], ['Category']) ||
        reg?.serviceType ||
        humanizeFieldName(catId),
      ctx.getAny(['service', 'selectedTitle'], ['Selected Service']) ||
        reg?.serviceTitle ||
        order.formName
    );

    state.name =
      reg?.applicantName ||
      nested.party1.fullName ||
      ctx.getAny(['name', 'fullName'], ['Applicant Full Name', 'Full Name']) ||
      order.clientName;
    state.phone =
      reg?.contactNumber ||
      nested.party1.phone ||
      ctx.getAny(['phone', 'mobile'], ['10-Digit Mobile Number', 'Mobile Number']) ||
      order.clientPhone;
    state.email =
      reg?.email ||
      nested.party1.email ||
      ctx.getAny(['email'], ['Email Address']) ||
      order.clientEmail;

    state.vehicleNumber =
      reg?.vehicleDetails?.registrationNumber ||
      ctx.getAny(['vehicleNumber', 'registrationNumber'], ['Vehicle Registration Number']);
    state.chassisNumber =
      reg?.vehicleDetails?.chassisNumber ||
      ctx.getAny(['chassisNumber'], ['Chassis Number']);
    state.engineNumber = ctx.getAny(['engineNumber'], ['Engine Number']);
    state.policyExpired =
      ctx.getAny(['policyExpired'], ['Is Current Policy Expired?']).toLowerCase() === 'yes'
        ? 'yes'
        : 'no';
    state.policyType =
      reg?.vehicleDetails?.policyType?.toLowerCase().includes('third') ||
      ctx.getAny(['policyType'], ['Preferred Policy Type']).toLowerCase().includes('third')
        ? 'third_party'
        : 'comprehensive';
    state.insuranceNotes =
      reg?.officerNotes ||
      ctx.getAny(['insuranceNotes', 'notes'], ['Additional Insurance Notes / Requirements', 'Insurance Notes']);

    state.gstin = ctx.getAny(['gstin', 'gstinNumber'], ['15-Digit GSTIN', 'GSTIN']);
    state.gstFrequency =
      ctx.getAny(['gstFrequency'], ['Filing Frequency']).toLowerCase() === 'quarterly'
        ? 'quarterly'
        : 'monthly';

    const rawMonths = ctx.getRaw('selectedMonths');
    if (Array.isArray(rawMonths)) {
      state.selectedMonths = rawMonths.map(String);
    } else {
      const monthPicks: string[] = [];
      for (const sf of ctx.sectionFields) {
        const match = sf.label.match(/^Return Month Selected\s*[—-]\s*(.+)$/i);
        if (match && asBool(sf.value, false)) {
          monthPicks.push(match[1].trim());
        }
      }
      state.selectedMonths = monthPicks;
    }
    state.selectedQuarter =
      ctx.getAny(['selectedQuarter'], ['Selected Return Quarter']) || state.selectedQuarter;

    state.panNumber =
      reg?.panNumber ||
      nested.party1.pan ||
      ctx.getAny(['panNumber', 'pan'], ['10-Character PAN Number', 'PAN Number']);
    state.assessmentYear =
      reg?.taxYearOrAssessmentYear ||
      ctx.getAny(['assessmentYear'], ['Assessment Year']) ||
      state.assessmentYear;
    state.incomeSource =
      ctx.getAny(['incomeSource'], ['Primary Income Source']) || state.incomeSource;
    state.taxAddress =
      reg?.businessAddress ||
      nested.party1.address ||
      ctx.getAny(['taxAddress', 'address'], ['Residential / Communication Address', 'Address']);

    state.otherFilingAddress =
      reg?.businessAddress ||
      ctx.getAny(['otherFilingAddress', 'address'], ['Business / Applicant Address']);
    state.whichFilingDetails =
      reg?.officerNotes ||
      ctx.getAny(['whichFilingDetails', 'filingDetails'], ['Which Filing / Compliance Needed', 'Which Filing Details']);

    state.businessName =
      reg?.businessName ||
      ctx.getAny(
        ['businessName'],
        ['Proposed Business / Firm / Brand Name', 'Business / Brand Name', 'Business Name']
      );
    state.businessActivity = ctx.getAny(
      ['businessActivity'],
      ['Business Activity / Scope', 'Business Activity']
    );
    state.businessAddress =
      reg?.businessAddress ||
      nested.party1.address ||
      ctx.getAny(['businessAddress'], ['Registered / Operating Address']);
    state.generalDetails =
      reg?.officerNotes ||
      ctx.getAny(
        ['generalDetails', 'officerNotes', 'remarks'],
        ['Notice / Domain / Loan Details & Requirements', 'General Details']
      );
    state.documentChecklist = (reg?.documentChecklist || []).map((d) => ({
      id: d.id,
      label: d.label,
      checked: Boolean(d.uploaded || d.verified),
    }));
    state.additionalFields = [];
    return state;
  }

  // ---------------- GST NOC ----------------
  if (kind === 'gst_noc') {
    const ll = ctx.getSubObj('landlord');
    const pr = ctx.getSubObj('premises', 'propertyDetails');
    const tr = ctx.getSubObj('trade');
    const cl = ctx.getSubObj('clauses');

    const state = createDefaultGstNocState(
      ctx.getAny(['docTitle', 'documentTitle']) ||
        order.formName ||
        'Landlord NOC for GST Registration'
    );
    state.selectedState = stateVal;
    state.premisesType =
      ctx.getAny(['premisesType'], ['Premises Usage Classification', 'Premises Type']) ||
      state.premisesType;
    state.stampProcurementMode = parseProcurementMode(
      nested.stampPaperMode ||
        ctx.getAny(['stampProcurementMode'], ['Stamp Paper Procurement Mode'])
    );
    state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));

    const gstStampNorm = normalizeStampDenomination(stampNum, [10, 20, 50, 100, 500, 1000]);
    state.stampValue = gstStampNorm.stampValue;
    state.customStampValue =
      ctx.getAny(['customStampValue']) || gstStampNorm.customStampValue;

    const rawGstPaidBy =
      ctx.getAny(['stampCostBorneBy', 'stampDutyPaidBy'], ['Stamp Duty Cost Paid By']) ||
      nested.stampDutyPaidBy ||
      order.stampDutyPaidBy ||
      '';
    const gstPaidNorm = normalizeGstNocPaidBy(
      rawGstPaidBy,
      ctx.getAny(['customSplitText'], ['Custom Stamp Cost Split Details'])
    );
    state.stampCostBorneBy = gstPaidNorm.stampCostBorneBy;
    state.customSplitText = gstPaidNorm.customSplitText;

    state.ownershipStatus =
      subStr(ll, 'ownershipStatus') ||
      ctx.getAny(['ownershipStatus', 'landlordOwnershipStatus'], ['First Party Landlord Ownership Status', 'Ownership Status']) ||
      state.ownershipStatus;
    state.landlordName =
      subStr(ll, 'name') ||
      nested.party1.fullName ||
      ctx.getAny(['landlordName'], ['First Party Landlord Full Legal Name', 'Landlord Full Legal Name']);
    state.landlordFatherName =
      subStr(ll, 'fatherName') ||
      nested.party1.relativeName ||
      ctx.getAny(['landlordFatherName'], ["First Party Father's / Husband's Name", "Landlord Father's Name"]);
    state.landlordPan =
      subStr(ll, 'pan') ||
      nested.party1.pan ||
      ctx.getAny(['landlordPan'], ['First Party Landlord PAN Card', 'Landlord PAN']);
    state.landlordMobile =
      subStr(ll, 'mobile', 'phone') ||
      nested.party1.phone ||
      ctx.getAny(['landlordMobile'], ['First Party Mobile Number', 'Landlord Mobile']);
    state.landlordEmail =
      subStr(ll, 'email') ||
      nested.party1.email ||
      ctx.getAny(['landlordEmail'], ['First Party Email Address', 'Landlord Email']);
    state.landlordAddress =
      subStr(ll, 'address') ||
      nested.party1.address ||
      ctx.getAny(['landlordAddress'], ['First Party Permanent Residential Address', 'Landlord Address']);
    state.landlordAddressDetails =
      ctx.getRaw('firstPartyAddressDetails') ||
      subVal(ll, 'addressDetails') ||
      (state.landlordAddress
        ? parseFlatAddressToAddressData(state.landlordAddress, state.selectedState)
        : null);
    state.coOwners = hydrateCoOwnersList(subVal(ll, 'coOwners') || ctx.getRaw('coOwners'));

    state.corpSubType =
      subStr(ll, 'corpSubType') ||
      ctx.getAny(['corpSubType'], ['First Party Corporate Structure Sub-Type']) ||
      state.corpSubType;
    state.corpCompanyName =
      subStr(ll, 'corpCompanyName') ||
      ctx.getAny(['corpCompanyName']);
    state.corpCin = subStr(ll, 'corpCin') || ctx.getAny(['corpCin']);
    state.corpGstin = subStr(ll, 'corpGstin') || ctx.getAny(['corpGstin']);
    state.corpIncDate = subStr(ll, 'corpIncDate') || ctx.getAny(['corpIncDate']);
    state.corpDesignation =
      subStr(ll, 'corpDesignation') || ctx.getAny(['corpDesignation']) || state.corpDesignation;
    state.corpAuthDate = subStr(ll, 'corpAuthDate') || ctx.getAny(['corpAuthDate']);
    state.landlordEntityAuthConfirmed =
      subBool(ll, ['entityAuthConfirmed'], undefined) ??
      ctx.getBoolAny(['landlordEntityAuthConfirmed'], [], false);
    state.boardResolutionFile = coerceFilePayload(
      subVal(ll, 'boardResolutionFile') || ctx.getRaw('boardResolutionFile')
    );

    state.constitutionOfBusiness =
      subStr(tr, 'constitutionOfBusiness') ||
      ctx.getAny(['constitutionOfBusiness'], ['Second Party Constitution of Business', 'Constitution of Business']) ||
      state.constitutionOfBusiness;
    state.proposedTradeName =
      subStr(tr, 'proposedTradeName') ||
      ctx.getAny(['proposedTradeName', 'tradeName'], ['Second Party Proposed Trade Name', 'Proposed Trade Name']) ||
      nested.party2?.fullName ||
      '';
    state.legalBusinessName =
      subStr(tr, 'legalBusinessName') ||
      ctx.getAny(['legalBusinessName', 'granteeLegalName'], ['Second Party Legal Business Name', 'Legal Business Name']);
    state.granteePan =
      subStr(tr, 'granteePan', 'pan') ||
      ctx.getAny(['granteePan'], ['Grantee PAN']) ||
      nested.party2?.pan ||
      '';
    state.granteeEmail =
      subStr(tr, 'granteeEmail', 'email') ||
      ctx.getAny(['granteeEmail'], ['Second Party Official Email Address', 'Grantee Email']) ||
      nested.party2?.email ||
      '';
    state.granteeCin = subStr(tr, 'granteeCin', 'cin') || ctx.getAny(['granteeCin']);
    state.granteeGstin = subStr(tr, 'granteeGstin', 'gstin') || ctx.getAny(['granteeGstin']);
    state.granteeIncDate =
      subStr(tr, 'granteeIncDate', 'incorporationDate') || ctx.getAny(['granteeIncDate']);
    state.granteeAddress =
      subStr(tr, 'address', 'granteeAddress') ||
      ctx.getAny(['granteeAddress'], ['Grantee Address']) ||
      nested.party2?.address ||
      '';
    state.granteeAddressDetails =
      ctx.getRaw('secondPartyAddressDetails') ||
      subVal(tr, 'addressDetails') ||
      (state.granteeAddress
        ? parseFlatAddressToAddressData(state.granteeAddress, state.selectedState)
        : null);
    state.applicantName =
      subStr(tr, 'applicantName', 'signatoryName') ||
      ctx.getAny(['applicantName', 'granteeSignatoryName'], ['Applicant / Authorized Signatory']) ||
      nested.party2?.fullName ||
      '';
    state.granteeDesignation =
      subStr(tr, 'granteeDesignation', 'designation') ||
      ctx.getAny(['granteeDesignation'], ['Second Party Signatory Designation']) ||
      state.granteeDesignation;
    state.granteeAuthDate =
      subStr(tr, 'granteeAuthDate', 'authDate') || ctx.getAny(['granteeAuthDate']);
    state.signingAuthorityFile = coerceFilePayload(
      subVal(tr, 'signingAuthorityFile') || ctx.getRaw('signingAuthorityFile')
    );
    state.granteeEntityAuthConfirmed =
      subBool(tr, ['entityAuthConfirmed'], undefined) ??
      ctx.getBoolAny(['granteeEntityAuthConfirmed'], [], false);

    state.premisesAddress =
      subStr(pr, 'address', 'premisesAddress') ||
      ctx.getAny(['premisesAddress', 'propertyAddress'], ['Principal Place of Business Address', 'Premises Address']) ||
      order.legalData?.propertyDetails?.fullAddress ||
      '';
    state.wardNumber =
      subStr(pr, 'wardNumber') ||
      ctx.getAny(['wardNumber'], ['Municipal Ward / Zone']);
    state.propertyTaxAssessmentNo =
      subStr(pr, 'propertyTaxAssessmentNo') ||
      ctx.getAny(['propertyTaxAssessmentNo'], ['Property Tax / Assessment No.']);

    const prBounds = subVal(pr, 'boundaries');
    state.buildingBoundaries = hydrateBoundaries(ctx, prBounds, pr);

    state.ownershipDocType =
      subStr(pr, 'ownershipDocType') ||
      ctx.getAny(['ownershipDocType'], ['Ownership / Utility Document Type', 'Supporting Ownership / Utility Document Type']) ||
      state.ownershipDocType;
    state.utilityDocFile = coerceFilePayload(
      subVal(pr, 'utilityDocFile') || ctx.getRaw('utilityDocFile')
    );
    state.docOwnerNameString =
      subStr(pr, 'docOwnerNameString') ||
      ctx.getAny(['docOwnerNameString'], ['Owner Name Printed on Utility Bill / Deed', 'Owner Name Printed on Utility Bill']);

    state.clauseRule9Physical =
      subBool(cl, ['clauseRule9Physical'], undefined) ??
      ctx.getBoolAny(['clauseRule9Physical'], ['Physical Verification by GST Officer (Rule 9)', 'Physical Verification by GST Officer'], true);
    state.clauseRule18Banner =
      subBool(cl, ['clauseRule18Banner'], undefined) ??
      ctx.getBoolAny(['clauseRule18Banner'], ['Display of GSTIN Signboard (Rule 18)', 'Display of GSTIN Signboard'], true);
    state.clauseSec35Books =
      subBool(cl, ['clauseSec35Books'], undefined) ??
      ctx.getBoolAny(['clauseSec35Books'], ['Maintenance of Books of Accounts (Section 35)', 'Maintenance of Books of Accounts'], true);
    state.clauseTaxIndemnity =
      subBool(cl, ['clauseTaxIndemnity'], undefined) ??
      ctx.getBoolAny(['clauseTaxIndemnity'], ['Tax Liability Indemnity Clause', 'Tax Liability Indemnity'], true);
    state.clauseSubmeterConsent =
      subBool(cl, ['clauseSubmeterConsent'], undefined) ??
      ctx.getBoolAny(['clauseSubmeterConsent'], ['Sub-meter / Utility Consent Clause'], false);

    state.agreementValidity = deepMergeDefined(
      DEFAULT_AGREEMENT_VALIDITY,
      subVal(cl, 'agreementValidityDetails') || ctx.getRaw('agreementValidity')
    );
    state.signatoryAuthorized =
      subBool(cl, ['signatoryAuthorized'], undefined) ??
      ctx.getBoolAny(['signatoryAuthorized'], [], false);
    state.customGstClauses = hydrateCustomClausesList(
      subVal(cl, 'customGstClauses') || ctx.getRaw('customGstClauses', 'customClauses'),
      order.legalData?.clauses
    );

    state.deliveryPreference = deliveryPref;
    state.shippingAddress = shippingAddress;
    state.shippingPincode = shippingPincode;
    state.shippingPhone = shippingPhone;
    state.pricing = pricingSummary;
    state.additionalFields = [];
    return state;
  }

  // ---------------- COMMERCIAL NOC ----------------
  if (kind === 'commercial_noc') {
    const ll = ctx.getSubObj('landlord');
    const llCorp = isRecord(ll?.corporate) ? ll.corporate : undefined;
    const gr = ctx.getSubObj('grantee');
    const pr = ctx.getSubObj('property');
    const cl = ctx.getSubObj('clauses');

    const state = createDefaultCommercialNocState(
      ctx.getAny(['docTitle', 'documentTitle']) ||
        order.formName ||
        'Landlord NOC for Commercial & Business Setup'
    );
    state.selectedState = stateVal;

    // Purposes: Website 1 sends Record<string, boolean> e.g. { gst_reg: true, biz_license: true }
    // OR an array of string IDs, OR section checkboxes (`Purpose — ...`).
    const rawPurposes = ctx.getRaw('purposes');
    if (Array.isArray(rawPurposes)) {
      state.purposes = rawPurposes.map(String);
    } else if (isRecord(rawPurposes)) {
      state.purposes = Object.entries(rawPurposes)
        .filter(([, enabled]) => Boolean(enabled))
        .map(([id]) => id);
    } else {
      const purposeMap: Array<{ id: string; match: RegExp }> = [
        { id: 'gst_reg', match: /Purpose\s*[—-]\s*GST Registration/i },
        { id: 'biz_license', match: /Purpose\s*[—-]\s*Business License/i },
        { id: 'subletting', match: /Purpose\s*[—-]\s*Sub-Letting/i },
        { id: 'bank_account', match: /Purpose\s*[—-]\s*Bank Account/i },
        { id: 'statutory_reg', match: /Purpose\s*[—-]\s*Central\/State Statutory/i },
      ];
      const matched: string[] = [];
      for (const sf of ctx.sectionFields) {
        const hit = purposeMap.find((pm) => pm.match.test(sf.label));
        if (hit && asBool(sf.value, false)) matched.push(hit.id);
      }
      if (matched.length > 0) state.purposes = matched;
    }

    state.propertyClassification =
      subStr(pr, 'classification', 'propertyClassification') ||
      ctx.getAny(['propertyClassification'], ['Property Classification']) ||
      state.propertyClassification;
    state.stampProcurementMode = parseProcurementMode(
      nested.stampPaperMode ||
        ctx.getAny(['stampProcurementMode'], ['Stamp Paper Procurement Mode'])
    );
    state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));

    const cNocStampNorm = normalizeStampDenomination(stampNum, [10, 20, 100, 200, 500, 1000]);
    state.stampValue = cNocStampNorm.stampValue;
    state.customStampValue =
      ctx.getAny(['customStampValue']) || cNocStampNorm.customStampValue;

    const rawCNocPaidBy =
      ctx.getAny(['stampCostBorneBy', 'stampDutyPaidBy'], ['Stamp Duty Cost Paid By']) ||
      nested.stampDutyPaidBy ||
      order.stampDutyPaidBy ||
      '';
    const cNocPaidNorm = normalizeCommercialNocPaidBy(
      rawCNocPaidBy,
      ctx.getAny(['customSplitText'], ['Custom Stamp Cost Split Details'])
    );
    state.stampCostBorneBy = cNocPaidNorm.stampCostBorneBy;
    state.customSplitText = cNocPaidNorm.customSplitText;

    state.landlordOwnershipType =
      subStr(ll, 'entityType', 'ownershipType') ||
      ctx.getAny(['landlordOwnershipType'], ['First Party Landlord Ownership Type', 'Landlord Ownership Type']) ||
      state.landlordOwnershipType;

    const isCorpLandlord =
      state.landlordOwnershipType !== 'Sole Individual' &&
      state.landlordOwnershipType !== 'Joint Owners';

    const llName = subStr(ll, 'name');
    const corpRepName = subStr(llCorp, 'corpRepName');
    const explicitCorpCompanyName = subStr(llCorp, 'corpCompanyName') || subStr(ll, 'companyName');

    if (isCorpLandlord) {
      // Website 1 CommercialNocWizardView stores Entity/Company Name in landlord.name and Signatory in landlord.corporate.corpRepName
      state.landlordCompanyName =
        explicitCorpCompanyName ||
        (corpRepName ? llName : '') ||
        ctx.getAny(['landlordCompanyName']) ||
        llName;
      state.landlordName =
        corpRepName ||
        subStr(ll, 'signatoryName') ||
        (!explicitCorpCompanyName ? '' : llName) ||
        ctx.getAny(['landlordName']) ||
        nested.party1.fullName ||
        llName;
    } else {
      state.landlordCompanyName = explicitCorpCompanyName || ctx.getAny(['landlordCompanyName']);
      state.landlordName =
        llName || ctx.getAny(['landlordName']) || nested.party1.fullName;
    }

    state.landlordFatherName =
      subStr(ll, 'fatherName') ||
      nested.party1.relativeName ||
      ctx.getAny(['landlordFatherName'], ["First Party Father's / Husband's Name"]);
    state.landlordDobOrAge =
      subStr(ll, 'dobOrAge', 'age') ||
      nested.party1.ageOrDob ||
      ctx.getAny(['landlordDobOrAge']);
    state.landlordPan =
      subStr(ll, 'pan') || nested.party1.pan || ctx.getAny(['landlordPan']);
    state.landlordMobile =
      subStr(ll, 'mobile', 'phone') ||
      nested.party1.phone ||
      ctx.getAny(['landlordMobile'], ['First Party Official Contact Mobile Number']);
    state.landlordEmail =
      subStr(ll, 'email') ||
      nested.party1.email ||
      ctx.getAny(['landlordEmail'], ['First Party Contact Email ID']);
    state.landlordAddress =
      subStr(llCorp, 'corpRegAddress') ||
      subStr(ll, 'address') ||
      nested.party1.address ||
      ctx.getAny(['landlordAddress']);
    state.landlordAddressDetails =
      ctx.getRaw('firstPartyAddressDetails') ||
      subVal(ll, 'addressDetails') ||
      (state.landlordAddress
        ? parseFlatAddressToAddressData(state.landlordAddress, state.selectedState)
        : null);
    state.coOwners = hydrateCoOwnersList(subVal(ll, 'coOwners') || ctx.getRaw('coOwners'));

    state.landlordRegNo =
      subStr(llCorp, 'corpCin', 'regNo') || ctx.getAny(['landlordRegNo']);
    state.landlordGstin =
      subStr(llCorp, 'corpGstin', 'gstin') || ctx.getAny(['landlordGstin']);
    state.landlordIncDate =
      subStr(llCorp, 'corpIncDate', 'incDate') || ctx.getAny(['landlordIncDate']);
    const llDesig = resolveDesignationPair(
      subStr(llCorp, 'corpRepDesignation', 'designation') ||
        ctx.getAny(['landlordDesignation'], ['First Party Signatory Designation']),
      state.landlordDesignation
    );
    state.landlordDesignation = llDesig.designation;
    state.landlordAuthDate =
      subStr(llCorp, 'corpResolutionDate', 'authDate') ||
      ctx.getAny(['landlordAuthDate'], ['First Party Board Resolution / Auth Letter Date']);
    state.landlordEntityAuthConfirmed =
      subBool(ll, ['entityAuthConfirmed'], undefined) ??
      ctx.getBoolAny(['landlordEntityAuthConfirmed']);
    state.clearTitleDeclared =
      subBool(ll, ['clearTitleDeclared'], undefined) ??
      ctx.getBoolAny(
        ['clearTitleDeclared'],
        ['First Party Clear Legal Title & Encumbrance Declaration Accepted'],
        true
      );

    state.businessConstitution =
      subStr(gr, 'constitutionType', 'businessConstitution') ||
      ctx.getAny(['businessConstitution'], ['Second Party Business Constitution', 'Constitution of Business']) ||
      state.businessConstitution;
    state.proposedBusinessName =
      subStr(gr, 'businessName', 'proposedBusinessName') ||
      ctx.getAny(['proposedBusinessName'], ['Proposed Business / Trade Name']) ||
      nested.party2?.fullName ||
      '';
    state.granteeLegalName =
      subStr(gr, 'legalName', 'granteeLegalName') ||
      ctx.getAny(['granteeLegalName'], ['Legal Entity Name']) ||
      state.proposedBusinessName;
    state.granteePan =
      subStr(gr, 'pan', 'granteePan') ||
      ctx.getAny(['granteePan']) ||
      nested.party2?.pan ||
      '';
    state.granteeCin = subStr(gr, 'cin', 'granteeCin') || ctx.getAny(['granteeCin']);
    state.granteeGstin = subStr(gr, 'gstin', 'granteeGstin') || ctx.getAny(['granteeGstin']);
    state.granteeIncDate =
      subStr(gr, 'incorporationDate', 'granteeIncDate') || ctx.getAny(['granteeIncDate']);
    state.granteeEmail =
      subStr(gr, 'email', 'granteeEmail') ||
      ctx.getAny(['granteeEmail'], ['Second Party Official Email Address']) ||
      nested.party2?.email ||
      '';

    const rawNature =
      subStr(gr, 'natureOfOperations') ||
      ctx.getAny(['natureOfOperations'], ['Second Party Nature of Business Operations']) ||
      state.natureOfOperations;
    const knownNatureOps = [
      'Retail / Trading & General Merchandise',
      'IT / Software / Digital Services & Consultancy',
      'Food & Beverage / Cafe / Cloud Kitchen',
      'E-Commerce Fulfillment / Warehousing & Logistics',
      'Financial / Accounting / Legal Advisory Office',
      'Healthcare / Clinic / Pharmacy',
      'Custom / Other Business Activity',
    ];
    const matchedNature = knownNatureOps.find(
      (n) => n.toLowerCase() === rawNature.toLowerCase()
    );
    if (matchedNature) {
      state.natureOfOperations = matchedNature;
      state.customNatureOfOperations =
        subStr(gr, 'customNatureOfOperations') || ctx.getAny(['customNatureOfOperations']);
    } else if (rawNature) {
      state.natureOfOperations = 'Custom / Other Business Activity';
      state.customNatureOfOperations = rawNature;
    }

    state.granteeAddress =
      subStr(gr, 'address', 'granteeAddress') ||
      ctx.getAny(['granteeAddress']) ||
      nested.party2?.address ||
      '';
    state.granteeAddressDetails =
      ctx.getRaw('secondPartyAddressDetails') ||
      subVal(gr, 'addressDetails') ||
      (state.granteeAddress
        ? parseFlatAddressToAddressData(state.granteeAddress, state.selectedState)
        : null);
    state.granteeSignatoryName =
      subStr(gr, 'authorizedPerson', 'signatoryName', 'granteeSignatoryName') ||
      ctx.getAny(['granteeSignatoryName']) ||
      nested.party2?.fullName ||
      '';
    state.granteeSignatoryFatherName =
      subStr(gr, 'fatherName', 'granteeSignatoryFatherName') ||
      ctx.getAny(['granteeSignatoryFatherName'], ["Second Party Signatory Father's Name"]) ||
      nested.party2?.relativeName ||
      '';
    const grDesig = resolveDesignationPair(
      subStr(gr, 'designation', 'granteeDesignation') ||
        ctx.getAny(['granteeDesignation'], ['Second Party Signatory Designation']),
      state.granteeDesignation
    );
    state.granteeDesignation = grDesig.designation;
    state.granteeAuthDate =
      subStr(gr, 'authDate', 'granteeAuthDate') ||
      ctx.getAny(['granteeAuthDate'], ['Second Party Board Resolution / Auth Letter Date']);
    state.authorizationDocFile = coerceFilePayload(
      subVal(gr, 'authorizationDocFile') || ctx.getRaw('authorizationDocFile')
    );
    state.granteeEntityAuthConfirmed =
      subBool(gr, ['entityAuthConfirmed'], undefined) ??
      ctx.getBoolAny(['granteeEntityAuthConfirmed']);

    state.premisesAddress =
      subStr(pr, 'address', 'premisesAddress') ||
      ctx.getAny(['premisesAddress', 'propertyAddress'], ['Premises Complete Address']) ||
      order.legalData?.propertyDetails?.fullAddress ||
      '';
    state.wardNumber =
      subStr(pr, 'wardNumber') ||
      ctx.getAny(['wardNumber'], ['Municipal Ward Number / Zone']);
    state.propertyTaxAssessmentNo =
      subStr(pr, 'propertyTaxAssessmentNo') ||
      ctx.getAny(['propertyTaxAssessmentNo'], ['Property Tax Holding / Survey No.']);
    state.superBuiltupArea =
      subStr(pr, 'superBuiltupArea') ||
      ctx.getAny(['superBuiltupArea'], ['Super Built-up Area (Sq. Ft.)']);
    state.carpetArea =
      subStr(pr, 'carpetArea') ||
      ctx.getAny(['carpetArea'], ['Carpet Area (Sq. Ft.)']);
    state.buildingBoundaries = hydrateBoundaries(
      ctx,
      subVal(pr, 'boundaries'),
      pr
    );

    state.clauseMultiAgency =
      subBool(cl, ['clauseMultiAgency'], undefined) ??
      ctx.getBoolAny(['clauseMultiAgency'], [], true);
    state.clausePhysicalVerification =
      subBool(cl, ['clausePhysicalVerification'], undefined) ??
      ctx.getBoolAny(['clausePhysicalVerification'], [], true);
    state.clauseSignboard =
      subBool(cl, ['clauseSignboard'], undefined) ??
      ctx.getBoolAny(['clauseSignboard'], [], true);
    state.clauseBooks =
      subBool(cl, ['clauseBooks'], undefined) ??
      ctx.getBoolAny(['clauseBooks'], [], true);
    state.clauseStructural =
      subBool(cl, ['clauseStructural'], undefined) ??
      ctx.getBoolAny(['clauseStructural'], [], true);
    state.clauseFssai =
      subBool(cl, ['clauseFssai'], undefined) ??
      ctx.getBoolAny(['clauseFssai'], ['FSSAI Licensing Consent'], false);
    state.clauseFireSafety =
      subBool(cl, ['clauseFireSafety'], undefined) ??
      ctx.getBoolAny(['clauseFireSafety'], ['Fire Safety Compliance Consent'], false);
    state.clauseHealthTrade =
      subBool(cl, ['clauseHealthTrade'], undefined) ??
      ctx.getBoolAny(['clauseHealthTrade'], ['Health Trade License Consent'], false);
    state.meterLoadConsent =
      subBool(cl, ['meterLoadConsent'], undefined) ??
      ctx.getBoolAny(['meterLoadConsent'], ['Electricity Meter / Load Enhancement Consent'], false);

    const rawNocDur =
      subStr(cl, 'nocDuration') ||
      ctx.getAny(['nocDuration'], ['NOC Validity / Duration']) ||
      state.nocDuration;
    const knownNocDurations = [
      '1 Month',
      '2 Months',
      '3 Months',
      '6 Months',
      'Co-terminus with Tenancy',
      'Until Lease Validity',
      '11 Months',
      '1 Year',
      '2 Years',
      '3 Years',
      '5 Years',
      'Forever (until cancelled in writing)',
      'Custom',
    ];
    const matchedDur = knownNocDurations.find(
      (d) => d.toLowerCase() === rawNocDur.toLowerCase()
    );
    if (matchedDur) {
      state.nocDuration = matchedDur;
      state.customNocDuration =
        subStr(cl, 'customNocDuration') || ctx.getAny(['customNocDuration']);
    } else if (rawNocDur) {
      state.nocDuration = 'Custom';
      state.customNocDuration = rawNocDur;
    }

    const subPerm =
      subStr(cl, 'sublettingPermission') ||
      ctx.getAny(['sublettingPermission'], ['Sub-Letting & Co-Working Permission']);
    state.sublettingPermission = subPerm === 'Allowed' ? 'Allowed' : 'Not Allowed';
    state.propertyTaxEscalation =
      subStr(cl, 'propertyTaxEscalation') ||
      ctx.getAny(['propertyTaxEscalation'], ['Property Tax Escalation Responsibility']) ||
      state.propertyTaxEscalation;
    state.landlordIndemnityAccepted =
      subBool(cl, ['landlordIndemnityAccepted'], undefined) ??
      ctx.getBoolAny(['landlordIndemnityAccepted'], [], true);
    state.signatoryAuthorized =
      subBool(cl, ['signatoryAuthorized'], undefined) ??
      ctx.getBoolAny(['signatoryAuthorized'], [], false);
    state.customNocClauses = hydrateCustomClausesList(
      subVal(cl, 'customClauses', 'customNocClauses') ||
        ctx.getRaw('customNocClauses', 'customClauses'),
      order.legalData?.clauses
    );

    state.witness1 = w1;
    state.witness2 = w2;
    state.deliveryPreference = deliveryPref;
    state.shippingAddress = shippingAddress;
    state.shippingPincode = shippingPincode;
    state.shippingPhone = shippingPhone;
    state.pricing = pricingSummary;
    state.additionalFields = [];
    return state;
  }

  // ---------------- RENT & LEASE ----------------
  if (kind === 'rent_lease') {
    const ll = ctx.getSubObj('landlord');
    const tn = ctx.getSubObj('tenant');
    const ct = ctx.getSubObj('commercialTenant');
    const pd = ctx.getSubObj('propertyDetails', 'property');
    const lt = ctx.getSubObj('leaseTerms');
    const ltClauses = isRecord(lt?.clauses) ? lt.clauses : undefined;

    const lowerTitle = (order.formName || ctx.getAny(['docTitle']) || '').toLowerCase();
    const isCommercial =
      ctx.getRawStr('docCategory') === 'commercial' ||
      lowerTitle.includes('commercial') ||
      lowerTitle.includes('shop') ||
      lowerTitle.includes('office') ||
      lowerTitle.includes('warehouse') ||
      lowerTitle.includes('godown') ||
      Boolean(ct && Object.keys(ct).length > 0);

    const state = createDefaultRentLeaseState(
      ctx.getAny(['docTitle', 'documentTitle']) ||
        order.formName ||
        (isCommercial
          ? 'Commercial Shop / Office Rent Agreement'
          : '11th Month Rent Agreement'),
      isCommercial ? 'commercial' : 'residential'
    );
    state.selectedState = stateVal;

    const tp = ctx
      .getAny(['tenancyPurpose', 'purposeOfTenancy'], ['Purpose of Tenancy Specifics', 'Purpose of Tenancy'])
      .toLowerCase();
    if (tp.includes('mixed')) state.tenancyPurpose = 'mixed';
    else if (tp.includes('commercial')) state.tenancyPurpose = 'commercial';
    else if (tp.includes('residential')) state.tenancyPurpose = 'residential';

    state.mixedUseArea = ctx.getAny(['mixedUseArea'], ['Mixed Use Area Details']);
    state.stampProcurementMode = parseProcurementMode(
      nested.stampPaperMode ||
        ctx.getAny(['stampProcurementMode'], ['Stamp Paper Procurement Mode'])
    );
    state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));

    const rentStampNorm = normalizeStampDenomination(stampNum, [10, 20, 50, 100, 200, 300, 500, 1000]);
    state.stampValue = rentStampNorm.stampValue;
    state.customStampValue =
      ctx.getAny(['customStampValue']) || rentStampNorm.customStampValue;

    const rawRentPaidBy =
      ctx.getAny(['stampCostBorneBy', 'stampDutyPaidBy'], ['Stamp Duty Cost Paid By']) ||
      nested.stampDutyPaidBy ||
      order.stampDutyPaidBy ||
      '';
    const rentPaidNorm = normalizeRentLeasePaidBy(
      rawRentPaidBy,
      ctx.getAny(['customSplitText'], ['Custom Stamp Cost Split Details'])
    );
    state.stampCostBorneBy = rentPaidNorm.stampCostBorneBy;
    state.customSplitText = rentPaidNorm.customSplitText;

    const rawLlType =
      subStr(ll, 'entityType') ||
      nested.party1.entityType ||
      ctx.getAny(['landlordEntityType'], ['First Party Lessor / Landlord Entity Type']) ||
      state.landlordEntityType;
    state.landlordEntityType = normalizeRentLandlordEntityType(rawLlType) || state.landlordEntityType;

    state.landlordName =
      subStr(ll, 'name') ||
      nested.party1.fullName ||
      ctx.getAny(['landlordName'], ['First Party Entity Legal Name', 'First Party Full Legal Name']);
    state.landlordFatherName =
      subStr(ll, 'fatherName') ||
      nested.party1.relativeName ||
      ctx.getAny(['landlordFatherName'], ["First Party Father's / Husband's Name"]);
    state.landlordDob =
      subStr(ll, 'dobOrAge', 'dob') ||
      nested.party1.ageOrDob ||
      ctx.getAny(['landlordDob'], ['First Party Age / Date of Birth']);
    state.landlordPan =
      subStr(ll, 'pan') ||
      nested.party1.pan ||
      ctx.getAny(['landlordPan'], ['First Party Company / Firm PAN Card', 'First Party PAN Card Number']);
    state.landlordMobile =
      subStr(ll, 'mobile', 'phone') ||
      nested.party1.phone ||
      ctx.getAny(['landlordMobile'], ['First Party Current Mobile Number']);
    state.landlordEmail =
      subStr(ll, 'email') ||
      nested.party1.email ||
      ctx.getAny(['landlordEmail'], ['First Party Email Address']);
    state.landlordAddress =
      subStr(ll, 'corporateAddress', 'address') ||
      nested.party1.address ||
      ctx.getAny(['landlordAddress'], ['First Party Registered Office Address of Company', 'First Party Permanent Residential Address']);
    state.landlordAddressDetails =
      ctx.getRaw('firstPartyAddressDetails') ||
      subVal(ll, 'addressDetails') ||
      (state.landlordAddress
        ? parseFlatAddressToAddressData(state.landlordAddress, state.selectedState)
        : null);

    state.landlordSignatoryName =
      subStr(ll, 'authSignatoryName', 'signatoryName') ||
      ctx.getAny(['landlordSignatoryName'], ['First Party Authorized Signatory Name']);
    const llDesig = resolveDesignationPair(
      subStr(ll, 'authSignatoryDesignation', 'designation') ||
        ctx.getAny(['landlordDesignation'], ['First Party Signatory Designation']),
      state.landlordDesignation
    );
    state.landlordDesignation = llDesig.designation;
    state.landlordCustomDesignation =
      ctx.getAny(['landlordCustomDesignation']) || llDesig.customDesignation;
    state.landlordIncorporationDate =
      subStr(ll, 'landlordIncorporationDate', 'incorporationDate') ||
      ctx.getAny(['landlordIncorporationDate'], ['First Party Date of Incorporation']);
    state.landlordCompanyDetails = deepMergeDefined(
      DEFAULT_COMPANY_ENTITY_DETAILS,
      {
        ...(isRecord(ctx.getRaw('landlordCompanyDetails'))
          ? ctx.getRaw('landlordCompanyDetails')
          : {}),
        ...(rawLlType && rawLlType !== 'Individual' ? { subType: rawLlType } : {}),
        ...(subStr(ll, 'corporateRegNumber')
          ? { regNumber: subStr(ll, 'corporateRegNumber') }
          : {}),
        ...(subStr(ll, 'corporateGstin') ? { gstin: subStr(ll, 'corporateGstin') } : {}),
        ...(subStr(ll, 'corporateAuthDate')
          ? { authLetterDate: subStr(ll, 'corporateAuthDate') }
          : {}),
      }
    );
    state.landlordEntityAuthConfirmed =
      subBool(ll, ['landlordEntityAuthConfirmed', 'entityAuthConfirmed'], undefined) ??
      ctx.getBoolAny(['landlordEntityAuthConfirmed']);
    state.coOwners = hydrateCoOwnersList(subVal(ll, 'coOwners') || ctx.getRaw('coOwners'));

    const poaSub = isRecord(ll?.poaDetails) ? ll.poaDetails : undefined;
    state.isSignedThroughPOA =
      subBool(ll, ['hasPoa', 'isSignedThroughPOA'], undefined) ??
      nested.party1.signedByPoa ??
      ctx.getBoolAny(['isSignedThroughPOA', 'signedByPoa'], ['First Party Signing via Power of Attorney (POA)']);
    state.poaHolderName =
      subStr(poaSub, 'poaName', 'poaHolderName') ||
      nested.party1.poaHolderName ||
      ctx.getAny(['poaHolderName'], ['First Party POA Holder Full Name']);
    state.poaHolderFatherName =
      subStr(poaSub, 'poaHolderFatherName', 'fatherName') ||
      ctx.getAny(['poaHolderFatherName']);
    state.poaDate = subStr(poaSub, 'poaDate', 'date') || ctx.getAny(['poaDate']);
    state.poaRegistrationDetails =
      subStr(poaSub, 'poaAddress', 'poaRegistrationDetails') ||
      ctx.getAny(['poaRegistrationDetails'], ['First Party POA Holder Address']);
    state.poaFile = coerceFilePayload(subVal(poaSub, 'poaFile') || ctx.getRaw('poaFile'));

    state.ownershipProofType =
      subStr(ll, 'ownershipProofType') ||
      nested.party1.propertyOwnershipProofType ||
      ctx.getAny(['ownershipProofType', 'propertyOwnershipProofType'], ['First Party Proof of Property Ownership Type']) ||
      state.ownershipProofType;
    state.propertyDocFile = coerceFilePayload(
      subVal(ll, 'propertyDocFile') || ctx.getRaw('propertyDocFile')
    );

    // Page 3 - Residential Tenant
    state.tenantName =
      subStr(tn, 'name') ||
      (!isCommercial ? nested.party2?.fullName : '') ||
      ctx.getAny(['tenantName'], ['Second Party Tenant Full Legal Name']);
    state.tenantFatherName =
      subStr(tn, 'fatherName') ||
      (!isCommercial ? nested.party2?.relativeName : '') ||
      ctx.getAny(['tenantFatherName'], ["Second Party Tenant Father's / Husband's Name"]);
    state.tenantDob =
      subStr(tn, 'age', 'dob') ||
      (!isCommercial ? nested.party2?.ageOrDob : '') ||
      ctx.getAny(['tenantDob'], ['Second Party Tenant Age / Date of Birth']);
    state.tenantPan =
      subStr(tn, 'pan') ||
      (!isCommercial ? nested.party2?.pan : '') ||
      ctx.getAny(['tenantPan'], ['Second Party Tenant PAN Card Number']);
    state.tenantMobile =
      subStr(tn, 'mobile', 'phone') ||
      (!isCommercial ? nested.party2?.phone : '') ||
      ctx.getAny(['tenantMobile'], ['Second Party Tenant Mobile Number']);
    state.tenantEmail =
      subStr(tn, 'email') ||
      (!isCommercial ? nested.party2?.email : '') ||
      ctx.getAny(['tenantEmail'], ['Second Party Tenant Email Address']);
    state.tenantAddress =
      subStr(tn, 'address') ||
      (!isCommercial ? nested.party2?.address : '') ||
      ctx.getAny(['tenantAddress'], ['Second Party Tenant Permanent Native Address']);
    state.tenantAddressDetails =
      (!isCommercial ? ctx.getRaw('secondPartyAddressDetails') : null) ||
      subVal(tn, 'addressDetails') ||
      (state.tenantAddress
        ? parseFlatAddressToAddressData(state.tenantAddress, state.selectedState)
        : null);

    const rawOcc =
      subVal(tn, 'coOccupants') ||
      ctx.getRaw('coOccupants', 'occupants', 'occupantDetails');
    if (Array.isArray(rawOcc)) {
      state.coOccupants = rawOcc.map(
        (o: any, idx: number): W1CoOccupant => ({
          id: asStr(o?.id) || `occ_${idx}`,
          name: asStr(o?.name || o?.fullName),
          fatherName: asStr(o?.fatherName || o?.relationship || o?.relation),
          dob: asStr(o?.dob || o?.age),
          pan: asStr(o?.pan || o?.idNumber),
        })
      );
    }

    // Page 3 - Commercial Tenant
    state.commSubType =
      subStr(ct, 'entityType') ||
      ctx.getAny(['commSubType'], ['Second Party Business Entity Type']) ||
      state.commSubType;
    state.commCompanyName =
      subStr(ct, 'companyName') ||
      ctx.getAny(['commCompanyName'], ['Second Party Registered Company / Firm Name']) ||
      (isCommercial ? nested.party2?.fullName || state.tenantName : '');
    state.commSignatoryName =
      subStr(ct, 'repName', 'signatoryName') ||
      ctx.getAny(['commSignatoryName'], ['Second Party Authorized Representative Full Legal Name']) ||
      state.tenantName;
    state.commSignatoryFatherName =
      subStr(ct, 'repFatherName', 'fatherName') ||
      ctx.getAny(['commSignatoryFatherName']) ||
      state.tenantFatherName;
    const commDesig = resolveDesignationPair(
      subStr(ct, 'repDesignation', 'designation') ||
        ctx.getAny(['commDesignation'], ['Second Party Representative Designation']),
      state.commDesignation
    );
    state.commDesignation = commDesig.designation;
    state.commCustomDesignation =
      ctx.getAny(['commCustomDesignation']) || commDesig.customDesignation;
    state.commPan =
      subStr(ct, 'companyPan', 'pan') ||
      ctx.getAny(['commPan'], ['Second Party Company / Firm PAN Card']) ||
      (isCommercial ? nested.party2?.pan : '') ||
      state.tenantPan;
    state.commCin =
      subStr(ct, 'cin') ||
      ctx.getAny(['commCin'], ['Second Party CIN / LLPIN / Registration No.']);
    state.commGstin =
      subStr(ct, 'gstin') ||
      ctx.getAny(['commGstin'], ['Second Party Company / Firm GSTIN Number']);
    state.commIncDate =
      subStr(ct, 'incorporationDate') ||
      ctx.getAny(['commIncDate'], ['Second Party Date of Incorporation']);
    state.commAuthDate =
      subStr(ct, 'authLetterDate') ||
      ctx.getAny(['commAuthDate'], ['Second Party Board Resolution / Auth Letter Date']);
    state.commEmail =
      subStr(ct, 'email') ||
      ctx.getAny(['commEmail'], ['Second Party Commercial Tenant Email Address']) ||
      (isCommercial ? nested.party2?.email : '') ||
      state.tenantEmail;
    state.commMobile =
      subStr(ct, 'mobile', 'phone') ||
      ctx.getAny(['commMobile'], ['Second Party Commercial Tenant Mobile Number']) ||
      (isCommercial ? nested.party2?.phone : '') ||
      state.tenantMobile;
    state.commRegisteredAddress =
      subStr(ct, 'officeAddress', 'address') ||
      ctx.getAny(['commRegisteredAddress'], ['Second Party Registered Office Address of Company']) ||
      (isCommercial ? nested.party2?.address : '') ||
      state.tenantAddress;
    state.commRegisteredAddressDetails =
      (isCommercial ? ctx.getRaw('secondPartyAddressDetails') : null) ||
      subVal(ct, 'addressDetails') ||
      (state.commRegisteredAddress
        ? parseFlatAddressToAddressData(state.commRegisteredAddress, state.selectedState)
        : null);
    state.authDocFile = coerceFilePayload(
      subVal(ct, 'authDocFile') || ctx.getRaw('authDocFile')
    );
    state.commEntityAuthConfirmed =
      subBool(ct, ['entityAuthConfirmed'], undefined) ??
      ctx.getBoolAny(['commEntityAuthConfirmed']);

    // Page 4 - Property Details
    const prop = order.legalData?.propertyDetails;
    state.propertyAddress =
      subStr(pd, 'propertyAddress', 'fullAddress', 'address') ||
      prop?.fullAddress ||
      ctx.getAny(
        ['propertyAddress', 'premisesAddress'],
        ['Property Address', 'Rented Property Address', 'Complete Property Address']
      );
    state.propertyType =
      subStr(pd, 'propertyType', 'premisesType') ||
      prop?.premisesType ||
      ctx.getAny(['propertyType', 'premisesType'], ['Property Type']) ||
      state.propertyType;

    const furnRaw = (
      subStr(pd, 'furnishingStatus') ||
      ctx.getAny(['furnishingStatus'], ['Furnishing Status'])
    ).toLowerCase();
    if (furnRaw.includes('unfurnish')) state.furnishingStatus = 'Unfurnished';
    else if (furnRaw.includes('semi')) state.furnishingStatus = 'Semi-Furnished';
    else if (furnRaw.includes('furnish')) state.furnishingStatus = 'Fully Furnished';

    const fiRaw = subVal(pd, 'furnishedItems') ?? ctx.getRaw('furnishedItems');
    if (Array.isArray(fiRaw)) {
      state.furnishedItems = fiRaw.length > 0 ? JSON.stringify(fiRaw) : '';
    } else {
      state.furnishedItems = asStr(fiRaw);
    }

    state.buildingBoundaries = hydrateBoundaries(ctx, subVal(pd, 'boundaries'), pd);

    // Page 5 - Lease Terms & Clauses
    const rawTenure =
      subStr(lt, 'leaseTenure') ||
      ctx.getAny(['leaseTenure'], ['Lease Tenure (Duration)', 'Lease Tenure']);
    const tenureNorm = normalizeRentTenure(rawTenure, prop?.agreementDurationMonths);
    if (tenureNorm.leaseTenure) {
      state.leaseTenure = tenureNorm.leaseTenure;
      state.customTenure =
        ctx.getAny(['customTenure'], ['Custom Lease Tenure (Months)']) ||
        tenureNorm.customTenure;
    }

    state.leaseStartDate =
      subStr(lt, 'leaseStartDate', 'commencementDate') ||
      ctx.getAny(['leaseStartDate', 'leaseCommencementDate'], ['Lease Start Date', 'Lease Commencement Date']);
    state.monthlyRent =
      subStr(lt, 'monthlyRent') ||
      (prop?.monthlyRentOrConsideration !== undefined
        ? String(prop.monthlyRentOrConsideration)
        : '') ||
      ctx.getAny(['monthlyRent'], ['Monthly Rent Amount (INR)', 'Monthly Rent']);
    state.rentDueDate =
      subStr(lt, 'rentDueDate') ||
      ctx.getAny(['rentDueDate'], ['Rent Due Date', 'Monthly Rent Due Date']) ||
      state.rentDueDate;
    state.securityDeposit =
      subStr(lt, 'securityDeposit') ||
      (prop?.securityDeposit !== undefined ? String(prop.securityDeposit) : '') ||
      ctx.getAny(['securityDeposit'], ['Security Deposit Amount (INR)', 'Security Deposit']);
    state.noticePeriod =
      subStr(lt, 'noticePeriod') ||
      ctx.getAny(['noticePeriod'], ['Notice Period Duration', 'Termination Notice Period']) ||
      (prop?.noticePeriodDays ? `${prop.noticePeriodDays} Days` : state.noticePeriod);

    const rawPayMode =
      subStr(lt, 'paymentChannel', 'paymentMode') ||
      ctx.getAny(['paymentMode', 'paymentChannel'], ['Rent Payment Channel', 'Rent Payment Mode']);
    state.paymentMode = normalizeRentPaymentMode(rawPayMode) || state.paymentMode;

    const hydratedUtils = hydrateUtilityBillsList(
      subVal(lt, 'utilityBills') ?? ctx.getRaw('utilityBillsPaidByTenant'),
      ctx
    );
    if (hydratedUtils.length > 0) {
      state.utilityBillsPaidByTenant = hydratedUtils;
    }

    const rawSocMaint =
      subStr(lt, 'societyMaintenanceBy') ||
      ctx.getAny(['societyMaintenanceBy'], ['Society Maintenance Charge Who Pay', 'Society Maintenance']);
    state.societyMaintenanceBy = normalizeSocietyMaintenance(rawSocMaint) || state.societyMaintenanceBy;

    state.maintenanceAmount =
      subStr(lt, 'maintenanceAmount') ||
      ctx.getAny(['maintenanceAmount'], ['Monthly Maintenance']);

    state.smallRepairCostBy =
      normalizeRepairBearer(
        subStr(lt, 'smallMaintenanceBy', 'smallRepairCostBy') ||
          ctx.getAny(['smallRepairCostBy', 'smallMaintenanceBy'], ['Small Maintenance Bearer'])
      ) || state.smallRepairCostBy;
    state.bigRepairCostBy =
      normalizeRepairBearer(
        subStr(lt, 'bigMaintenanceBy', 'bigRepairCostBy') ||
          ctx.getAny(['bigRepairCostBy', 'bigMaintenanceBy'], ['Big Maintenance Bearer'])
      ) || state.bigRepairCostBy;

    state.rentEscalation =
      subStr(lt, 'rentEscalation') ||
      ctx.getAny(['rentEscalation'], ['Rent Escalation Clause']) ||
      state.rentEscalation;
    state.delayedRentInterest =
      subStr(lt, 'delayedRentInterest') ||
      ctx.getAny(['delayedRentInterest'], ['Delayed Rent Interest']) ||
      state.delayedRentInterest;

    state.clauseSubletting =
      subBool(ltClauses, ['clauseSubletting'], undefined) ??
      ctx.getBoolAny(['clauseSubletting'], [], true);
    state.clausePetsAllowed =
      subBool(ltClauses, ['clausePetsAllowed'], undefined) ??
      ctx.getBoolAny(['clausePetsAllowed'], [], false);
    state.clauseStructural =
      subBool(ltClauses, ['clauseStructural'], undefined) ??
      ctx.getBoolAny(['clauseStructural'], [], true);
    state.clauseInspection =
      subBool(ltClauses, ['clauseInspection'], undefined) ??
      ctx.getBoolAny(['clauseInspection'], [], true);
    state.clauseForceMajeure =
      subBool(ltClauses, ['clauseForceMajeure'], undefined) ??
      ctx.getBoolAny(['clauseForceMajeure'], [], true);

    const hasLockInBool = subBool(lt, ['hasLockInPeriod'], undefined);
    const lockInRaw = ctx.getAny(['lockInPeriod'], ['Lock-in Period Applicable']);
    if (
      hasLockInBool === true ||
      lockInRaw.toLowerCase() === 'yes' ||
      Number(prop?.lockInPeriodMonths) > 0
    ) {
      state.lockInPeriod = 'Yes';
      const dur =
        subStr(lt, 'lockInPeriod') ||
        ctx.getAny(['lockInDuration'], ['Lock-in Period Duration']) ||
        (prop?.lockInPeriodMonths ? `${prop.lockInPeriodMonths} Months` : '');
      state.lockInDuration = dur === 'None' ? '' : dur;
      state.lockInFine =
        subStr(lt, 'lockInFineAmount', 'lockInFine') ||
        ctx.getAny(['lockInFine'], ['Lock-in Break Fine / Fee (INR)']);
    } else if (hasLockInBool === false || lockInRaw.toLowerCase() === 'no') {
      state.lockInPeriod = 'No';
    }

    state.latePaymentFees = deepMergeDefined(
      DEFAULT_LATE_PAYMENT_FEES,
      subVal(lt, 'latePayment') || ctx.getRaw('latePaymentFees')
    );
    state.signatoryAuthorized =
      subBool(lt, ['signatoryAuthorized'], undefined) ??
      ctx.getBoolAny(['signatoryAuthorized'], [], false);
    state.customClauses = hydrateCustomClausesList(
      subVal(lt, 'customClauses') || ctx.getRaw('customClauses'),
      order.legalData?.clauses
    );

    state.witness1 = w1;
    state.witness2 = w2;
    state.deliveryPreference = deliveryPref;
    state.shippingAddress = shippingAddress;
    state.shippingPincode = shippingPincode;
    state.shippingPhone = shippingPhone;
    state.pricing = pricingSummary;
    state.additionalFields = [];
    return state;
  }

  // ---------------- DOCUMENT WIZARD (23 TEMPLATES + GENERIC) ----------------
  const fp = ctx.getSubObj('firstParty');
  const sp = ctx.getSubObj('secondParty');
  const docDetails = ctx.getSubObj('documentDetails');

  const docTitle =
    ctx.getAny(['docTitle', 'selectedDocTitle', 'documentTitle'], ['Selected Document Type']) ||
    order.legalData?.documentTitle ||
    order.formName ||
    'Used Electronics/Gadget Sales and Purchase Agreement';
  const state = createDefaultDocumentWizardState(
    docTitle,
    nested.documentCategory ||
      ctx.getAny(['category', 'documentCategory'], ['Document Category']) ||
      'Legal Documents'
  );

  state.selectedState = stateVal;
  state.stampProcurementMode = parseProcurementMode(
    nested.stampPaperMode ||
      ctx.getAny(
        ['stampProcurementMode', 'stampPaperMode'],
        ['Stamp Paper Override / Procurement Mode', 'Stamp Paper Procurement Mode']
      )
  );
  state.physicalStampFile = coerceFilePayload(ctx.getRaw('physicalStampFile'));

  const dwStampNorm = normalizeStampDenomination(stampNum, [20, 50, 100, 200, 300, 500, 1000]);
  state.stampValue = dwStampNorm.stampValue;
  state.customStampValue =
    ctx.getAny(['customStampValue']) || dwStampNorm.customStampValue;

  const rawDwPaidBy =
    ctx.getAny(['stampCostBorneBy', 'stampDutyPaidBy', 'paidBy'], ['Stamp Duty Paid By', 'Stamp Cost Paid By']) ||
    nested.stampDutyPaidBy ||
    order.stampDutyPaidBy ||
    '';
  const dwPaidNorm = normalizeDocWizardPaidBy(rawDwPaidBy);
  state.stampCostBorneBy = dwPaidNorm.stampCostBorneBy;
  state.customSplitText =
    ctx.getAny(['customSplitText']) || dwPaidNorm.customSplitText;

  // First Party (strictly scoped to `firstParty` before flat/nested fallbacks)
  const fpTypeRaw = (
    subStr(fp, 'entityType') ||
    nested.party1.entityType ||
    ctx.getAny(['firstPartyEntityType', 'firstPartyType'], ['First Party Entity Type'])
  ).toLowerCase();
  state.firstPartyType =
    fpTypeRaw.includes('company') || fpTypeRaw.includes('firm')
      ? 'Company / Firm'
      : 'Individual';

  const fpNameFromObj = subStr(fp, 'name');
  state.firstPartyName =
    fpNameFromObj ||
    nested.party1.fullName ||
    ctx.getAny(
      ['firstPartyName'],
      ['First Party Full Legal Name', 'First Party Full Legal Name (Present Name)']
    );
  state.firstPartyFatherName =
    subStr(fp, 'fatherName') ||
    nested.party1.relativeName ||
    ctx.getAny(['firstPartyFatherName'], ["First Party Father's / Husband's Name"]);
  state.firstPartyDobOrAge =
    subStr(fp, 'ageOrIncDate', 'dobOrAge') ||
    nested.party1.ageOrDob ||
    ctx.getAny(['firstPartyAgeOrIncDate', 'firstPartyDobOrAge'], ['First Party Age / Date of Birth']);
  state.firstPartyPan =
    subStr(fp, 'pan') ||
    nested.party1.pan ||
    ctx.getAny(['firstPartyPan'], ['First Party PAN Card Number', 'First Party Company / Firm PAN Card']);
  state.firstPartyEmail =
    subStr(fp, 'email') ||
    nested.party1.email ||
    ctx.getAny(['firstPartyEmail'], ['First Party Email Address']);
  state.firstPartyMobile =
    subStr(fp, 'mobile', 'phone') ||
    nested.party1.phone ||
    ctx.getAny(['firstPartyMobile'], ['First Party Mobile Number', 'First Party Authorized Mobile Number']);
  state.firstPartyAddress =
    subStr(fp, 'address') ||
    nested.party1.address ||
    ctx.getAny(
      ['firstPartyAddress'],
      ['First Party Complete Permanent Address', 'First Party Registered Office / Business Address']
    );
  state.firstPartyAddressDetails =
    subVal(fp, 'addressDetails') ||
    ctx.getRaw('firstPartyAddressDetails') ||
    (state.firstPartyAddress
      ? parseFlatAddressToAddressData(state.firstPartyAddress, state.selectedState)
      : null);

  state.firstPartyCompanyName =
    ctx.getAny(['firstPartyCompanyName'], ['First Party Registered Company / Firm Name']) ||
    (state.firstPartyType === 'Company / Firm' ? fpNameFromObj || state.firstPartyName : '');
  state.firstPartySignatoryName =
    subStr(fp, 'signatory', 'signatoryName') ||
    ctx.getAny(
      ['firstPartySignatory', 'firstPartySignatoryName'],
      ['First Party Authorized Signatory / Proprietor Name']
    );

  const fpDesig = resolveDesignationPair(
    subStr(fp, 'designation') ||
      ctx.getAny(['firstPartyDesignation'], ['First Party Signatory Designation']),
    state.firstPartyDesignation
  );
  state.firstPartyDesignation = fpDesig.designation;
  state.firstPartyCustomDesignation =
    ctx.getAny(['firstPartyCustomDesignation']) || fpDesig.customDesignation;
  state.firstPartyIncorporationDate =
    subStr(fp, 'ageOrIncDate', 'incorporationDate') ||
    ctx.getAny(['firstPartyIncorporationDate', 'firstPartyAgeOrIncDate'], ['First Party Date of Incorporation']) ||
    state.firstPartyDobOrAge;
  state.firstPartyCompanyDetails = deepMergeDefined(
    DEFAULT_COMPANY_ENTITY_DETAILS,
    subVal(fp, 'companyDetails') || ctx.getRaw('firstPartyCompanyDetails')
  );
  state.firstPartyEntityAuthConfirmed =
    subBool(fp, ['entityAuthConfirmed'], undefined) ??
    ctx.getBoolAny(
      ['firstPartyEntityAuthConfirmed'],
      ['First Party Entity Signing Authorization Confirmed'],
      false
    );

  const relRaw =
    subStr(fp, 'relationToFirstChild', 'relationToGirlChild') ||
    ctx.getAny(
      ['firstChildRelation', 'singleGirlChildRelation', 'firstChildDeponentRelation'],
      ['First Party Relation to First Child', 'First Party Relation to Girl Child']
    );
  state.firstChildDeponentRelation = normalizeRelationChoice(relRaw);
  state.firstChildDeponentOtherRelation =
    subStr(fp, 'otherRelationWithChild', 'otherRelationWithGirlChild') ||
    ctx.getAny(
      ['firstChildOtherRelation', 'singleGirlChildOtherRelation', 'firstChildDeponentOtherRelation'],
      ['First Party Relation with Child', 'First Party Relation with Girl Child']
    );

  // Conditional Page 3: Minor Guardian & Anti-Ragging Role
  state.minorGuardianDetails = deepMergeDefined(
    state.minorGuardianDetails,
    ctx.getSubObj('minorGuardian') ||
      subVal(docDetails, 'minorGuardianDetails') ||
      ctx.getRaw('minorGuardianDetails')
  );
  if (!state.minorGuardianDetails.selectedParent) {
    const selParent = ctx.getAny([], ['Select Parents']);
    if (selParent === 'Fathers' || selParent === 'Mothers') {
      state.minorGuardianDetails.selectedParent = selParent;
      const prefix = selParent === 'Mothers' ? "Mother's" : "Father's";
      const targetKey = selParent === 'Mothers' ? 'mother' : 'father';
      state.minorGuardianDetails[targetKey] = {
        ...state.minorGuardianDetails[targetKey],
        name: state.minorGuardianDetails[targetKey].name || ctx.getAny([], [`${prefix} Name`]),
        dob: state.minorGuardianDetails[targetKey].dob || ctx.getAny([], [`${prefix} Date of Birth`]),
        phone: state.minorGuardianDetails[targetKey].phone || ctx.getAny([], [`${prefix} Phone Number`]),
        email: state.minorGuardianDetails[targetKey].email || ctx.getAny([], [`${prefix} Email Address`]),
        sameAddressAsMinor: ctx.getBoolAny([], ['Same residential address of use'], state.minorGuardianDetails[targetKey].sameAddressAsMinor),
        address: state.minorGuardianDetails[targetKey].address || ctx.getAny([], [`${prefix} Residential Address`]),
        pan: state.minorGuardianDetails[targetKey].pan || ctx.getAny([], [`${prefix} PAN Card Number`]),
      };
      if (!state.minorGuardianDetails.guardianDeclared) {
        state.minorGuardianDetails.guardianDeclared = ctx.getBoolAny([], [MINOR_GUARDIAN_DECLARE_TEXT], false);
      }
    }
  }

  state.antiRaggingRoleDetails = deepMergeDefined(
    state.antiRaggingRoleDetails,
    ctx.getSubObj('antiRaggingRole') ||
      subVal(docDetails, 'antiRaggingRoleDetails') ||
      ctx.getRaw('antiRaggingRoleDetails')
  );
  if (!state.antiRaggingRoleDetails.makerRole) {
    const maker = ctx.getAny([], ['Who is making this affidavit?']);
    if (maker === 'As a student' || maker === 'As a parent or guardian') {
      state.antiRaggingRoleDetails.makerRole = maker;
      const rel = ctx.getAny([], ['Select Parents / Relationship']) as AntiRaggingParentRelation;
      if (rel) {
        const prefix = rel === 'Fathers' ? "Father's" : rel === 'Mothers' ? "Mother's" : "Guardian's";
        state.antiRaggingRoleDetails.parentGuardian = {
          ...state.antiRaggingRoleDetails.parentGuardian,
          relation: rel,
          customRelation: ctx.getAny([], ['Relationship with Student']),
          name: ctx.getAny([], [`${prefix} Name`]),
          dobOrAge: ctx.getAny([], [`${prefix} Date of Birth / Age`]),
          phone: ctx.getAny([], [`${prefix} Phone Number`]),
          email: ctx.getAny([], [`${prefix} Email Address`]),
          sameAddressAsStudent: ctx.getBoolAny([], ['Same residential address of use'], false),
          address: ctx.getAny([], [`${prefix} Residential Address`]),
        };
        state.antiRaggingRoleDetails.minorGuardianDeclared = ctx.getBoolAny(
          [],
          [ANTI_RAGGING_MINOR_DECLARE_TEXT],
          state.antiRaggingRoleDetails.minorGuardianDeclared
        );
      }
    }
  }

  // Second Party (strictly scoped to `secondParty` before flat/nested fallbacks)
  const spTypeRaw = (
    subStr(sp, 'entityType') ||
    nested.party2?.entityType ||
    ctx.getAny(['secondPartyEntityType', 'secondPartyType'], ['Second Party Entity Type'])
  ).toLowerCase();
  state.secondPartyType =
    spTypeRaw.includes('company') || spTypeRaw.includes('firm')
      ? 'Company / Firm'
      : 'Individual';

  const spNameFromObj = subStr(sp, 'name');
  state.secondPartyName =
    spNameFromObj ||
    nested.party2?.fullName ||
    ctx.getAny(
      ['secondPartyName'],
      ['Second Party Full Legal Name', 'Second Party Registered Company / Firm Name']
    );
  state.secondPartyFatherName =
    subStr(sp, 'fatherName') ||
    nested.party2?.relativeName ||
    ctx.getAny(['secondPartyFatherName'], ["Second Party Father's / Husband's Name"]);
  state.secondPartyDobOrAge =
    subStr(sp, 'ageOrIncDate', 'dobOrAge') ||
    nested.party2?.ageOrDob ||
    ctx.getAny(['secondPartyAgeOrIncDate', 'secondPartyDobOrAge'], ['Second Party Age / Date of Birth']);
  state.secondPartyPan =
    subStr(sp, 'pan') ||
    nested.party2?.pan ||
    ctx.getAny(['secondPartyPan'], ['Second Party PAN Card Number', 'Second Party Company / Firm PAN Card']);
  state.secondPartyEmail =
    subStr(sp, 'email') ||
    nested.party2?.email ||
    ctx.getAny(['secondPartyEmail'], ['Second Party Email Address']);
  state.secondPartyMobile =
    subStr(sp, 'mobile', 'phone') ||
    nested.party2?.phone ||
    ctx.getAny(['secondPartyMobile'], ['Second Party Mobile Number', 'Second Party Authorized Mobile Number']);
  state.secondPartyAddress =
    subStr(sp, 'address') ||
    nested.party2?.address ||
    ctx.getAny(
      ['secondPartyAddress'],
      ['Second Party Complete Permanent Address', 'Second Party Registered Office / Business Address']
    );
  state.secondPartyAddressDetails =
    subVal(sp, 'addressDetails') ||
    ctx.getRaw('secondPartyAddressDetails') ||
    (state.secondPartyAddress
      ? parseFlatAddressToAddressData(state.secondPartyAddress, state.selectedState)
      : null);

  state.secondPartyCompanyName =
    ctx.getAny(['secondPartyCompanyName'], ['Second Party Registered Company / Firm Name']) ||
    (state.secondPartyType === 'Company / Firm' ? spNameFromObj || state.secondPartyName : '');
  state.secondPartySignatoryName =
    subStr(sp, 'signatory', 'signatoryName') ||
    ctx.getAny(
      ['secondPartySignatory', 'secondPartySignatoryName'],
      ['Second Party Authorized Signatory / Proprietor Name']
    );
  const spDesig = resolveDesignationPair(
    subStr(sp, 'designation') ||
      ctx.getAny(['secondPartyDesignation'], ['Second Party Signatory Designation']),
    state.secondPartyDesignation
  );
  state.secondPartyDesignation = spDesig.designation;
  state.secondPartyCustomDesignation =
    ctx.getAny(['secondPartyCustomDesignation']) || spDesig.customDesignation;
  state.secondPartyIncorporationDate =
    subStr(sp, 'ageOrIncDate', 'incorporationDate') ||
    ctx.getAny(['secondPartyIncorporationDate', 'secondPartyAgeOrIncDate'], ['Second Party Date of Incorporation']) ||
    state.secondPartyDobOrAge;
  state.secondPartyCompanyDetails = deepMergeDefined(
    DEFAULT_COMPANY_ENTITY_DETAILS,
    subVal(sp, 'companyDetails') || ctx.getRaw('secondPartyCompanyDetails')
  );
  state.secondPartyEntityAuthConfirmed =
    subBool(sp, ['entityAuthConfirmed'], undefined) ??
    ctx.getBoolAny(
      ['secondPartyEntityAuthConfirmed'],
      ['Second Party Entity Signing Authorization Confirmed'],
      false
    );

  // Generic Page 4 fallback + custom terms
  state.purposeSummary =
    subStr(docDetails, 'scopeOfWork', 'purposeSummary') ||
    nested.purpose ||
    ctx.getAny(['scopeOfWork', 'purposeSummary'], ['Deliverables & Scope of Work', 'Scope / Statement / Core Clauses']);
  state.considerationAmount =
    subStr(docDetails, 'considerationAmount') ||
    ctx.getAny(['considerationAmount'], ['Financial Consideration / Fee (₹)', 'Consideration / Financial Terms']);
  state.jurisdictionCity =
    subStr(docDetails, 'exclusivityTerritory', 'jurisdictionCity') ||
    ctx.getAny(['exclusivityTerritory', 'jurisdictionCity'], ['Territory / Platforms', 'Territory / Jurisdiction Scope']);
  state.effectiveDate =
    subStr(docDetails, 'durationMonths', 'effectiveDate') ||
    ctx.getAny(['durationMonths', 'effectiveDate'], ['Validity / Duration', 'Duration / Validity Months']);
  state.terminationNoticeDays =
    subStr(docDetails, 'noticePeriod', 'terminationNoticeDays') ||
    ctx.getAny(['noticePeriod', 'terminationNoticeDays'], ['Termination / Notice Period', 'Notice Period / Termination Clause']);
  state.agreementValidity = deepMergeDefined(
    DEFAULT_AGREEMENT_VALIDITY,
    subVal(docDetails, 'agreementValidity') || ctx.getRaw('agreementValidity')
  );
  state.signatoryAuthorized =
    subBool(docDetails, ['signatoryAuthorized'], undefined) ??
    ctx.getBoolAny(['signatoryAuthorized'], [], false);
  state.customClauses = hydrateCustomClausesList(
    subVal(docDetails, 'customClauses') || ctx.getRaw('customClauses'),
    order.legalData?.clauses
  );

  const rawCustomTerms =
    subVal(docDetails, 'customTerms') || ctx.getRaw('customTerms');
  if (Array.isArray(rawCustomTerms)) {
    state.customTerms = rawCustomTerms.map(
      (t: any, idx: number): CustomKeyValueTerm => ({
        id: asStr(t?.id) || `term_${idx}`,
        title: asStr(t?.title),
        description: asStr(t?.description),
      })
    );
  } else if (Array.isArray(order.legalData?.clauses)) {
    const customOnly = order.legalData.clauses.filter((c) => c.isCustom);
    if (customOnly.length > 0) {
      state.customTerms = customOnly.map((c, idx) => ({
        id: c.id || `term_${idx}`,
        title: c.title || '',
        description: c.body || '',
      }));
    }
  }

  // Hydrate ALL 23 Page 4 specialized objects from top-level AND nested documentDetails (plus Website 1 aliases)
  const mergePage4 = <T extends Record<string, any>>(
    defaults: T,
    ...keys: string[]
  ): T => {
    let out = defaults;
    for (const k of keys) {
      const top = ctx.getRaw(k);
      if (isRecord(top)) out = deepMergeDefined(out, top);
      const fromDoc = subVal(docDetails, k);
      if (isRecord(fromDoc)) out = deepMergeDefined(out, fromDoc);
    }
    return out;
  };

  state.contentRightsDetails = mergePage4(
    state.contentRightsDetails,
    'contentRightsDetails'
  );
  state.copyrightTransferDetails = mergePage4(
    state.copyrightTransferDetails,
    'copyrightTransferDetails'
  );
  state.creatorSponsorshipDetails = mergePage4(
    state.creatorSponsorshipDetails,
    'creatorSponsorshipDetails',
    'creatorDetails'
  );
  state.freelancerDetails = mergePage4(
    state.freelancerDetails,
    'freelancerDetails'
  );
  state.ndaDetails = mergePage4(state.ndaDetails, 'ndaDetails');
  state.videoAudioDetails = mergePage4(
    state.videoAudioDetails,
    'videoAudioDetails'
  );
  state.proprietorshipDetails = mergePage4(
    state.proprietorshipDetails,
    'proprietorshipDetails'
  );
  state.founderDetails = mergePage4(state.founderDetails, 'founderDetails');
  state.equipmentLeaseDetails = mergePage4(
    state.equipmentLeaseDetails,
    'equipmentLeaseDetails'
  );
  state.generalConsentDetails = mergePage4(
    state.generalConsentDetails,
    'generalConsentDetails'
  );
  state.declarationLetterDetails = mergePage4(
    state.declarationLetterDetails,
    'declarationLetterDetails'
  );
  state.oldVehicleDetails = mergePage4(
    state.oldVehicleDetails,
    'oldVehicleDetails',
    'oldVehicleDeclarationDetails'
  );
  state.usedElectronicsDetails = mergePage4(
    state.usedElectronicsDetails,
    'usedElectronicsDetails'
  );
  state.nameChangeDetails = mergePage4(
    state.nameChangeDetails,
    'nameChangeDetails'
  );
  const uploadedDocsRaw = ctx.getRaw('uploadedDocuments');
  state.nameChangeProofFile = coerceFilePayload(
    ctx.getRaw('nameChangeProofFile') ||
      subVal(docDetails, 'nameChangeProofFile') ||
      (Array.isArray(uploadedDocsRaw) ? uploadedDocsRaw[0] : undefined)
  );
  state.addressProofDetails = mergePage4(
    state.addressProofDetails,
    'addressProofDetails'
  );
  state.dobCorrectionDetails = mergePage4(
    state.dobCorrectionDetails,
    'dobCorrectionDetails'
  );
  state.lossOfDocumentDetails = mergePage4(
    state.lossOfDocumentDetails,
    'lossOfDocumentDetails'
  );
  state.antiRaggingDetails = mergePage4(
    state.antiRaggingDetails,
    'antiRaggingDetails'
  );
  state.gapYearDetails = mergePage4(state.gapYearDetails, 'gapYearDetails');
  state.incomeAffidavitDetails = mergePage4(
    state.incomeAffidavitDetails,
    'incomeAffidavitDetails',
    'incomeDetails'
  );
  state.unemploymentDetails = mergePage4(
    state.unemploymentDetails,
    'unemploymentDetails'
  );
  state.firstChildDetails = mergePage4(
    state.firstChildDetails,
    'firstChildDetails'
  );
  state.singleGirlChildDetails = mergePage4(
    state.singleGirlChildDetails,
    'singleGirlChildDetails'
  );

  // Sync serialNumber / imeiNumber <-> serialOrImei1 / secondaryImei in Used Electronics
  const ue = state.usedElectronicsDetails;
  if (!ue.serialNumber && ue.serialOrImei1) ue.serialNumber = ue.serialOrImei1;
  if (!ue.serialOrImei1 && ue.serialNumber) ue.serialOrImei1 = ue.serialNumber;
  if (!ue.imeiNumber && ue.secondaryImei) ue.imeiNumber = ue.secondaryImei;
  if (!ue.serialOrImei1 && ue.imeiNumber) ue.serialOrImei1 = ue.imeiNumber;
  if (!ue.secondaryImei && ue.imeiNumber && ue.imeiNumber !== ue.serialOrImei1) {
    ue.secondaryImei = ue.imeiNumber;
  }
  if (!ue.modelNameAndVariant) {
    ue.gadgetCategory =
      ctx.getAny(['gadgetCategory'], ['Gadget Category', 'Item Category']) ||
      ue.gadgetCategory;
    ue.brandName =
      ctx.getAny(['brandName', 'gadgetBrand'], ['Brand Name']) || ue.brandName;
    ue.modelNameAndVariant =
      ctx.getAny(
        ['modelNameAndVariant', 'modelName', 'gadgetModel'],
        ['Model Name', 'Model Number', 'Device Model']
      ) || ue.modelNameAndVariant;
    const ser = ctx.getAny(
      ['serialOrImei1', 'serialOrImei', 'serialNumber'],
      ['Serial Number / IMEI', 'IMEI / Serial No.']
    );
    if (ser) {
      ue.serialOrImei1 = ser;
      if (!ue.serialNumber) ue.serialNumber = ser;
    }
    ue.totalSaleAmount =
      ctx.getAny(['totalSaleAmount', 'totalPrice', 'salePrice'], ['Total Price (₹)', 'Sale Price']) ||
      ue.totalSaleAmount;
    ue.handoverCity =
      ctx.getAny(['handoverCity'], ['Handover City / Location', 'Handover City', 'Place of Execution']) ||
      ue.handoverCity;
    ue.handoverDate =
      ctx.getAny(['handoverDate'], ['Handover & Agreement Date', 'Handover Date']) ||
      ue.handoverDate;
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
  if (!state.nameChangeDetails.verificationState && verState) {
    state.nameChangeDetails.verificationState = verState;
  }
  if (!state.nameChangeDetails.verificationCity && verCity) {
    state.nameChangeDetails.verificationCity = verCity;
  }
  if (!state.addressProofDetails.verificationState && verState) {
    state.addressProofDetails.verificationState = verState;
  }
  if (!state.addressProofDetails.verificationCity && verCity) {
    state.addressProofDetails.verificationCity = verCity;
  }
  if (!state.dobCorrectionDetails.verificationState && verState) {
    state.dobCorrectionDetails.verificationState = verState;
  }
  if (!state.dobCorrectionDetails.verificationCity && verCity) {
    state.dobCorrectionDetails.verificationCity = verCity;
  }
  if (!state.gapYearDetails.verificationState && verState) {
    state.gapYearDetails.verificationState = verState;
  }
  if (!state.gapYearDetails.verificationCity && verCity) {
    state.gapYearDetails.verificationCity = verCity;
  }
  if (!state.incomeAffidavitDetails.verificationState && verState) {
    state.incomeAffidavitDetails.verificationState = verState;
  }
  if (!state.incomeAffidavitDetails.verificationCity && verCity) {
    state.incomeAffidavitDetails.verificationCity = verCity;
  }

  state.witness1 = w1;
  state.witness2 = w2;
  state.deliveryPreference = deliveryPref;
  state.shippingRecipientName = shippingRecipientName;
  state.shippingAddress = shippingAddress;
  state.shippingPincode = shippingPincode;
  state.shippingPhone = shippingPhone;
  state.pricing = pricingSummary;
  state.additionalFields = [];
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
  if (isRecord(prevRaw.sensitiveData)) {
    nextRaw.sensitiveData = {
      ...prevRaw.sensitiveData,
      ...patch,
      ...(isRecord(prevRaw.sensitiveData.Blocks)
        ? { Blocks: updateBlocksObject(prevRaw.sensitiveData.Blocks) }
        : {}),
      ...(Array.isArray(prevRaw.sensitiveData.sections)
        ? { sections: updateSectionsArray(prevRaw.sensitiveData.sections) }
        : {}),
      ...(Array.isArray(prevRaw.sensitiveData.Sections)
        ? { Sections: updateSectionsArray(prevRaw.sensitiveData.Sections) }
        : {}),
    };
  }
  if (isRecord(prevRaw.sensitivePayload)) {
    nextRaw.sensitivePayload = {
      ...prevRaw.sensitivePayload,
      ...patch,
      ...(isRecord(prevRaw.sensitivePayload.Blocks)
        ? { Blocks: updateBlocksObject(prevRaw.sensitivePayload.Blocks) }
        : {}),
      ...(Array.isArray(prevRaw.sensitivePayload.sections)
        ? { sections: updateSectionsArray(prevRaw.sensitivePayload.sections) }
        : {}),
      ...(Array.isArray(prevRaw.sensitivePayload.Sections)
        ? { Sections: updateSectionsArray(prevRaw.sensitivePayload.Sections) }
        : {}),
    };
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
      [['Mobile Number (10 Digits)', 'Mobile Number', 'Mobile', 'Phone', 'Contact Number'], w1.mobile],
      [['Email Address', 'Email'], w1.email],
      [['PIN Code (6 Digits)', 'Pincode', 'PIN Code'], w1.pincode],
      [['State / Union Territory', 'State', 'Selected State / Union Territory'], chosenState],
      [['District / City', 'District', 'City / District'], w1.district],
      [['Selected Registration Service', 'Selected Document / Agreement', 'Selected Item', 'Service Title'], w1.selectedItem],
      [['Requirement Details', 'Additional Notes'], w1.relatedAnswer],
      ...(w1.relatedQuestion ? [[[`Related Question: ${w1.relatedQuestion}`], w1.relatedAnswer] as [string[], string]] : []),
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
      businessAddress:
        w1.businessAddress ||
        w1.taxAddress ||
        w1.otherFilingAddress ||
        prevReg?.businessAddress,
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
      documentChecklist:
        updatedChecklist.length > 0 ? updatedChecklist : prevReg?.documentChecklist || [],
      officerNotes:
        w1.generalDetails ||
        w1.whichFilingDetails ||
        w1.insuranceNotes ||
        prevReg?.officerNotes,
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
      category: w1.categoryTitle,
      categoryTitle: w1.categoryTitle,
      service: w1.selectedTitle,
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
      [['Selected Service'], w1.selectedTitle],
      [['Category'], w1.categoryTitle],
      [['Applicant Full Name', 'Full Name', 'Applicant Name', 'Name'], w1.name],
      [['10-Digit Mobile Number', 'Phone', 'Mobile Number', 'Contact Number'], w1.phone],
      [['Email Address', 'Email'], w1.email],
      [['10-Character PAN Number', 'PAN Number', 'Income Tax PAN'], w1.panNumber],
      [['15-Digit GSTIN', 'GSTIN'], w1.gstin],
      [['Filing Frequency'], w1.gstFrequency],
      [['Selected Return Quarter'], w1.selectedQuarter],
      [['Proposed Business / Firm / Brand Name', 'Business / Brand Name', 'Business Name', 'Trade Name'], w1.businessName],
      [['Business Activity / Scope'], w1.businessActivity],
      [['Registered / Operating Address', 'Residential / Communication Address', 'Business / Applicant Address', 'Business Address', 'Address', 'Tax Address'], w1.businessAddress || w1.taxAddress || w1.otherFilingAddress],
      [['Vehicle Registration Number', 'Vehicle Number'], w1.vehicleNumber],
      [['Chassis Number'], w1.chassisNumber],
      [['Engine Number'], w1.engineNumber],
      [['Is Current Policy Expired?'], w1.policyExpired],
      [['Preferred Policy Type'], w1.policyType],
      [['Additional Insurance Notes / Requirements'], w1.insuranceNotes],
      [['Which Filing / Compliance Needed'], w1.whichFilingDetails],
      [['Notice / Domain / Loan Details & Requirements'], w1.generalDetails],
      [['Assessment Year'], w1.assessmentYear],
      [['Primary Income Source'], w1.incomeSource],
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
    const paidByEffective =
      w1.stampCostBorneBy === 'Custom Split' && w1.customSplitText.trim()
        ? w1.customSplitText.trim()
        : w1.stampCostBorneBy;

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

    const nextLandlord = {
      ...(isRecord(prevRaw.landlord) ? prevRaw.landlord : {}),
      name: w1.landlordName,
      fatherName: w1.landlordFatherName,
      address: w1.landlordAddress,
      ownershipStatus: w1.ownershipStatus,
      corpSubType: w1.corpSubType,
      pan: w1.landlordPan,
      mobile: w1.landlordMobile,
      email: w1.landlordEmail,
      coOwners: w1.coOwners,
      corpCompanyName: w1.corpCompanyName,
      corpCin: w1.corpCin,
      corpGstin: w1.corpGstin,
      corpIncDate: w1.corpIncDate,
      corpDesignation: w1.corpDesignation,
      corpAuthDate: w1.corpAuthDate,
      entityAuthConfirmed: w1.landlordEntityAuthConfirmed,
      boardResolutionFile: w1.boardResolutionFile,
    };

    const nextPremises = {
      ...(isRecord(prevRaw.premises) ? prevRaw.premises : {}),
      address: w1.premisesAddress,
      wardNumber: w1.wardNumber,
      propertyTaxAssessmentNo: w1.propertyTaxAssessmentNo,
      boundaries: {
        eastBound: formatSingleBoundary(w1.buildingBoundaries.east),
        westBound: formatSingleBoundary(w1.buildingBoundaries.west),
        northBound: formatSingleBoundary(w1.buildingBoundaries.north),
        southBound: formatSingleBoundary(w1.buildingBoundaries.south),
        structured: w1.buildingBoundaries,
      },
      ownershipDocType: w1.ownershipDocType,
      utilityDocFile: w1.utilityDocFile,
      docOwnerNameString: w1.docOwnerNameString,
    };

    const nextTrade = {
      ...(isRecord(prevRaw.trade) ? prevRaw.trade : {}),
      proposedTradeName: w1.proposedTradeName,
      legalBusinessName: w1.legalBusinessName,
      constitutionOfBusiness: w1.constitutionOfBusiness,
      granteePan: w1.granteePan,
      granteeCin: w1.granteeCin,
      granteeGstin: w1.granteeGstin,
      granteeIncDate: w1.granteeIncDate,
      granteeEmail: w1.granteeEmail,
      granteeDesignation: w1.granteeDesignation,
      granteeAuthDate: w1.granteeAuthDate,
      applicantName: w1.applicantName,
      address: w1.granteeAddress,
      entityAuthConfirmed: w1.granteeEntityAuthConfirmed,
      signingAuthorityFile: w1.signingAuthorityFile,
    };

    const nextClauses = {
      ...(isRecord(prevRaw.clauses) ? prevRaw.clauses : {}),
      clauseRule9Physical: w1.clauseRule9Physical,
      clauseRule18Banner: w1.clauseRule18Banner,
      clauseSec35Books: w1.clauseSec35Books,
      clauseTaxIndemnity: w1.clauseTaxIndemnity,
      clauseSubmeterConsent: w1.clauseSubmeterConsent,
      agreementValidityDetails: w1.agreementValidity,
      signatoryAuthorized: w1.signatoryAuthorized,
      customGstClauses: w1.customGstClauses,
    };

    const nextDelivery = {
      deliveryPreference: w1.deliveryPreference,
      shippingAddress: w1.shippingAddress,
      pincode: w1.shippingPincode,
      shippingPhone: w1.shippingPhone,
    };

    const patch = {
      ...w1,
      docTitle: w1.docTitle,
      documentTitle: w1.docTitle,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyAmount: activeStamp,
      stampDutyPaidBy: paidByEffective,
      paidBy: paidByEffective,
      landlord: nextLandlord,
      premises: nextPremises,
      trade: nextTrade,
      clauses: nextClauses,
      delivery: nextDelivery,
      party1: updatedLegalData.party1,
      party2: updatedLegalData.party2,
      propertyDetails: updatedLegalData.propertyDetails,
      ...extraFieldsMap,
    };

    const labelUpdates = buildLabelUpdates([
      [['Document Title', 'Form Name'], w1.docTitle],
      [['Selected State / Union Territory', 'State', 'Execution State'], w1.selectedState],
      [['Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
      [['Stamp Duty Cost Paid By', 'Stamp Duty Paid By', 'Stamp Cost Borne By'], paidByEffective],
      [['First Party Landlord Full Legal Name', 'Landlord Full Legal Name', 'Landlord Name', 'First Party Full Legal Name', 'Owner Name'], w1.landlordName],
      [["First Party Father's / Husband's Name", 'Landlord Father / Husband Name', 'Landlord Father Name'], w1.landlordFatherName],
      [['First Party Landlord PAN Card', 'Landlord PAN', 'First Party PAN'], w1.landlordPan],
      [['First Party Mobile Number', 'Landlord Mobile', 'Landlord Phone', 'First Party Mobile'], w1.landlordMobile],
      [['First Party Email Address', 'Landlord Email', 'First Party Email'], w1.landlordEmail],
      [['First Party Permanent Residential Address', 'Landlord Permanent Address', 'Landlord Address', 'First Party Address'], w1.landlordAddress],
      [['Second Party Proposed Trade Name', 'Proposed Trade Name'], w1.proposedTradeName],
      [['Second Party Legal Business Name', 'Legal Business Name'], w1.legalBusinessName],
      [['Grantee PAN', 'Second Party PAN'], w1.granteePan],
      [['Second Party Official Email Address', 'Grantee Email', 'Second Party Email'], w1.granteeEmail],
      [['Grantee Address', 'Second Party Address'], w1.granteeAddress],
      [['Premises Usage Classification', 'Premises Type', 'Property Type'], w1.premisesType],
      [['Principal Place of Business Address', 'Premises Address', 'Property Address', 'Complete Premises Address'], w1.premisesAddress],
    ]);

    return {
      ...baseOrder,
      formName: w1.docTitle || baseOrder.formName,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: paidByEffective,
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
    const paidByEffective =
      w1.stampCostBorneBy === 'Other / Mutually Decided' && w1.customSplitText.trim()
        ? w1.customSplitText.trim()
        : w1.stampCostBorneBy;
    const witnesses = toLegalWitnesses(w1.witness1, w1.witness2);

    const isCorpLandlord =
      w1.landlordOwnershipType !== 'Sole Individual' &&
      w1.landlordOwnershipType !== 'Joint Owners';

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

    const nextLandlord = {
      ...(isRecord(prevRaw.landlord) ? prevRaw.landlord : {}),
      entityType: w1.landlordOwnershipType,
      name: isCorpLandlord ? w1.landlordCompanyName || w1.landlordName : w1.landlordName,
      fatherName: w1.landlordFatherName,
      dobOrAge: w1.landlordDobOrAge,
      address: w1.landlordAddress,
      pan: w1.landlordPan,
      mobile: w1.landlordMobile,
      email: w1.landlordEmail,
      clearTitleDeclared: w1.clearTitleDeclared,
      entityAuthConfirmed: w1.landlordEntityAuthConfirmed,
      coOwners: w1.coOwners,
      ...(isCorpLandlord
        ? {
            corporate: {
              corpCin: w1.landlordRegNo,
              corpGstin: w1.landlordGstin,
              corpIncDate: w1.landlordIncDate,
              corpRegAddress: w1.landlordAddress,
              corpRepName: w1.landlordName,
              corpRepDesignation: w1.landlordDesignation,
              corpResolutionDate: w1.landlordAuthDate,
            },
          }
        : {}),
    };

    const nextGrantee = {
      ...(isRecord(prevRaw.grantee) ? prevRaw.grantee : {}),
      businessName: w1.proposedBusinessName,
      legalName: w1.granteeLegalName,
      constitutionType: w1.businessConstitution,
      pan: w1.granteePan,
      gstin: w1.granteeGstin,
      incorporationDate: w1.granteeIncDate,
      authDate: w1.granteeAuthDate,
      email: w1.granteeEmail,
      address: w1.granteeAddress,
      cin: w1.granteeCin,
      natureOfOperations:
        w1.natureOfOperations === 'Custom / Other Business Activity'
          ? w1.customNatureOfOperations
          : w1.natureOfOperations,
      authorizedPerson: w1.granteeSignatoryName,
      fatherName: w1.granteeSignatoryFatherName,
      designation: w1.granteeDesignation,
      entityAuthConfirmed: w1.granteeEntityAuthConfirmed,
      authorizationDocFile: w1.authorizationDocFile,
    };

    const nextProperty = {
      ...(isRecord(prevRaw.property) ? prevRaw.property : {}),
      address: w1.premisesAddress,
      classification: w1.propertyClassification,
      wardNumber: w1.wardNumber,
      propertyTaxAssessmentNo: w1.propertyTaxAssessmentNo,
      superBuiltupArea: w1.superBuiltupArea,
      carpetArea: w1.carpetArea,
      boundaries: {
        eastBound: formatSingleBoundary(w1.buildingBoundaries.east),
        westBound: formatSingleBoundary(w1.buildingBoundaries.west),
        northBound: formatSingleBoundary(w1.buildingBoundaries.north),
        southBound: formatSingleBoundary(w1.buildingBoundaries.south),
        structured: w1.buildingBoundaries,
      },
    };

    const nextClauses = {
      ...(isRecord(prevRaw.clauses) ? prevRaw.clauses : {}),
      clauseMultiAgency: w1.clauseMultiAgency,
      clausePhysicalVerification: w1.clausePhysicalVerification,
      clauseSignboard: w1.clauseSignboard,
      clauseBooks: w1.clauseBooks,
      clauseStructural: w1.clauseStructural,
      clauseFssai: w1.clauseFssai,
      clauseFireSafety: w1.clauseFireSafety,
      clauseHealthTrade: w1.clauseHealthTrade,
      meterLoadConsent: w1.meterLoadConsent,
      nocDuration: w1.nocDuration === 'Custom' ? w1.customNocDuration : w1.nocDuration,
      sublettingPermission: w1.sublettingPermission,
      propertyTaxEscalation: w1.propertyTaxEscalation,
      landlordIndemnityAccepted: w1.landlordIndemnityAccepted,
      signatoryAuthorized: w1.signatoryAuthorized,
      customClauses: w1.customNocClauses,
    };

    const purposesMap: Record<string, boolean> = {
      gst_reg: w1.purposes.includes('gst_reg'),
      biz_license: w1.purposes.includes('biz_license'),
      subletting: w1.purposes.includes('subletting'),
      bank_account: w1.purposes.includes('bank_account'),
      statutory_reg: w1.purposes.includes('statutory_reg'),
    };

    const patch = {
      ...w1,
      purposes: purposesMap,
      docTitle: w1.docTitle,
      documentTitle: w1.docTitle,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyAmount: activeStamp,
      stampDutyPaidBy: paidByEffective,
      paidBy: paidByEffective,
      landlord: nextLandlord,
      grantee: nextGrantee,
      property: nextProperty,
      clauses: nextClauses,
      delivery: {
        deliveryPreference: w1.deliveryPreference,
        shippingAddress: w1.shippingAddress,
        pincode: w1.shippingPincode,
        shippingPhone: w1.shippingPhone,
      },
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
      [['Final Stamp Paper Value (INR)', 'Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
      [['Stamp Duty Cost Paid By', 'Stamp Duty Paid By', 'Stamp Cost Borne By'], paidByEffective],
      [['First Party Landlord Full Legal Name', 'Landlord Full Legal Name', 'Landlord Name', 'First Party Full Legal Name'], w1.landlordName],
      [["First Party Father's / Husband's Name", 'Landlord Father / Husband Name', 'Landlord Father Name'], w1.landlordFatherName],
      [['Landlord Age / DOB', 'Landlord DOB / Age'], w1.landlordDobOrAge],
      [['First Party Landlord PAN Card', 'Landlord PAN', 'First Party PAN'], w1.landlordPan],
      [['First Party Official Contact Mobile Number', 'Landlord Mobile', 'First Party Mobile'], w1.landlordMobile],
      [['First Party Contact Email ID', 'Landlord Email', 'First Party Email'], w1.landlordEmail],
      [['First Party Permanent Residential Address', 'Landlord Address', 'First Party Address'], w1.landlordAddress],
      [['Proposed Business Name', 'Second Party Full Legal Name', 'Grantee Legal Name'], w1.proposedBusinessName || w1.granteeLegalName || w1.granteeSignatoryName],
      [['Grantee PAN', 'Second Party PAN'], w1.granteePan],
      [['Second Party Official Email Address', 'Grantee Email', 'Second Party Email'], w1.granteeEmail],
      [['Grantee Address', 'Second Party Address'], w1.granteeAddress],
      [['Property Classification', 'Premises Type'], w1.propertyClassification],
      [['Premises Complete Address', 'Premises Address', 'Property Address'], w1.premisesAddress],
      [['Witness 1 Full Legal Name', 'Witness 1 Name'], w1.witness1.name],
      [['Witness 1 Residential Address', 'Witness 1 Address'], w1.witness1.address],
      [['Witness 1 Mobile Number', 'Witness 1 Mobile'], w1.witness1.mobile],
      [['Witness 2 Full Legal Name', 'Witness 2 Name'], w1.witness2.name],
      [['Witness 2 Residential Address', 'Witness 2 Address'], w1.witness2.address],
      [['Witness 2 Mobile Number', 'Witness 2 Mobile'], w1.witness2.mobile],
    ]);

    return {
      ...baseOrder,
      formName: w1.docTitle || baseOrder.formName,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: paidByEffective,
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
    const paidByEffective =
      w1.stampCostBorneBy === 'Other / Mutually Decided' && w1.customSplitText.trim()
        ? w1.customSplitText.trim()
        : w1.stampCostBorneBy;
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

    const nextLandlord = {
      ...(isRecord(prevRaw.landlord) ? prevRaw.landlord : {}),
      entityType: w1.landlordEntityType,
      name: w1.landlordName,
      fatherName: w1.landlordFatherName,
      dobOrAge: w1.landlordDob,
      address: w1.landlordAddress,
      pan: w1.landlordPan,
      mobile: w1.landlordMobile,
      email: w1.landlordEmail,
      coOwners: w1.coOwners,
      corporateRegNumber: w1.landlordCompanyDetails.regNumber,
      corporateGstin: w1.landlordCompanyDetails.gstin,
      landlordIncorporationDate: w1.landlordIncorporationDate,
      corporateAuthDate: w1.landlordCompanyDetails.authLetterDate,
      corporateAddress: w1.landlordAddress,
      authSignatoryName: w1.landlordSignatoryName,
      authSignatoryDesignation:
        w1.landlordDesignation === 'Other'
          ? w1.landlordCustomDesignation
          : w1.landlordDesignation,
      landlordEntityAuthConfirmed: w1.landlordEntityAuthConfirmed,
      hasPoa: w1.isSignedThroughPOA,
      poaDetails: w1.isSignedThroughPOA
        ? {
            poaName: w1.poaHolderName,
            poaHolderFatherName: w1.poaHolderFatherName,
            poaDate: w1.poaDate,
            poaAddress: w1.poaRegistrationDetails,
            poaFile: w1.poaFile,
          }
        : undefined,
      ownershipProofType: w1.ownershipProofType,
      propertyDocFile: w1.propertyDocFile,
    };

    const nextTenant = {
      ...(isRecord(prevRaw.tenant) ? prevRaw.tenant : {}),
      name: w1.tenantName,
      fatherName: w1.tenantFatherName,
      age: w1.tenantDob,
      address: w1.tenantAddress,
      pan: w1.tenantPan,
      mobile: w1.tenantMobile,
      email: w1.tenantEmail,
      coOccupants: w1.coOccupants,
    };

    const nextCommTenant = isComm
      ? {
          ...(isRecord(prevRaw.commercialTenant) ? prevRaw.commercialTenant : {}),
          entityType: w1.commSubType,
          companyName: w1.commCompanyName,
          officeAddress: w1.commRegisteredAddress,
          cin: w1.commCin,
          companyPan: w1.commPan,
          incorporationDate: w1.commIncDate,
          email: w1.commEmail,
          mobile: w1.commMobile,
          repName: w1.commSignatoryName,
          repFatherName: w1.commSignatoryFatherName,
          repDesignation:
            w1.commDesignation === 'Other'
              ? w1.commCustomDesignation
              : w1.commDesignation,
          authLetterDate: w1.commAuthDate,
          authDocFile: w1.authDocFile,
          gstin: w1.commGstin,
          entityAuthConfirmed: w1.commEntityAuthConfirmed,
        }
      : undefined;

    const nextLeaseTerms = {
      ...(isRecord(prevRaw.leaseTerms) ? prevRaw.leaseTerms : {}),
      monthlyRent: w1.monthlyRent,
      securityDeposit: w1.securityDeposit,
      hasLockInPeriod: w1.lockInPeriod === 'Yes',
      lockInPeriod: w1.lockInPeriod === 'Yes' ? w1.lockInDuration : 'None',
      lockInFineAmount: w1.lockInFine,
      hasLatePaymentPenalty: w1.latePaymentFees.hasLateFee === 'Yes',
      latePayment: w1.latePaymentFees,
      leaseTenure: w1.leaseTenure === 'Custom' ? w1.customTenure : w1.leaseTenure,
      leaseStartDate: w1.leaseStartDate,
      rentDueDate: w1.rentDueDate,
      noticePeriod: w1.noticePeriod,
      paymentChannel: w1.paymentMode,
      utilityBills: w1.utilityBillsPaidByTenant.map((b) => `Tenant pays ${b}`),
      societyMaintenanceBy: w1.societyMaintenanceBy,
      maintenanceAmount: w1.maintenanceAmount,
      smallMaintenanceBy: w1.smallRepairCostBy,
      bigMaintenanceBy: w1.bigRepairCostBy,
      rentEscalation: w1.rentEscalation,
      delayedRentInterest: w1.delayedRentInterest,
      clauses: {
        clauseStructural: w1.clauseStructural,
        clauseSubletting: w1.clauseSubletting,
        clausePetsAllowed: w1.clausePetsAllowed,
        clauseInspection: w1.clauseInspection,
        clauseForceMajeure: w1.clauseForceMajeure,
      },
      signatoryAuthorized: w1.signatoryAuthorized,
      customClauses: w1.customClauses,
    };

    const patch = {
      ...w1,
      docTitle: w1.docTitle,
      documentTitle: w1.docTitle,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyAmount: activeStamp,
      stampDutyPaidBy: paidByEffective,
      paidBy: paidByEffective,
      landlord: nextLandlord,
      tenant: nextTenant,
      ...(nextCommTenant ? { commercialTenant: nextCommTenant } : {}),
      leaseTerms: nextLeaseTerms,
      delivery: {
        executionMode: w1.deliveryPreference,
        shippingAddress: w1.shippingAddress,
        pincode: w1.shippingPincode,
        shippingPhone: w1.shippingPhone,
      },
      party1: updatedLegalData.party1,
      party2: updatedLegalData.party2,
      propertyDetails: {
        ...updatedLegalData.propertyDetails,
        propertyAddress: w1.propertyAddress,
        propertyType: w1.propertyType,
        boundaries: w1.buildingBoundaries,
        furnishingStatus: w1.furnishingStatus,
        furnishedItems: w1.furnishedItems,
      },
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
      [['Selected Stamp Paper Value (INR)', 'Stamp Paper Value (INR)', 'Stamp Duty Value', 'Stamp Value'], activeStamp],
      [['Stamp Duty Cost Paid By', 'Stamp Duty Paid By', 'Stamp Cost Borne By'], paidByEffective],
      [['First Party Full Legal Name', 'Landlord Full Legal Name', 'Landlord Name'], w1.landlordName],
      [["First Party Father's / Husband's Name", 'Landlord Father / Husband Name', 'Landlord Father Name'], w1.landlordFatherName],
      [['First Party Age / Date of Birth', 'Landlord DOB / Age', 'Landlord Age / DOB'], w1.landlordDob],
      [['First Party PAN Card Number', 'Landlord PAN', 'First Party PAN'], w1.landlordPan],
      [['First Party Current Mobile Number', 'Landlord Mobile', 'First Party Mobile'], w1.landlordMobile],
      [['First Party Email Address', 'Landlord Email', 'First Party Email'], w1.landlordEmail],
      [['First Party Permanent Residential Address', 'Landlord Address', 'First Party Address'], w1.landlordAddress],
      [['Second Party Tenant Full Legal Name', 'Tenant Full Legal Name', 'Tenant Name', 'Second Party Full Legal Name'], p2Name],
      [["Second Party Tenant Father's / Husband's Name", 'Tenant Father / Husband Name', 'Tenant Father Name'], isComm ? w1.commSignatoryFatherName : w1.tenantFatherName],
      [['Second Party Tenant Age / Date of Birth', 'Tenant DOB / Age', 'Tenant Age / DOB'], w1.tenantDob],
      [['Second Party Tenant PAN Card Number', 'Tenant PAN', 'Second Party PAN'], p2Pan],
      [['Second Party Tenant Mobile Number', 'Tenant Mobile', 'Second Party Mobile'], p2Phone],
      [['Second Party Tenant Email Address', 'Tenant Email', 'Second Party Email'], p2Email],
      [['Second Party Tenant Permanent Native Address', 'Tenant Permanent Address', 'Tenant Address', 'Second Party Address'], p2Addr],
      [['Property Type', 'Premises Type'], w1.propertyType],
      [['Property Address', 'Rented Premises Address'], w1.propertyAddress],
      [['Monthly Rent Amount (INR)', 'Monthly Rent', 'Monthly Rent (INR)'], w1.monthlyRent],
      [['Security Deposit Amount (INR)', 'Security Deposit', 'Security Deposit (INR)'], w1.securityDeposit],
      [['Lease Start Date', 'Start Date'], w1.leaseStartDate],
      [['Lease Tenure (Duration)', 'Lease Tenure', 'Agreement Duration'], w1.leaseTenure === 'Custom' ? w1.customTenure : w1.leaseTenure],
      [['Notice Period Duration', 'Notice Period', 'Notice Period (Days)'], w1.noticePeriod],
      [['Witness 1 Full Legal Name', 'Witness 1 Name'], w1.witness1.name],
      [['Witness 1 Residential Address', 'Witness 1 Address'], w1.witness1.address],
      [['Witness 1 Mobile Number', 'Witness 1 Mobile'], w1.witness1.mobile],
      [['Witness 2 Full Legal Name', 'Witness 2 Name'], w1.witness2.name],
      [['Witness 2 Residential Address', 'Witness 2 Address'], w1.witness2.address],
      [['Witness 2 Mobile Number', 'Witness 2 Mobile'], w1.witness2.mobile],
    ]);

    return {
      ...baseOrder,
      formName: w1.docTitle || baseOrder.formName,
      state: w1.selectedState,
      stampDutyValue: activeStamp,
      stampDutyPaidBy: paidByEffective,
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
    documentType:
      baseOrder.legalData?.documentType || baseOrder.formType || 'custom_document',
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
      pincode:
        w1.firstPartyAddressDetails?.pincode ||
        baseOrder.legalData?.party1?.pincode ||
        '',
    },
    ...(p2DisplayName ||
    w1.secondPartyMobile ||
    w1.secondPartyEmail ||
    w1.secondPartyAddress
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
            pincode:
              w1.secondPartyAddressDetails?.pincode ||
              baseOrder.legalData?.party2?.pincode ||
              '',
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

  const nextFirstParty = {
    ...(isRecord(prevRaw.firstParty) ? prevRaw.firstParty : {}),
    entityType: w1.firstPartyType === 'Company / Firm' ? 'Company' : 'Individual',
    companyDetails:
      w1.firstPartyType === 'Company / Firm' ? w1.firstPartyCompanyDetails : null,
    name: p1DisplayName,
    signatory: w1.firstPartySignatoryName,
    designation:
      w1.firstPartyDesignation === 'Other'
        ? w1.firstPartyCustomDesignation
        : w1.firstPartyDesignation,
    fatherName: w1.firstPartyFatherName,
    ageOrIncDate:
      w1.firstPartyType === 'Company / Firm'
        ? w1.firstPartyIncorporationDate
        : w1.firstPartyDobOrAge,
    address: w1.firstPartyAddress,
    addressDetails: w1.firstPartyAddressDetails,
    email: w1.firstPartyEmail,
    mobile: w1.firstPartyMobile,
    pan: w1.firstPartyPan,
    entityAuthConfirmed:
      w1.firstPartyType === 'Company / Firm'
        ? w1.firstPartyEntityAuthConfirmed
        : undefined,
  };

  const nextSecondParty =
    p2DisplayName || w1.secondPartyMobile || w1.secondPartyEmail || w1.secondPartyAddress
      ? {
          ...(isRecord(prevRaw.secondParty) ? prevRaw.secondParty : {}),
          entityType:
            w1.secondPartyType === 'Company / Firm' ? 'Company' : 'Individual',
          companyDetails:
            w1.secondPartyType === 'Company / Firm'
              ? w1.secondPartyCompanyDetails
              : null,
          name: p2DisplayName,
          signatory: w1.secondPartySignatoryName,
          designation:
            w1.secondPartyDesignation === 'Other'
              ? w1.secondPartyCustomDesignation
              : w1.secondPartyDesignation,
          fatherName: w1.secondPartyFatherName,
          ageOrIncDate:
            w1.secondPartyType === 'Company / Firm'
              ? w1.secondPartyIncorporationDate
              : w1.secondPartyDobOrAge,
          address: w1.secondPartyAddress,
          addressDetails: w1.secondPartyAddressDetails,
          email: w1.secondPartyEmail,
          mobile: w1.secondPartyMobile,
          pan: w1.secondPartyPan,
          entityAuthConfirmed:
            w1.secondPartyType === 'Company / Firm'
              ? w1.secondPartyEntityAuthConfirmed
              : undefined,
        }
      : prevRaw.secondParty;

  const nextDocumentDetails = {
    ...(isRecord(prevRaw.documentDetails) ? prevRaw.documentDetails : {}),
    scopeOfWork: w1.purposeSummary,
    considerationAmount: w1.considerationAmount,
    durationMonths: w1.effectiveDate,
    exclusivityTerritory: w1.jurisdictionCity,
    noticePeriod: w1.terminationNoticeDays,
    agreementValidity: w1.agreementValidity,
    signatoryAuthorized: w1.signatoryAuthorized,
    contentRightsDetails: w1.contentRightsDetails,
    copyrightTransferDetails: w1.copyrightTransferDetails,
    creatorSponsorshipDetails: w1.creatorSponsorshipDetails,
    creatorDetails: w1.creatorSponsorshipDetails,
    freelancerDetails: w1.freelancerDetails,
    ndaDetails: w1.ndaDetails,
    videoAudioDetails: w1.videoAudioDetails,
    proprietorshipDetails: w1.proprietorshipDetails,
    founderDetails: w1.founderDetails,
    equipmentLeaseDetails: w1.equipmentLeaseDetails,
    generalConsentDetails: w1.generalConsentDetails,
    declarationLetterDetails: w1.declarationLetterDetails,
    oldVehicleDetails: w1.oldVehicleDetails,
    oldVehicleDeclarationDetails: w1.oldVehicleDetails,
    usedElectronicsDetails: w1.usedElectronicsDetails,
    nameChangeDetails: w1.nameChangeDetails,
    minorGuardianDetails: w1.minorGuardianDetails,
    addressProofDetails: w1.addressProofDetails,
    dobCorrectionDetails: w1.dobCorrectionDetails,
    lossOfDocumentDetails: w1.lossOfDocumentDetails,
    antiRaggingDetails: w1.antiRaggingDetails,
    antiRaggingRoleDetails: w1.antiRaggingRoleDetails,
    gapYearDetails: w1.gapYearDetails,
    incomeAffidavitDetails: w1.incomeAffidavitDetails,
    incomeDetails: w1.incomeAffidavitDetails,
    unemploymentDetails: w1.unemploymentDetails,
    firstChildDetails: w1.firstChildDetails,
    singleGirlChildDetails: w1.singleGirlChildDetails,
  };

  const patch = {
    ...w1,
    selectedDocTitle: w1.selectedDocTitle,
    docTitle: w1.selectedDocTitle,
    documentTitle: w1.selectedDocTitle,
    selectedState: w1.selectedState,
    state: w1.selectedState,
    stampValue: activeStamp,
    stampDutyValue: activeStamp,
    stampDutyAmount: activeStamp,
    stampDutyPaidBy: w1.stampCostBorneBy,
    paidBy: w1.stampCostBorneBy,
    firstPartyEntityType:
      w1.firstPartyType === 'Company / Firm' ? 'Company' : 'Individual',
    secondPartyEntityType:
      w1.secondPartyType === 'Company / Firm' ? 'Company' : 'Individual',
    firstParty: nextFirstParty,
    secondParty: nextSecondParty,
    minorGuardian: w1.minorGuardianDetails,
    antiRaggingRole: w1.antiRaggingRoleDetails,
    documentDetails: nextDocumentDetails,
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
    delivery: {
      type: w1.deliveryPreference,
      recipientName: w1.shippingRecipientName,
      shippingAddress: w1.shippingAddress,
      pincode: w1.shippingPincode,
      shippingPhone: w1.shippingPhone,
    },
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
    [["First Party Father's / Husband's Name", 'First Party Father / Husband Name', 'Father / Husband Name'], w1.firstPartyFatherName],
    [['First Party Age / Date of Birth', 'First Party Age / DOB', 'Age / DOB', 'Date of Birth / Age'], w1.firstPartyDobOrAge],
    [['First Party PAN Card Number', 'First Party PAN', 'Income Tax PAN', 'PAN Number'], w1.firstPartyPan],
    [['First Party Mobile Number', 'First Party Mobile', 'Registered Phone', 'Phone', 'Mobile Number'], w1.firstPartyMobile],
    [['First Party Email Address', 'First Party Email', 'Email Address', 'Email'], w1.firstPartyEmail],
    [['First Party Complete Permanent Address', 'First Party Full Address', 'Full Address', 'Residential Address'], w1.firstPartyAddress],
    [['Second Party Full Legal Name', 'Second Party Name'], p2DisplayName],
    [['Second Party Entity Type'], w1.secondPartyType === 'Company / Firm' ? 'Company' : 'Individual'],
    [["Second Party Father's / Husband's Name", 'Second Party Father / Husband Name'], w1.secondPartyFatherName],
    [['Second Party Age / Date of Birth', 'Second Party Age / DOB'], w1.secondPartyDobOrAge],
    [['Second Party PAN Card Number', 'Second Party PAN'], w1.secondPartyPan],
    [['Second Party Mobile Number', 'Second Party Mobile'], w1.secondPartyMobile],
    [['Second Party Email Address', 'Second Party Email'], w1.secondPartyEmail],
    [['Second Party Complete Permanent Address', 'Second Party Full Address', 'Second Party Address'], w1.secondPartyAddress],
    [['Witness 1 Full Legal Name', 'Witness 1 Name'], w1.witness1.name],
    [['Witness 1 Residential Address', 'Witness 1 Address'], w1.witness1.address],
    [['Witness 1 Mobile Number', 'Witness 1 Mobile'], w1.witness1.mobile],
    [['Witness 2 Full Legal Name', 'Witness 2 Name'], w1.witness2.name],
    [['Witness 2 Residential Address', 'Witness 2 Address'], w1.witness2.address],
    [['Witness 2 Mobile Number', 'Witness 2 Mobile'], w1.witness2.mobile],
    [['Shipping Recipient Name'], w1.shippingRecipientName],
    [['Shipping Street Address'], w1.shippingAddress],
    [['Shipping Pincode'], w1.shippingPincode],
    [['Shipping Delivery Phone'], w1.shippingPhone],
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
