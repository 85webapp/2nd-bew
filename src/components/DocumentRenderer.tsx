/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Production Multi-Page A4 Legal Document Rendering & 4-Sided e-Stamp Overlay Engine
 * - Strict 4-category routing: 'agreement' | 'affidavit' | 'noc' | 'declaration'
 * - Single source of truth for Party 1, Party 2, Witnesses & Stamp Summary (zero duplicate rows/clauses)
 * - Strips all UI/form metadata ((Mandatory), Ticked/Unchecked, Terms Responses, Covenant 37,
 *   Page Number, cot_har_*, and platform indemnity disclaimers)
 * - Supports 4-sided e-Stamp Overlay Box (Top, Bottom, Left, Right padding) with dual-width
 *   off-screen measurement so Page 1 breaks accurately inside the custom stamp print box.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Order } from '../types';
import { LEGAL_TEMPLATES, STATUTORY_FORMAT_TEMPLATES } from '../utils/templates';
import { extractCompleteOrderInspection, extractNestedOrderContext, isValueEmpty } from '../utils/formFieldExtractor';
import { extractOrderQaDocument } from '../utils/qaPayloadUtils';
import {
  assembleSplitAddresses,
  buildRichCategoryFallbackClauses,
  classifyLegalDocumentCategory,
  cleanLegalProseText,
  collapseDuplicateParens,
  collectCompleteViewQaEntries,
  deduplicateAndCleanClauses,
  entrySignature,
  extractCityFromAddress,
  extractCleanParticularsRows,
  findAuthoritativeViewField,
  formatAgeOrDobSegment,
  formatDateDDMMYYYY,
  formatPersonProperName,
  formatPlaceAndState,
  getPartyRoleLabels,
  getTodayDDMMYYYY,
  isBannedNoiseKey,
  isBannedNoiseText,
  isGenericBoilerplateClauses,
  isGenericRolePlaceholderName,
  isMissingPlaceholderValue,
  isPlatformIndemnityText,
  isViewEntryCoveredInText,
  LegalDocumentCategory,
  mergeAddressSegments,
  normalizeDatesInProse,
  ParticularsRow,
  polishAddressLine,
  polishParticularValue,
  polishUserSubmittedProse,
  refineClausesWithDocumentSpecifics,
  resolveWitnessSelection,
  shouldDiscardPrebuiltPreamble,
  stripOuterParens,
  syncVerificationClauseCount,
  synthesizeNaturalClauseFromEntry,
  VIEW_CORE_PERSON_PROP_NORMS
} from '../utils/legalDocumentHelpers';
import { Printer, Download, CheckCircle, Shield, Stamp, FileText, Layers, ArrowLeft, AlertTriangle, Sparkles } from 'lucide-react';
import { IndianNonJudicialStampBackdrop } from './IndianNonJudicialStampBackdrop';
import { isIndividualEntityType } from '../utils/documentQualityGuard';
import type { FormattedLegalA4Document } from '../utils/formatDocumentTypes';

interface DocumentRendererProps {
  order: Order;
  onEditRequest?: () => void;
  onUploadStampRequest?: () => void;
  hideRibbon?: boolean;
  showEStampOverlay?: boolean;
  useSampleEStamp?: boolean;
  formattedDoc?: FormattedLegalA4Document | null;
}

const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;
const A4_SIDE_PADDING_PX = 52;
const A4_CONTENT_WIDTH_PX = A4_WIDTH_PX - A4_SIDE_PADDING_PX * 2; // 690px
const STANDARD_USABLE_HEIGHT_PX = 990; // 1123 - top (50) - bottom footer (44) - safety buffer (39)

export class DocumentErrorBoundary extends React.Component<
  { children: React.ReactNode; onBack?: () => void; backLabel?: string },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode; onBack?: () => void; backLabel?: string }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, errorMsg: error?.message || 'Unexpected document rendering error' };
  }
  componentDidCatch(error: any) {
    console.error('DocumentErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-red-200 p-8 text-center max-w-2xl mx-auto my-6 space-y-3 shadow-xs">
          <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
          <h3 className="text-base font-bold text-red-700">Unable to Render Document Preview</h3>
          <p className="text-xs text-slate-600 break-words">{this.state.errorMsg}</p>
          <div className="flex items-center justify-center gap-2 pt-2">
            {this.props.onBack && (
              <button
                type="button"
                onClick={this.props.onBack}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{this.props.backLabel || 'Go Back'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMsg: '' })}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              Retry Render
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function safeObj(val: any): Record<string, any> {
  if (!val) return {};
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return {};
  }
  if (typeof val === 'object' && !Array.isArray(val)) return val;
  return {};
}

function safeStr(val: any, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val.map((v) => safeStr(v)).filter(Boolean).join(', ') || fallback;
  }
  if (typeof val === 'object') {
    if ('value' in val && val.value !== undefined) return safeStr(val.value, fallback);
    if ('label' in val && val.label !== undefined) return safeStr(val.label, fallback);
    if ('fullAddress' in val && val.fullAddress !== undefined) return safeStr(val.fullAddress, fallback);
    if ('name' in val && val.name !== undefined) return safeStr(val.name, fallback);
    if ('text' in val && val.text !== undefined) return safeStr(val.text, fallback);
    const parts = Object.entries(val)
      .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      .map(([k, v]) => `${k}: ${safeStr(v)}`);
    return parts.length > 0 ? parts.join(', ') : fallback;
  }
  return fallback;
}

function safeArr<T = any>(val: any): T[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
  }
  return [];
}

function normalizeDedupKey(str: string): string {
  return String(str || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function deriveTopicTitleFromText(text: string, category: LegalDocumentCategory): string {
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

function splitLongClauseText(body: string, maxLen = 620): string[] {
  const clean = body.trim();
  if (clean.length <= maxLen) return [clean];

  const segments: string[] = [];
  const rawParagraphs = clean.split(/\n+/).map((s) => s.trim()).filter(Boolean);

  for (const para of rawParagraphs) {
    if (para.length <= maxLen) {
      segments.push(para);
      continue;
    }
    const sentences = para.split(/(?<=[.?!;।])\s+/);
    let current = '';
    for (const sent of sentences) {
      if (current && current.length + sent.length + 1 > maxLen) {
        segments.push(current.trim());
        current = sent;
      } else {
        current = current ? `${current} ${sent}` : sent;
      }
    }
    if (current.trim()) segments.push(current.trim());
  }

  return segments.length > 0 ? segments : [clean];
}

const DocumentRendererInner: React.FC<DocumentRendererProps> = ({
  order,
  onEditRequest,
  onUploadStampRequest,
  hideRibbon = false,
  showEStampOverlay = false,
  useSampleEStamp = false,
  formattedDoc = null
}) => {
  const isGeminiFormatted = Boolean(formattedDoc && (formattedDoc.source === 'gemini' || formattedDoc.source === 'groq'));
  const stampData = useMemo(() => {
    const sd = safeObj(order?.stampData);
    return Object.keys(sd).length > 0 ? (sd as NonNullable<Order['stampData']>) : undefined;
  }, [order?.stampData]);

  const uploadedStampImage = safeStr(stampData?.scanUrl || stampData?.eStampPaperUrl);
  const hasUploadedStamp = Boolean(stampData?.verified && uploadedStampImage);

  const [stampImageFailed, setStampImageFailed] = useState(false);
  useEffect(() => {
    setStampImageFailed(false);
  }, [uploadedStampImage]);

  const raw = useMemo(() => safeObj(order?.rawPayload), [order?.rawPayload]);
  const nestedCtx = useMemo(() => extractNestedOrderContext(order), [order]);
  const inspection = useMemo(() => extractCompleteOrderInspection(order), [order]);

  const legalData = useMemo<Record<string, any>>(() => {
    const existingLegal = safeObj(order?.legalData);
    return {
      ...existingLegal,
      documentType: safeStr(existingLegal.documentType || order?.formType, 'custom_document'),
      documentTitle: safeStr(existingLegal.documentTitle || order?.formName, 'Legal Document'),
      stampDutyAmount: (() => {
        for (const c of [
          nestedCtx.stampDutyValue,
          order?.stampDutyValue,
          (order as any)?.stampDutyAmount,
          existingLegal.stampDutyAmount,
          existingLegal.stampDutyValue,
          stampData?.stampDutyAmount,
          raw.stampDutyValue,
          raw.stampPaperValue,
          raw.stampDutyAmount,
          raw.stampDuty
        ]) {
          const n = Number(String(c ?? '').replace(/[^0-9.]/g, ''));
          if (Number.isFinite(n) && n > 0) return n;
        }
        return 0;
      })(),
      state: safeStr(existingLegal.state || nestedCtx.state || order?.state || raw.state, 'Delhi'),
      executionDate: (() => {
        const rawDate = safeStr(existingLegal.executionDate || nestedCtx.executionDate || raw.executionDate, '');
        return formatDateDDMMYYYY(rawDate) || normalizeDatesInProse(rawDate) || getTodayDDMMYYYY();
      })(),
      executionPlace: safeStr(existingLegal.executionPlace || nestedCtx.executionPlace || raw.executionPlace, ''),
      party1: safeObj(existingLegal.party1 || raw.party1),
      party2: existingLegal.party2 || raw.party2 ? safeObj(existingLegal.party2 || raw.party2) : undefined,
      propertyDetails: existingLegal.propertyDetails || raw.propertyDetails ? safeObj(existingLegal.propertyDetails || raw.propertyDetails) : undefined,
      affidavitDetails: existingLegal.affidavitDetails || raw.affidavitDetails ? safeObj(existingLegal.affidavitDetails || raw.affidavitDetails) : undefined,
      clauses: existingLegal.clauses ?? raw.clauses,
      witnesses: existingLegal.witnesses ?? raw.witnesses,
      particularsTable: Array.isArray(existingLegal.particularsTable) ? existingLegal.particularsTable : undefined,
      statutoryArticle: existingLegal.statutoryArticle,
      instrumentStyle: existingLegal.instrumentStyle,
      documentCategory: existingLegal.documentCategory,
      preambleText: existingLegal.preambleText,
      recital: existingLegal.recital,
      operativeHeading: existingLegal.operativeHeading,
      verificationClause: existingLegal.verificationClause,
      closingStatement: existingLegal.closingStatement,
      includeSecondParty: existingLegal.includeSecondParty,
      includePropertySchedule: existingLegal.includePropertySchedule,
      includeWitnesses: existingLegal.includeWitnesses,
      aiFormatted: Boolean(existingLegal.aiFormatted),
      aiDraftVersion: Number(existingLegal.aiDraftVersion || 0)
    };
  }, [order, raw, nestedCtx]);

  // Complete Page 1..N View Q&A entries extracted upfront so View edits (like DOB) & split addresses are authoritative everywhere
  const viewQaEntries = useMemo(
    () => collectCompleteViewQaEntries(extractOrderQaDocument(order, 'view').sections || []),
    [order]
  );

  const assembledAddresses = useMemo(
    () => assembleSplitAddresses(viewQaEntries),
    [viewQaEntries]
  );

  const viewDobOrAge = useMemo(
    () =>
      findAuthoritativeViewField(viewQaEntries, [
        /^dob$/i,
        /^dateofbirth$/i,
        /^deponentdob$/i,
        /^birthdate$/i,
        /\bdate\s*of\s*birth\b/i,
        /\bdob\b/i,
        /\bbirth\s*date\b/i,
        /^age$/i,
        /^ageordob$/i,
        /\bdeponent.*age\b/i
      ]),
    [viewQaEntries]
  );

  const templateMeta = legalData.documentType ? LEGAL_TEMPLATES[legalData.documentType] : undefined;
  const formatTemplateMeta = STATUTORY_FORMAT_TEMPLATES.find((f) => {
    if (f.id === legalData.documentType || f.id === order?.formType) return true;
    const fn = safeStr(order?.formName || legalData.documentTitle).toLowerCase();
    if (!fn) return false;
    if (f.id === 'used_phone_laptop_gadgets_sales' && /used\s*phones?.*(?:laptop|gadget|gajist|electronic)|old\s*phones?.*(?:laptop|gadget)/i.test(fn)) return true;
    return false;
  });

  const pickVal = (...candidates: any[]): string => {
    for (const c of candidates) {
      const s = safeStr(c).trim();
      if (s !== '' && !isMissingPlaceholderValue(s)) return s;
    }
    return '';
  };

  const pickNameVal = (...candidates: any[]): string => {
    for (const c of candidates) {
      const s = safeStr(c).trim();
      if (s !== '' && !isMissingPlaceholderValue(s) && !isGenericRolePlaceholderName(s)) return s;
    }
    return '';
  };

  // Canonical Strict 4-Category Routing: 'agreement' | 'affidavit' | 'noc' | 'declaration'
  const docCategory: LegalDocumentCategory = useMemo(
    () => classifyLegalDocumentCategory(order, legalData, nestedCtx),
    [order, legalData, nestedCtx]
  );
  const safeFormName = cleanLegalProseText(safeStr(order?.formName, 'Legal Document')) || 'Legal Document';
  const rawDisplayTitle = cleanLegalProseText(safeStr(legalData.documentTitle, safeFormName)) || safeFormName;
  const roleLabels = useMemo(
    () => getPartyRoleLabels(docCategory, rawDisplayTitle),
    [docCategory, rawDisplayTitle]
  );

  const viewP1Name = useMemo(
    () =>
      findAuthoritativeViewField(viewQaEntries, [
        /^(?:seller|landlord|lessor|first\s*party|employer|disclosing\s*party|owner|deponent|declarant)(?:\s*full)?\s*name$/i,
        /\b(?:first\s*party|seller|landlord|lessor)\b.*\bname\b/i
      ]),
    [viewQaEntries]
  );

  const viewP2Name = useMemo(
    () =>
      findAuthoritativeViewField(viewQaEntries, [
        /^(?:buyer|purchaser|tenant|lessee|second\s*party|vendor|service\s*provider|employee|receiving\s*party|partner\s*2|co[\s-]*founder)(?:\s*full)?\s*name$/i,
        /\b(?:second\s*party|buyer|purchaser|tenant|lessee)\b.*\bname\b/i
      ]),
    [viewQaEntries]
  );

  const party1Raw = safeObj(legalData.party1);
  const party1 = useMemo(
    () => {
      const rawName = pickNameVal(party1Raw.fullName, party1Raw.name, nestedCtx.party1.fullName, viewP1Name, order?.clientName) || 'Deponent / Executant';
      const rawRel = pickVal(party1Raw.relativeName, party1Raw.fatherName, party1Raw.fatherHusbandName, nestedCtx.party1.relativeName);
      const rawAddr = mergeAddressSegments([
        party1Raw.address,
        party1Raw.fullAddress,
        nestedCtx.party1.address,
        raw.address,
        assembledAddresses.party1FullAddress
      ]);
      const rawPan = pickVal(party1Raw.pan, party1Raw.panNumber, nestedCtx.party1.pan);
      return {
        ...party1Raw,
        fullName: formatPersonProperName(rawName) || rawName,
        relationshipType: pickVal(party1Raw.relationshipType, nestedCtx.party1.relationshipType) || 'S/o',
        relativeName: formatPersonProperName(rawRel),
        age: pickVal(viewDobOrAge, party1Raw.age, nestedCtx.party1.ageOrDob, nestedCtx.party1.age),
        pan: rawPan ? rawPan.toUpperCase() : '',
        phone: pickVal(party1Raw.phone, party1Raw.mobile, nestedCtx.party1.phone, order?.clientPhone),
        email: pickVal(party1Raw.email, nestedCtx.party1.email, order?.clientEmail),
        address: polishAddressLine(rawAddr),
        entityType: (() => {
          const ent = stripOuterParens(formatPersonProperName(pickVal(party1Raw.entityType, nestedCtx.party1.entityType)));
          return isIndividualEntityType(ent) ? '' : ent;
        })(),
        authorizedSignatory: formatPersonProperName(pickVal(party1Raw.authorizedSignatory, nestedCtx.party1.authorizedSignatory)),
        designation: stripOuterParens(polishUserSubmittedProse(pickVal(party1Raw.designation, nestedCtx.party1.designation))),
        gstin: pickVal(party1Raw.gstin, nestedCtx.party1.gstin).toUpperCase(),
        cin: pickVal(party1Raw.cin, nestedCtx.party1.cin).toUpperCase(),
        aadhaar: pickVal(party1Raw.aadhaar, party1Raw.aadhaarNumber, party1Raw.aadhaarLast4, nestedCtx.party1.aadhaar),
        pincode: pickVal(party1Raw.pincode, nestedCtx.party1.pincode, assembledAddresses.party1Pincode),
        signedByPoa: Boolean(party1Raw.signedByPoa ?? nestedCtx.party1.signedByPoa),
        poaHolderName: formatPersonProperName(pickVal(party1Raw.poaHolderName, nestedCtx.party1.poaHolderName)),
        propertyOwnershipProofType: polishUserSubmittedProse(pickVal(party1Raw.propertyOwnershipProofType, nestedCtx.party1.propertyOwnershipProofType))
      };
    },
    [viewDobOrAge, viewP1Name, party1Raw, nestedCtx, assembledAddresses.party1FullAddress, assembledAddresses.party1Pincode, order?.clientName, order?.clientPhone, order?.clientEmail, raw.address]
  );

  // Affidavit & NOC are strictly unilateral; Bilateral Agreements always show BOTH First Party & Second Party signatures
  const isStrictUnilateralCategory = docCategory === 'affidavit' || docCategory === 'noc';
  const isBilateralAgreementCategory = docCategory === 'agreement' && legalData.includeSecondParty !== false;
  const shouldIncludeSecondParty =
    !isStrictUnilateralCategory &&
    (nestedCtx.hasRealParty2 || Boolean(viewP2Name)) &&
    legalData.includeSecondParty !== false;

  const party2 = useMemo(() => {
    if (!shouldIncludeSecondParty) return undefined;
    const p2 = safeObj(legalData.party2);
    const fullName = formatPersonProperName(pickNameVal(p2.fullName, p2.name, nestedCtx.party2?.fullName, viewP2Name));
    const phone = pickVal(p2.phone, p2.mobile, nestedCtx.party2?.phone);
    const email = pickVal(p2.email, nestedCtx.party2?.email);
    const address = polishAddressLine(
      mergeAddressSegments([
        p2.address,
        p2.fullAddress,
        nestedCtx.party2?.address,
        assembledAddresses.party2FullAddress
      ])
    );
    if (!fullName && !phone && !email && !address) return undefined;
    const rawRel = pickVal(p2.relativeName, p2.fatherName, p2.fatherHusbandName, nestedCtx.party2?.relativeName);
    const rawPan = pickVal(p2.pan, p2.panNumber, nestedCtx.party2?.pan);
    return {
      ...p2,
      fullName: fullName || roleLabels.party2Short,
      relationshipType: pickVal(p2.relationshipType, nestedCtx.party2?.relationshipType) || 'S/o',
      relativeName: formatPersonProperName(rawRel),
      age: pickVal(p2.age, nestedCtx.party2?.ageOrDob, nestedCtx.party2?.age),
      pan: rawPan ? rawPan.toUpperCase() : '',
      phone,
      email,
      address,
      entityType: (() => {
        const ent = stripOuterParens(formatPersonProperName(pickVal(p2.entityType, nestedCtx.party2?.entityType)));
        return isIndividualEntityType(ent) ? '' : ent;
      })(),
      authorizedSignatory: formatPersonProperName(pickVal(p2.authorizedSignatory, nestedCtx.party2?.authorizedSignatory)),
      designation: stripOuterParens(polishUserSubmittedProse(pickVal(p2.designation, nestedCtx.party2?.designation))),
      gstin: pickVal(p2.gstin, nestedCtx.party2?.gstin).toUpperCase(),
      cin: pickVal(p2.cin, nestedCtx.party2?.cin).toUpperCase(),
      aadhaar: pickVal(p2.aadhaar, p2.aadhaarNumber, p2.aadhaarLast4, nestedCtx.party2?.aadhaar),
      pincode: pickVal(p2.pincode, nestedCtx.party2?.pincode, assembledAddresses.party2Pincode)
    };
  }, [shouldIncludeSecondParty, viewP2Name, legalData.party2, nestedCtx.party2, assembledAddresses.party2FullAddress, assembledAddresses.party2Pincode, roleLabels.party2Short]);

  // Also capture Applicant/Business info for NOCs even when party2 block isn't bilateral
  const nocRecipientName = useMemo(() => {
    if (docCategory !== 'noc') return '';
    return formatPersonProperName(
      pickVal(
        nestedCtx.party2?.fullName,
        safeObj(legalData.party2).fullName,
        raw.applicantName,
        raw.businessName,
        raw.tenantName,
        raw.companyName
      )
    );
  }, [docCategory, nestedCtx.party2, legalData.party2, raw]);

  const rawProp = useMemo(() => safeObj(legalData.propertyDetails), [legalData.propertyDetails]);
  const hasRealPropValues = useMemo(
    () => Object.values(rawProp).some((v) => !isValueEmpty(v)) || Boolean(assembledAddresses.premisesFullAddress),
    [rawProp, assembledAddresses.premisesFullAddress]
  );
  const prop = useMemo(() => {
    if (!hasRealPropValues || legalData.includePropertySchedule === false) return undefined;
    return {
      ...rawProp,
      fullAddress: polishAddressLine(
        mergeAddressSegments([
          rawProp.fullAddress,
          rawProp.propertyAddress,
          rawProp.address,
          assembledAddresses.premisesFullAddress
        ])
      ),
      premisesType: polishUserSubmittedProse(pickVal(rawProp.premisesType, rawProp.propertyType)),
      monthlyRentOrConsideration: pickVal(rawProp.monthlyRentOrConsideration, rawProp.monthlyRent, rawProp.rentAmount),
      securityDeposit: pickVal(rawProp.securityDeposit, rawProp.depositAmount),
      agreementDurationMonths: pickVal(rawProp.agreementDurationMonths, rawProp.durationMonths),
      lockInPeriodMonths: pickVal(rawProp.lockInPeriodMonths, rawProp.lockInPeriod),
      noticePeriodDays: pickVal(rawProp.noticePeriodDays, rawProp.noticePeriod),
      utilityChargesBorneBy: polishUserSubmittedProse(pickVal(rawProp.utilityChargesBorneBy, rawProp.electricityWaterCharges))
    };
  }, [rawProp, hasRealPropValues, legalData.includePropertySchedule, assembledAddresses.premisesFullAddress]);

  const affidavit = useMemo(() => {
    const a = safeObj(legalData.affidavitDetails);
    if (Object.keys(a).length === 0) return undefined;
    const rawStmts = a.declarationStatements;
    const stmtsArr = safeArr(rawStmts);
    const statements = stmtsArr.length > 0
      ? stmtsArr.map((s) => safeStr(s)).filter(Boolean)
      : (typeof rawStmts === 'string' && rawStmts.trim()
          ? rawStmts.split(/\n+/).map((s) => s.trim()).filter(Boolean)
          : []);
    return {
      deponentName: formatPersonProperName(pickVal(a.deponentName)),
      reasonForAffidavit: polishUserSubmittedProse(pickVal(a.reasonForAffidavit)),
      oldName: formatPersonProperName(pickVal(a.oldName)),
      newName: formatPersonProperName(pickVal(a.newName)),
      gapDuration: polishUserSubmittedProse(pickVal(a.gapDuration)),
      educationalInstitution: formatPersonProperName(pickVal(a.educationalInstitution)),
      declarationStatements: statements
    };
  }, [legalData.affidavitDetails]);

  const isAffidavitDoc = docCategory === 'affidavit';
  const isNocDoc = docCategory === 'noc';
  const isDeclarationDoc = docCategory === 'declaration';
  const isUnilateralDoc = !party2 && !isBilateralAgreementCategory && (isAffidavitDoc || isNocDoc || isDeclarationDoc || legalData.includeSecondParty === false);

  // Witnesses appear ONLY when witnesses are submitted or explicitly opted-in (never forced blank blocks)
  const witnesses = useMemo(() => {
    const submitted = (nestedCtx.witnesses || [])
      .map((w, idx) => {
        const rawName = safeStr(w.name).trim();
        const hasRealName = Boolean(rawName && !isMissingPlaceholderValue(rawName) && !isGenericRolePlaceholderName(rawName));
        const fatherName = formatPersonProperName(safeStr((w as any).fatherName || ''));
        const address = polishAddressLine(w.address || '');
        const phone = safeStr(w.phone || '').trim();
        const email = safeStr((w as any).email || '').trim();
        const profession = polishUserSubmittedProse(safeStr((w as any).profession || ''));
        const hasAnyRealDetail = hasRealName || Boolean(fatherName || address || phone || email || profession);
        if (!hasAnyRealDetail) return null;
        return {
          name: hasRealName ? (formatPersonProperName(rawName) || rawName) : `Witness ${idx + 1}`,
          fatherName,
          address,
          phone,
          email,
          profession,
          isBlankSlot: false
        };
      })
      .filter((w): w is { name: string; fatherName: string; address: string; phone: string; email: string; profession: string; isBlankSlot: boolean } => Boolean(w));

    const witnessSel = resolveWitnessSelection({ ...(order || {}), legalData }, submitted);
    if (!witnessSel.includeWitnesses) return [];

    if (submitted.length > 0) {
      if (submitted.length === 1 && isBilateralAgreementCategory && witnessSel.explicitlyOptedIn) {
        return [
          submitted[0],
          { name: 'Witness 2 (Name & Address)', fatherName: '', address: '', phone: '', email: '', profession: '', isBlankSlot: true }
        ];
      }
      return submitted;
    }
    if (witnessSel.explicitlyOptedIn && isBilateralAgreementCategory) {
      return [
        { name: 'Witness 1 (Name & Address)', fatherName: '', address: '', phone: '', email: '', profession: '', isBlankSlot: true },
        { name: 'Witness 2 (Name & Address)', fatherName: '', address: '', phone: '', email: '', profession: '', isBlankSlot: true }
      ];
    }
    return [];
  }, [order, legalData, nestedCtx.witnesses, isBilateralAgreementCategory]);

  const rawFormData = useMemo(() => {
    const fd = safeObj(raw.formData);
    if (Object.keys(fd).length > 0) return fd;
    const fl = safeObj(raw.fields);
    if (Object.keys(fl).length > 0) return fl;
    return safeObj(raw.answers);
  }, [raw]);

  const p2Raw = safeObj(legalData.party2);
  const rawOccupants = p2Raw.occupantDetails ?? raw.occupantDetails ?? raw.familyMemberDetails ?? raw.occupants ?? rawFormData.occupantDetails;
  const formattedOccupants = useMemo(() => {
    if (!rawOccupants) return '';
    if (typeof rawOccupants === 'string') return rawOccupants.trim();
    if (Array.isArray(rawOccupants)) {
      return rawOccupants
        .map((occ: any, idx: number) => {
          if (typeof occ === 'string') return occ;
          if (occ && typeof occ === 'object') {
            const parts = [safeStr(occ.name || occ.fullName, `Occupant ${idx + 1}`)];
            if (occ.relationship || occ.relation) parts.push(`(${safeStr(occ.relationship || occ.relation)})`);
            if (occ.age) parts.push(`Age: ${safeStr(occ.age)}`);
            if (occ.idNumber || occ.aadhaar) parts.push(`ID: ${safeStr(occ.idNumber || occ.aadhaar)}`);
            return parts.join(' ');
          }
          return '';
        })
        .filter(Boolean)
        .join('; ');
    }
    return safeStr(rawOccupants);
  }, [rawOccupants]);

  const rawCommenceDate = pickVal(rawProp.leaseCommencementDate, raw.leaseCommencementDate, raw.commencementDate, raw.startDate, rawFormData.leaseCommencementDate);
  const leaseCommencementDate = formatDateDDMMYYYY(rawCommenceDate) || normalizeDatesInProse(rawCommenceDate);
  const rawEndDate = pickVal(rawProp.leaseEndDate, raw.leaseEndDate, raw.expiryDate, raw.endDate, rawFormData.leaseEndDate);
  const leaseEndDate = formatDateDDMMYYYY(rawEndDate) || normalizeDatesInProse(rawEndDate);
  const leaseTenure = pickVal(rawProp.leaseTenure, prop?.agreementDurationMonths ? `${prop.agreementDurationMonths} Months` : '', raw.leaseTenure, raw.leaseDuration);
  const maintenanceCharges = pickVal(rawProp.maintenanceCharges, raw.maintenanceCharges, raw.monthlyMaintenance, rawFormData.maintenanceCharges);
  const purposeOfTenancy = pickVal(raw.purposeOfTenancy, raw.specificPurpose, raw.tenancyPurpose, rawFormData.purposeOfTenancy);
  const documentCategoryStr = pickVal(nestedCtx.documentCategory, raw.documentCategory, raw.rentCategory, raw.leaseCategory, rawFormData.documentCategory, prop?.premisesType);
  const stampPaperMode = pickVal(nestedCtx.stampPaperMode, raw.stampPaperMode, raw.stampProcurementMode, raw.procurementMode, rawFormData.stampPaperMode);
  const stampDutyPaidBy = pickVal(nestedCtx.stampDutyPaidBy, order?.stampDutyPaidBy, raw.stampDutyPaidBy, stampData?.stampDutyPaidBy, rawFormData.stampDutyPaidBy);

  const viewStampDutyStr = useMemo(
    () =>
      findAuthoritativeViewField(viewQaEntries, [
        /^stamp\s*(?:duty|paper)\s*(?:value|amount)$/i,
        /^stamp\s*(?:value|amount|duty)$/i,
        /stampdutyvalue|stamppapervalue|stampdutyamount/i
      ]),
    [viewQaEntries]
  );

  const safeOrderId = safeStr(order?.id, 'CTC-ORDER');
  const safeStampDutyVal = useMemo(() => {
    for (const c of [
      nestedCtx.stampDutyValue,
      viewStampDutyStr,
      raw.stampPaperValue,
      raw.stampDutyValue,
      raw.stampDutyAmount,
      raw.stampDuty,
      (order?.legalData as any)?.stampDutyValue,
      legalData.stampDutyAmount,
      stampData?.stampDutyAmount,
      order?.stampDutyValue,
      (order as any)?.stampDutyAmount
    ]) {
      if (c === undefined || c === null || c === '') continue;
      const n = Number(String(c).replace(/[^0-9.]/g, ''));
      if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
  }, [
    nestedCtx.stampDutyValue,
    viewStampDutyStr,
    raw.stampPaperValue,
    raw.stampDutyValue,
    raw.stampDutyAmount,
    raw.stampDuty,
    order?.legalData,
    legalData.stampDutyAmount,
    stampData?.stampDutyAmount,
    order?.stampDutyValue
  ]);

  // Checked non-noise declarations ONLY (never platform clickwrap indemnity, never Is Above18/Filled/Confirmed)
  const confirmedDeclarationTexts = useMemo(() => {
    const out: string[] = [];
    const seenNorm = new Set<string>();
    const addText = (rawTxt: string) => {
      const cleaned = cleanLegalProseText(rawTxt);
      if (!cleaned || cleaned.length < 10 || isPlatformIndemnityText(cleaned) || isBannedNoiseText(cleaned)) return;
      const nk = normalizeDedupKey(cleaned);
      if (!nk || seenNorm.has(nk)) return;
      seenNorm.add(nk);
      out.push(cleaned);
    };

    inspection.checkboxes
      .filter((cb) => cb.checked && cb.label && !/^checkbox\s*\d+$/i.test(cb.label.trim()))
      .forEach((cb) => addText(cb.label));

    viewQaEntries
      .filter((entry) => entry.kind === 'declaration')
      .forEach((entry) => addText(entry.question));

    return out;
  }, [inspection.checkboxes, viewQaEntries]);

  // Pre-cleaned AI / saved clauses — automatically discard stale generic boilerplate ("a certain original document")
  const { prebuiltAiClauses, hasBoilerplateClauses } = useMemo(() => {
    const rawClauses = legalData.clauses;
    let parsedList = safeArr(rawClauses);

    if (parsedList.length === 0 && typeof rawClauses === 'string' && rawClauses.trim()) {
      parsedList = rawClauses
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, idx) => ({ id: `str-clause-${idx}`, title: `Clause ${idx + 1}`, body: line }));
    }

    if (parsedList.length === 0) {
      return { prebuiltAiClauses: [] as Array<{ id: string; title: string; body: string }>, hasBoilerplateClauses: false };
    }

    const mapped = parsedList
      .map((c: any, idx: number) => {
        if (typeof c === 'string') {
          return { id: `c-${idx}`, title: `Clause ${idx + 1}`, body: c };
        }
        if (c && typeof c === 'object') {
          return {
            id: safeStr(c.id, `c-${idx}`),
            title: safeStr(c.title || c.heading || c.name, `Clause ${idx + 1}`),
            body: safeStr(c.body || c.text || c.content || c.description)
          };
        }
        return null;
      })
      .filter((c): c is { id: string; title: string; body: string } => Boolean(c && (c.title || c.body)));

    const cleaned = deduplicateAndCleanClauses(mapped);
    if (isGenericBoilerplateClauses(cleaned)) {
      return { prebuiltAiClauses: [] as Array<{ id: string; title: string; body: string }>, hasBoilerplateClauses: true };
    }
    const refinedPrebuilt = refineClausesWithDocumentSpecifics(cleaned, viewQaEntries, {
      docTitle: rawDisplayTitle,
      pan: party1.pan,
      aadhaar: party1.aadhaar
    });
    return { prebuiltAiClauses: refinedPrebuilt, hasBoilerplateClauses: false };
  }, [legalData.clauses, viewQaEntries, rawDisplayTitle, party1.pan, party1.aadhaar]);

  const effectivePreambleText = useMemo(() => {
    const candidate = safeStr(legalData.preambleText);
    if (!candidate.trim()) return '';
    if (
      shouldDiscardPrebuiltPreamble(candidate, viewDobOrAge || party1.age, hasBoilerplateClauses, {
        relativeName: party1.relativeName,
        address: party1.address,
        fullName: party1.fullName
      })
    ) {
      return '';
    }
    let cleaned = normalizeDatesInProse(polishUserSubmittedProse(cleanLegalProseText(candidate)));
    if (isAffidavitDoc) {
      cleaned = cleaned
        .replace(/\bdeclare\s+on\s+oath\s+at\s+[^,]+(?:,\s*[^,]+)?\s+on\s+this\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\s+as\s+under\s*:?$/i, 'declare on oath as under:')
        .trim();
    }
    return cleaned;
  }, [legalData.preambleText, viewDobOrAge, party1.age, party1.relativeName, party1.address, party1.fullName, hasBoilerplateClauses, isAffidavitDoc]);

  // Clean, concise Material Particulars Rows (short key-value facts only; long narratives go into formal Clauses)
  const particularsRows = useMemo<ParticularsRow[]>(() => {
    const coreSkipNorms = new Set([
      'state', 'stateut', 'stateorut', 'jurisdictionstate', 'documentcategory',
      'stampdutypaidby', 'stamppaidby', 'dutypaidby', 'costpaidby', 'stamppapermode', 'stamppaperoverride',
      'stampdutyvalue', 'stampdutyamount', 'stamppapervalue', 'stampvalue', 'stampamount', 'stampduty',
      'executiondate', 'executionplace', 'executioncity', 'executionstate',
      'verificationdate', 'verificationplace', 'verificationcity', 'verificationstate',
      'verificationcitycityplace', 'verificationcitystateut',
      'fullname', 'name', 'entitytype', 'fatherhusbandname', 'fathername', 'husbandname',
      'fatherorhusbandname', 'fatherhusbandspousename',
      'relativename', 'relationshiptype', 'age', 'dob', 'dateofbirth', 'birthdate',
      'ageordob', 'agedob', 'deponentdob', 'pan', 'pannumber', 'pancard',
      'aadhaar', 'aadhaarnumber', 'aadhaarlast4',
      'phone', 'mobile', 'mobilenumber', 'email', 'emailaddress', 'address', 'fulladdress',
      'residentialaddress', 'permanentaddress', 'currentaddress', 'pincode', 'postalcode', 'zip', 'witnesses',
      'witness1', 'witness2', 'secondpartyname', 'secondpartyfullname', 'party2name',
      'firstpartyname', 'party1name', 'landlordname', 'tenantname', 'lessorname',
      'lesseename', 'deponentname', 'houseno', 'houseflatno', 'flatno', 'doorno',
      'plotno', 'buildingname', 'apartment', 'street', 'streetname', 'road', 'roadname',
      'lane', 'landmark', 'nearby', 'area', 'locality', 'colony', 'sector', 'village',
      'tehsil', 'taluka', 'city', 'town', 'district', 'citydistrict',
      'title', 'formname', 'documenttitle', 'servicename',
      'sellername', 'buyername', 'purchasername', 'selleraddress', 'buyeraddress', 'purchaseraddress',
      'sellerphone', 'buyerphone', 'selleremail', 'buyeremail',
      'submissionkind', 'submissiontype', 'submissionmode', 'submissionoverview', 'showstatus',
      'recommendedminimumstampduty', 'recommendedminimumstatestampduty', 'recommendedstampduty',
      'minimumstampduty', 'minimumstatestampduty', 'witnessaddon', 'witnessfee', 'witnessprice',
      'witnesscharge', 'withwitnesssign', 'withwitnesses', 'addon', 'addons', 'addonfee',
      'addonprice', 'optionaladdon', 'deliveryfee', 'deliverycharge', 'handlingfee', 'subtotal',
      'grandtotal', 'finalamount', 'discountamount', 'totalpayablepostdelivery',
      'totalpayablepostdeliveryinr', 'totalpayableamount', 'totalamountpayable',
      'totalamountpayableinr', 'totalprice', 'billingamount', 'invoicetotal'
    ]);

    const mergedRows: ParticularsRow[] = [];
    const seen = new Set<string>();
    const isFreshAi = Boolean(legalData.aiFormatted && Number(legalData.aiDraftVersion || 0) >= 11 && !hasBoilerplateClauses);

    if (Array.isArray(legalData.particularsTable) && legalData.particularsTable.length > 0) {
      for (const r of legalData.particularsTable) {
        const lbl = cleanLegalProseText(safeStr(r?.label));
        const val = polishParticularValue(lbl, safeStr(r?.value));
        if (!lbl || !val || isMissingPlaceholderValue(val) || isBannedNoiseKey(lbl) || isBannedNoiseText(val) || isPlatformIndemnityText(val)) continue;
        const nl = normalizeDedupKey(lbl);
        if (!nl || seen.has(nl) || coreSkipNorms.has(nl)) continue;
        // Keep table concise: long prose narratives (>70 chars) belong in numbered Clauses, not a split table
        if (!isFreshAi && val.length > 70) continue;
        if (mergedRows.length >= 8) break;
        seen.add(nl);
        mergedRows.push({ label: lbl, value: val });
      }
    }

    let searchableText = [
      rawDisplayTitle,
      effectivePreambleText,
      safeStr(legalData.recital),
      safeStr(legalData.operativeHeading),
      safeStr(legalData.verificationClause),
      safeStr(legalData.closingStatement),
      ...prebuiltAiClauses.map((c) => `${c.title} ${c.body}`),
      ...mergedRows.map((r) => `${r.label}: ${r.value}`),
      ...assembledAddresses.assembledList.map((a) => a.fullAddress),
      JSON.stringify(party1),
      party2 ? JSON.stringify(party2) : '',
      prop ? JSON.stringify(prop) : '',
      JSON.stringify(witnesses),
      affidavit ? JSON.stringify(affidavit) : '',
      safeStr(legalData.state),
      safeStampDutyVal > 0 ? String(safeStampDutyVal) : '',
      stampDutyPaidBy,
      stampPaperMode,
      nocRecipientName,
      formattedOccupants,
      leaseCommencementDate,
      leaseEndDate,
      leaseTenure,
      maintenanceCharges,
      purposeOfTenancy,
      documentCategoryStr,
      ...confirmedDeclarationTexts
    ]
      .filter(Boolean)
      .join(' ');
    let searchableNorm = normalizeDedupKey(searchableText);

    // Reconcile short View fields into Schedule Particulars; split address pieces & long narratives route away from table bloat
    for (const entry of viewQaEntries) {
      if (entry.kind !== 'field') continue;
      if (assembledAddresses.consumedEntrySignatures.has(entrySignature(entry))) continue;
      if (isBannedNoiseKey(entry.question) || isBannedNoiseKey(entry.key)) continue;
      const nl = normalizeDedupKey(entry.question);
      const kl = normalizeDedupKey(entry.key);
      if (!nl || seen.has(nl) || coreSkipNorms.has(nl) || coreSkipNorms.has(kl)) continue;
      if (isViewEntryCoveredInText(entry, searchableText, searchableNorm)) continue;

      const polishedVal = polishParticularValue(entry.question, entry.answer);
      if (!polishedVal || polishedVal.length > 70 || mergedRows.length >= 8) continue;

      seen.add(nl);
      mergedRows.push({ label: entry.question, value: polishedVal });
      searchableText += ` ${entry.question} ${polishedVal}`;
      searchableNorm = normalizeDedupKey(searchableText);
    }

    if (mergedRows.length === 0 || !legalData.particularsTable?.length) {
      const pushFallbackRows = (rows: ParticularsRow[]) => {
        for (const r of rows) {
          const nl = normalizeDedupKey(r.label);
          if (!nl || seen.has(nl) || coreSkipNorms.has(nl)) continue;
          if (r.value.length > 70 || mergedRows.length >= 8) continue;
          const covered = isViewEntryCoveredInText(
            { kind: 'field', pageTitle: '', key: r.label, question: r.label, answer: r.value },
            searchableText,
            searchableNorm
          );
          if (covered) continue;
          seen.add(nl);
          mergedRows.push(r);
          searchableText += ` ${r.label} ${r.value}`;
          searchableNorm = normalizeDedupKey(searchableText);
        }
      };
      pushFallbackRows(extractCleanParticularsRows(nestedCtx.block4Entries, coreSkipNorms));
      pushFallbackRows(extractCleanParticularsRows(nestedCtx.allCleanFields, coreSkipNorms));
    }

    return mergedRows;
  }, [
    legalData.particularsTable, legalData.aiFormatted, legalData.aiDraftVersion,
    hasBoilerplateClauses, effectivePreambleText, legalData.recital,
    legalData.operativeHeading, legalData.verificationClause, legalData.closingStatement,
    legalData.state, rawDisplayTitle, prebuiltAiClauses, party1, party2, prop,
    witnesses, affidavit, assembledAddresses.assembledList, assembledAddresses.consumedEntrySignatures,
    safeStampDutyVal, stampDutyPaidBy, stampPaperMode,
    nocRecipientName, formattedOccupants, leaseCommencementDate, leaseEndDate,
    leaseTenure, maintenanceCharges, purposeOfTenancy, documentCategoryStr,
    confirmedDeclarationTexts, viewQaEntries, nestedCtx.block4Entries, nestedCtx.allCleanFields
  ]);

  // Formal Clauses: AI-drafted reconciled cleanly via natural legal prose synthesis OR fact-woven category fallback
  const clauses = useMemo(() => {
    if (prebuiltAiClauses.length > 0) {
      let combinedText = [
        ...prebuiltAiClauses.map((c) => `${c.title} ${c.body}`),
        ...particularsRows.map((r) => `${r.label} ${r.value}`),
        ...assembledAddresses.assembledList.map((a) => a.fullAddress),
        effectivePreambleText,
        safeStr(legalData.recital),
        JSON.stringify(party1),
        party2 ? JSON.stringify(party2) : '',
        prop ? JSON.stringify(prop) : '',
        JSON.stringify(witnesses),
        affidavit ? JSON.stringify(affidavit) : '',
        safeStr(legalData.state),
        safeStampDutyVal > 0 ? String(safeStampDutyVal) : '',
        stampDutyPaidBy,
        stampPaperMode,
        documentCategoryStr
      ].join(' ');
      let coveredNorm = normalizeDedupKey(combinedText);

      const extraClauses: Array<{ id: string; title: string; body: string }> = [];

      // Ensure no View field is ever dropped, synthesizing spotless formal prose (ZERO robotic lines)
      for (const entry of viewQaEntries) {
        if (entry.kind !== 'field') continue;
        if (assembledAddresses.consumedEntrySignatures.has(entrySignature(entry))) continue;
        if (isBannedNoiseKey(entry.question) || isBannedNoiseKey(entry.key)) continue;
        if (VIEW_CORE_PERSON_PROP_NORMS.has(normalizeDedupKey(entry.key)) || VIEW_CORE_PERSON_PROP_NORMS.has(normalizeDedupKey(entry.question))) {
          continue;
        }
        if (isViewEntryCoveredInText(entry, combinedText, coveredNorm)) continue;
        const synthesized = synthesizeNaturalClauseFromEntry(entry, docCategory);
        if (!synthesized) continue;
        extraClauses.push({
          id: `view-field-${extraClauses.length + 1}`,
          title: synthesized.title,
          body: synthesized.body
        });
        combinedText += ` ${entry.question} ${entry.answer} ${synthesized.body}`;
        coveredNorm = normalizeDedupKey(combinedText);
      }

      for (const declText of confirmedDeclarationTexts) {
        const entry = { kind: 'declaration' as const, pageTitle: '', key: declText, question: declText, answer: 'Confirmed' };
        if (isViewEntryCoveredInText(entry, combinedText, coveredNorm)) continue;
        const formattedBody = isAffidavitDoc && !/^(that|i)\b/i.test(declText)
          ? `That ${declText.charAt(0).toLowerCase()}${declText.slice(1)}`
          : declText;
        extraClauses.push({
          id: `view-decl-${extraClauses.length + 1}`,
          title: deriveTopicTitleFromText(declText, docCategory),
          body: formattedBody
        });
        combinedText += ` ${formattedBody}`;
        coveredNorm = normalizeDedupKey(combinedText);
      }

      const mergedClauses = extraClauses.length > 0
        ? deduplicateAndCleanClauses([...prebuiltAiClauses, ...extraClauses])
        : prebuiltAiClauses;
      return refineClausesWithDocumentSpecifics(mergedClauses, viewQaEntries, {
        docTitle: rawDisplayTitle,
        pan: party1.pan,
        aadhaar: party1.aadhaar
      });
    }

    const fallbackState = formatPersonProperName(safeStr(legalData.state, 'Delhi')) || 'Delhi';
    const rawFallbackExec = formatPersonProperName(safeStr(legalData.executionPlace, ''));
    const fallbackExecPlace =
      (rawFallbackExec && normalizeDedupKey(rawFallbackExec) !== normalizeDedupKey(fallbackState) ? rawFallbackExec : '') ||
      extractCityFromAddress(party1.address || prop?.fullAddress, fallbackState) ||
      fallbackState ||
      'New Delhi';

    return buildRichCategoryFallbackClauses({
      docCategory,
      docTitle: rawDisplayTitle,
      party1Name: party1.fullName,
      party1Address: party1.address,
      nocRecipientName,
      purpose: nestedCtx.purpose,
      execPlace: fallbackExecPlace,
      propAddress: prop?.fullAddress,
      affidavit,
      particularsRows,
      viewQaEntries,
      confirmedDeclarationTexts,
      mandatoryClauses: formatTemplateMeta?.mandatoryClauses,
      actReference: formatTemplateMeta?.actReference || templateMeta?.article
    });
  }, [
    prebuiltAiClauses, effectivePreambleText, legalData.recital,
    legalData.executionPlace, legalData.state,
    docCategory, isAffidavitDoc, rawDisplayTitle,
    affidavit, party1, party2, prop, nocRecipientName,
    assembledAddresses.assembledList, assembledAddresses.consumedEntrySignatures,
    nestedCtx.purpose, particularsRows, viewQaEntries, confirmedDeclarationTexts,
    formatTemplateMeta, templateMeta
  ]);

  const isSampleEStamp = Boolean(showEStampOverlay && !hasUploadedStamp && useSampleEStamp);
  const sampleStateName = safeStr(stampData?.state || legalData.state, 'Delhi');
  const sampleStateCode = (sampleStateName.replace(/[^A-Za-z]/g, '').slice(0, 2) || 'DL').toUpperCase();
  const sampleCityUpper = (safeStr(legalData.executionPlace || sampleStateName, 'NEWDELHI').replace(/[^A-Za-z0-9]/g, '').slice(0, 10) || 'DELHI').toUpperCase();
  const sampleIdTail = safeOrderId.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase() || '202601';
  const sampleCertNo = safeStr(stampData?.uin) || `IN-${sampleStateCode}987654${sampleIdTail}V`;

  // 4-sided Overlay Coordinates when overlaying on uploaded e-Stamp sheet or Complete St. Paper preview
  const blankStartPercent = hasUploadedStamp
    ? Math.max(10, Math.min(85, Number(stampData?.blankStartPercent) || 54))
    : isSampleEStamp
    ? 48.5
    : 54;
  const blankEndPercent = hasUploadedStamp
    ? Math.max(blankStartPercent + 8, Math.min(98, Number(stampData?.blankEndPercent) || 94))
    : isSampleEStamp
    ? 88.5
    : 94;
  const leftPaddingPercent = hasUploadedStamp
    ? Math.max(0, Math.min(35, Number.isFinite(Number(stampData?.leftPaddingPercent)) ? Number(stampData?.leftPaddingPercent) : 7))
    : isSampleEStamp
    ? 9.6
    : 7;
  const rightPaddingPercent = hasUploadedStamp
    ? Math.max(0, Math.min(70 - leftPaddingPercent, Math.min(35, Number.isFinite(Number(stampData?.rightPaddingPercent)) ? Number(stampData?.rightPaddingPercent) : 7)))
    : isSampleEStamp
    ? 9.6
    : 7;

  const isOverlayActive = Boolean(showEStampOverlay && (hasUploadedStamp || useSampleEStamp));
  const page1TopPx = isOverlayActive ? Math.round((blankStartPercent / 100) * A4_HEIGHT_PX) : 50;
  const page1BottomPx = isOverlayActive ? Math.round((blankEndPercent / 100) * A4_HEIGHT_PX) : A4_HEIGHT_PX - 56;
  const page1LeftPx = isOverlayActive ? Math.round((leftPaddingPercent / 100) * A4_WIDTH_PX) : A4_SIDE_PADDING_PX;
  const page1RightPx = isOverlayActive ? Math.round((rightPaddingPercent / 100) * A4_WIDTH_PX) : A4_SIDE_PADDING_PX;
  const page1ContentWidthPx = Math.max(220, A4_WIDTH_PX - page1LeftPx - page1RightPx);
  const page1CapacityPx = Math.max(140, page1BottomPx - page1TopPx - 6);

  // Responsive scale so 794px A4 sheets fit gracefully on any screen without horizontal scrolling
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const avail = containerRef.current.clientWidth;
      if (avail > 0 && avail < A4_WIDTH_PX) {
        setScale(avail / A4_WIDTH_PX);
      } else {
        setScale(1);
      }
    };
    updateScale();
    const raf = typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(updateScale) : 0;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    return () => {
      if (raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
    };
  }, [hasUploadedStamp, showEStampOverlay, useSampleEStamp, safeOrderId]);

  // Build pure, category-aware Indian legal document blocks
  const blocks = useMemo(() => {
    const list: Array<{ id: string; estHeight: number; node: React.ReactNode }> = [];

    if (isGeminiFormatted && formattedDoc) {
      const gh = formattedDoc.header;
      const gExec = formattedDoc.executionBlocks;
      const isAff = gh.documentCategory === 'affidavit';
      const isNoc = gh.documentCategory === 'noc' || gh.documentCategory === 'sub-noc';
      const isDecl = gh.documentCategory === 'declaration';

      // 1. Header & Title
      list.push({
        id: 'gemini_header',
        estHeight: isOverlayActive ? 68 : 96,
        node: (
          <div className="text-center pb-3 mb-3 border-b-2 border-slate-900 legal-keep-together">
            <h1 className="text-[18px] font-bold uppercase tracking-wide text-slate-950 leading-snug">
              {collapseDuplicateParens(gh.documentTitle)}
            </h1>
            {gh.statutoryArticle && (
              <div className="text-[11px] font-sans font-semibold text-slate-700 mt-1">
                {collapseDuplicateParens(gh.statutoryArticle)}
              </div>
            )}
            {gh.jurisdictionLine && !isOverlayActive && (
              <div className="text-[11px] font-sans text-slate-600 mt-1">
                {collapseDuplicateParens(gh.jurisdictionLine)}
              </div>
            )}
          </div>
        )
      });

      // 2. Preamble
      if (gh.preambleText) {
        list.push({
          id: 'gemini_preamble',
          estHeight: Math.max(40, Math.ceil(gh.preambleText.length / 95) * 23 + 12),
          node: (
            <p className="text-justify mb-3 text-[13.5px] leading-[1.6] text-slate-900">
              {collapseDuplicateParens(gh.preambleText)}
            </p>
          )
        });
      }

      // 3. Party Blocks (strictly dynamic: 1 party, 2+ parties, entities)
      if (formattedDoc.partyBlocks.length > 0) {
        if (formattedDoc.partyBlocks.length >= 2) {
          list.push({
            id: 'gemini_between_heading',
            estHeight: 26,
            node: (
              <div className="text-center font-bold text-[12px] tracking-widest uppercase text-slate-900 my-1.5">
                BETWEEN
              </div>
            )
          });
        }
        formattedDoc.partyBlocks.forEach((pb, idx) => {
          const cleanRole = stripOuterParens(pb.roleLabel || '');
          list.push({
            id: `gemini_party_${idx}`,
            estHeight: Math.max(54, Math.ceil((pb.introductionParagraph || '').length / 90) * 22 + 24),
            node: (
              <div className="mb-2.5 legal-keep-together">
                <div className="text-[12px] font-bold uppercase tracking-wide text-slate-900 mb-0.5">
                  {cleanRole}
                  {(() => {
                    const cleanEntity = stripOuterParens(pb.entityType || '');
                    const isDup =
                      !cleanEntity ||
                      isIndividualEntityType(cleanEntity) ||
                      cleanEntity.replace(/[^a-z0-9]/gi, '').toLowerCase() ===
                        cleanRole.replace(/[^a-z0-9]/gi, '').toLowerCase();
                    return !isDup ? (
                      <span className="font-normal normal-case text-slate-600"> ({cleanEntity})</span>
                    ) : null;
                  })()}
                </div>
                <p className="text-justify text-[13.5px] leading-[1.6] text-slate-900">
                  {collapseDuplicateParens(pb.introductionParagraph)}
                </p>
                {idx < formattedDoc.partyBlocks.length - 1 && (
                  <div className="text-center font-bold text-[12px] tracking-widest uppercase text-slate-900 mt-2">
                    AND
                  </div>
                )}
              </div>
            )
          });
        });
      }

      // 4. Recital
      if (gh.recitalText) {
        list.push({
          id: 'gemini_recital',
          estHeight: Math.max(44, Math.ceil(gh.recitalText.length / 95) * 22 + 16),
          node: (
            <p className="text-justify mt-2 mb-3 text-[13.5px] leading-[1.6] text-slate-900">
              {collapseDuplicateParens(gh.recitalText)}
            </p>
          )
        });
      }

      // 5. Operative Heading
      if (gh.operativeHeading) {
        list.push({
          id: 'gemini_operative_heading',
          estHeight: 30,
          node: (
            <div className="font-bold text-[12.5px] uppercase tracking-wide text-slate-950 mt-2 mb-2 border-b border-slate-300 pb-1">
              {collapseDuplicateParens(gh.operativeHeading)}
            </div>
          )
        });
      }

      // 6. Schedule / Particulars Table (only when non-empty)
      if (formattedDoc.scheduleItems.length > 0) {
        list.push({
          id: 'gemini_schedule_table',
          estHeight: 36 + formattedDoc.scheduleItems.length * 28,
          node: (
            <div className="my-3 legal-keep-together">
              <div className="font-bold text-[12px] uppercase tracking-wider text-slate-900 mb-1.5">
                {isAff || isDecl
                  ? 'Schedule of Particulars:'
                  : isNoc
                  ? 'Premises & Applicant Particulars:'
                  : 'Schedule of Key Particulars:'}
              </div>
              <table className="w-full border-collapse border border-slate-400 text-[12.5px]">
                <tbody>
                  {formattedDoc.scheduleItems.map((item, idx) => (
                    <tr
                      key={idx}
                      className={idx < formattedDoc.scheduleItems.length - 1 ? 'border-b border-slate-300' : ''}
                    >
                      <td className="px-2.5 py-1.5 font-semibold text-slate-800 bg-slate-50 border-r border-slate-300 w-[38%] align-top">
                        {collapseDuplicateParens(item.label)}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-950 align-top">
                        {collapseDuplicateParens(item.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        });
      }

      // 7. Numbered Clauses (split long bodies for clean A4 page breaks)
      formattedDoc.clauses.forEach((clause, idx) => {
        const cleanBody = collapseDuplicateParens(clause.body || '');
        const cleanTitle = collapseDuplicateParens(clause.title || '');
        const segments = splitLongClauseText(cleanBody, 620);
        segments.forEach((seg, segIdx) => {
          list.push({
            id: `gemini_clause_${idx}_${segIdx}`,
            estHeight: Math.max(36, Math.ceil(seg.length / 92) * 22 + 12),
            node: (
              <p className="text-justify mb-2.5 text-[13.5px] leading-[1.6] text-slate-950">
                {segIdx === 0 && (
                  <>
                    <strong className="font-bold">{clause.number}. </strong>
                    {cleanTitle && <strong className="font-bold">{cleanTitle}: </strong>}
                  </>
                )}
                <span>{seg}</span>
              </p>
            )
          });
        });
      });

      // 8. Verification Clause (Affidavits / verified declarations only)
      if (gExec.verificationClause) {
        list.push({
          id: 'gemini_verification',
          estHeight: Math.max(54, Math.ceil(gExec.verificationClause.length / 92) * 22 + 22),
          node: (
            <div className="mt-3 pt-2 border-t border-slate-300 legal-keep-together">
              <div className="font-bold text-[12px] uppercase tracking-wider text-slate-900 mb-1">
                VERIFICATION
              </div>
              <p className="text-justify text-[13.5px] leading-[1.6] text-slate-950">
                {collapseDuplicateParens(gExec.verificationClause.replace(/^verification\s*:?\s*/i, ''))}
              </p>
            </div>
          )
        });
      }

      // 9. Closing Statement
      if (gExec.closingStatement) {
        list.push({
          id: 'gemini_closing',
          estHeight: Math.max(40, Math.ceil(gExec.closingStatement.length / 92) * 22 + 14),
          node: (
            <p className="text-justify mt-3 mb-2 text-[13.5px] leading-[1.6] font-medium text-slate-950 legal-keep-together">
              {collapseDuplicateParens(gExec.closingStatement)}
            </p>
          )
        });
      }

      // 10. Signatories Block
      if (gExec.signatories.length > 0) {
        const sigCount = gExec.signatories.length;
        list.push({
          id: 'gemini_signatories',
          estHeight: 112,
          node: (
            <div
              className={`pt-8 pb-3 legal-keep-together grid gap-8 ${
                sigCount === 1 ? 'grid-cols-1 max-w-xs ml-auto' : 'grid-cols-2'
              }`}
            >
              {gExec.signatories.map((sig, idx) => (
                <div key={idx} className={sigCount === 1 ? 'text-right' : idx === 1 ? 'text-right' : 'text-left'}>
                  <div className="border-b border-slate-500 h-10 mb-1.5" />
                  <div className="text-[11.5px] font-bold uppercase tracking-wide text-slate-900">
                    {stripOuterParens(sig.roleLabel || '')}
                  </div>
                  {sig.displayName && (
                    <div className="text-[12.5px] font-semibold text-slate-950 mt-0.5">
                      {collapseDuplicateParens(sig.displayName)}
                    </div>
                  )}
                  {sig.subLabel && (
                    <div className="text-[11px] text-slate-600">
                      {collapseDuplicateParens(sig.subLabel)}
                    </div>
                  )}
                  {stampData?.verified && stampData?.uin && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-sans text-emerald-700 mt-1">
                      <Shield className="w-3 h-3" /> Digitally Signed
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        });
      }

      // 11. Witnesses Table (ONLY when non-empty in Gemini output)
      if (gExec.witnesses.length > 0) {
        const hasDetails = gExec.witnesses.some((w) => Boolean(w.details));
        list.push({
          id: 'gemini_witnesses',
          estHeight: 46 + gExec.witnesses.length * 40,
          node: (
            <div className="pt-2 legal-keep-together">
              <div className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-1.5">
                Witnesses:
              </div>
              <table className="w-full border-collapse border border-slate-400 text-[12px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-400 text-left">
                    <th className="px-2.5 py-1 border-r border-slate-300 w-10">#</th>
                    <th className="px-2.5 py-1 border-r border-slate-300">Witness</th>
                    {hasDetails && (
                      <th className="px-2.5 py-1 border-r border-slate-300">Particulars / Contact</th>
                    )}
                    <th className="px-2.5 py-1 w-36">Signature</th>
                  </tr>
                </thead>
                <tbody>
                  {gExec.witnesses.map((w, idx) => (
                    <tr key={idx} className={idx < gExec.witnesses.length - 1 ? 'border-b border-slate-300' : ''}>
                      <td className="px-2.5 py-2 border-r border-slate-300 font-bold align-top">{idx + 1}.</td>
                      <td className="px-2.5 py-2 border-r border-slate-300 font-semibold align-top">
                        <div>{w.displayName || w.label}</div>
                        {w.label && w.displayName && w.label.toLowerCase() !== w.displayName.toLowerCase() && (
                          <div className="text-[10.5px] font-normal text-slate-500">{w.label}</div>
                        )}
                      </td>
                      {hasDetails && (
                        <td className="px-2.5 py-2 border-r border-slate-300 text-slate-700 align-top">
                          {w.details}
                        </td>
                      )}
                      <td className="px-2.5 py-2 align-bottom">&nbsp;</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        });
      }

      return list;
    }

    const rawExec = safeStr(legalData.executionDate, '');
    const execDate = formatDateDDMMYYYY(rawExec) || normalizeDatesInProse(rawExec) || getTodayDDMMYYYY();
    const stateName = formatPersonProperName(safeStr(legalData.state, 'Delhi')) || 'Delhi';
    const rawExecPlaceVal = formatPersonProperName(safeStr(legalData.executionPlace, ''));
    const derivedCity = extractCityFromAddress(party1.address || prop?.fullAddress, stateName);
    const execPlace =
      (rawExecPlaceVal && normalizeDedupKey(rawExecPlaceVal) !== normalizeDedupKey(stateName) ? rawExecPlaceVal : '') ||
      derivedCity ||
      stateName ||
      'New Delhi';
    const execLocComma = formatPlaceAndState(execPlace, stateName, 'comma');
    const execLocParen = formatPlaceAndState(execPlace, stateName, 'paren');

    // 1. Formal Legal Title & Subline
    const headingTitle = isAffidavitDoc
      ? (/affidavit/i.test(rawDisplayTitle) ? rawDisplayTitle : `AFFIDAVIT — ${rawDisplayTitle}`)
      : isNocDoc
      ? (/no\s*objection|noc/i.test(rawDisplayTitle) ? rawDisplayTitle : `NO OBJECTION CERTIFICATE (${rawDisplayTitle})`)
      : rawDisplayTitle;

    list.push({
      id: 'title',
      estHeight: 70,
      node: (
        <div className="text-center pb-3">
          {isNocDoc && (
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-700 mb-1">
              TO WHOMSOEVER IT MAY CONCERN
            </div>
          )}
          <div className="inline-block border-y-2 border-slate-900 py-1 px-6">
            <h2 className="text-[17px] font-bold tracking-wider uppercase text-slate-950">
              {headingTitle}
            </h2>
          </div>
          <div className="text-[11px] text-slate-600 uppercase tracking-widest mt-1.5">
            {legalData.statutoryArticle ? `${legalData.statutoryArticle} • ` : ''}
            {stateName}
            {safeStampDutyVal > 0 ? ` • Non-Judicial Stamp Duty: ₹${safeStampDutyVal}/-` : ''}
            {stampDutyPaidBy ? ` (Paid by ${stampDutyPaidBy})` : ''}
          </div>
        </div>
      )
    });

    // 1B. Clean, Single non-duplicative Stamp & Execution Particulars Bar (Standard A4 only — never prints duplicate rows onto physical e-Stamp scan)
    const stampDutySummaryText = [
      safeStampDutyVal > 0 ? `₹${safeStampDutyVal}/-` : '',
      stampDutyPaidBy ? `Paid by ${stampDutyPaidBy}` : '',
      stampPaperMode,
      stampData?.uin ? `UIN: ${stampData.uin}` : ''
    ]
      .filter(Boolean)
      .join(' • ');

    if (!isOverlayActive && (stampDutySummaryText || stampData?.uin)) {
      const secondPartySummary = party2
        ? `${party2.fullName} (${roleLabels.party2Short})`
        : isNocDoc && nocRecipientName
        ? `${nocRecipientName} (Permitted Applicant)`
        : '';

      list.push({
        id: 'stamp_summary_table',
        estHeight: (secondPartySummary ? 92 : 72) + (stampDutySummaryText ? 22 : 0),
        node: (
          <div className="pb-3 legal-keep-together">
            <table className="w-full border-collapse border border-slate-400 text-[12.5px]">
              <tbody>
                <tr className="border-b border-slate-300">
                  <td className="w-44 bg-slate-50 font-bold text-slate-800 px-2.5 py-1 border-r border-slate-300">
                    {isAffidavitDoc ? 'Purchased By / Deponent' : isNocDoc ? 'Purchased By / Issuer' : 'Purchased By / First Party'}
                  </td>
                  <td className="px-2.5 py-1 text-slate-900 font-semibold">
                    {party1.fullName}
                  </td>
                </tr>
                <tr className={secondPartySummary || stampDutySummaryText ? 'border-b border-slate-300' : ''}>
                  <td className="bg-slate-50 font-bold text-slate-800 px-2.5 py-1 border-r border-slate-300">
                    Description of Document
                  </td>
                  <td className="px-2.5 py-1 text-slate-900">
                    {headingTitle}{legalData.statutoryArticle ? ` (${legalData.statutoryArticle})` : ''}
                  </td>
                </tr>
                {secondPartySummary && (
                  <tr className={stampDutySummaryText ? 'border-b border-slate-300' : ''}>
                    <td className="bg-slate-50 font-bold text-slate-800 px-2.5 py-1 border-r border-slate-300">
                      Second Party
                    </td>
                    <td className="px-2.5 py-1 text-slate-900">
                      {secondPartySummary}
                    </td>
                  </tr>
                )}
                {stampDutySummaryText && (
                  <tr>
                    <td className="bg-slate-50 font-bold text-slate-800 px-2.5 py-1 border-r border-slate-300">
                      Stamp Duty &amp; Paid By
                    </td>
                    <td className="px-2.5 py-1 text-slate-900">
                      {stampDutySummaryText}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )
      });
    }

    // 2. Preamble / Party Identification — Strict Category Branching
    if (isAffidavitDoc) {
      const deponentIntro = cleanLegalProseText(
        pickVal(effectivePreambleText) ||
          `I, ${party1.fullName}${party1.entityType ? ` (${party1.entityType})` : ''}${party1.relativeName ? `, ${party1.relationshipType} ${party1.relativeName}` : ''}${party1.age ? `, ${formatAgeOrDobSegment(party1.age)}` : ''}${party1.pan ? `, bearing PAN ${party1.pan}` : ''}${party1.aadhaar ? `, Aadhaar No. ${party1.aadhaar.length <= 4 ? `XXXX-XXXX-${party1.aadhaar}` : party1.aadhaar}` : ''}${party1.address ? `, residing at ${party1.address}${party1.pincode && !party1.address.includes(party1.pincode) ? ` - ${party1.pincode}` : ''}` : ''}${party1.phone ? ` (Mob: ${party1.phone})` : ''}${party1.email ? ` (Email: ${party1.email})` : ''}, do hereby solemnly affirm and declare on oath as under:`
      );

      list.push({
        id: 'affidavit_deponent_intro',
        estHeight: Math.max(70, Math.ceil(deponentIntro.length / 78) * 20 + 20),
        node: (
          <p className="text-justify pb-3">
            {deponentIntro}
          </p>
        )
      });
    } else if (isNocDoc) {
      const nocIntro = cleanLegalProseText(
        pickVal(effectivePreambleText) ||
          `I, ${party1.fullName}${party1.entityType ? ` (${party1.entityType})` : ''}${party1.relativeName ? `, ${party1.relationshipType} ${party1.relativeName}` : ''}${party1.age ? `, ${formatAgeOrDobSegment(party1.age)}` : ''}${party1.pan ? `, holding PAN ${party1.pan}` : ''}${party1.address ? `, owner / authorized signatory residing at ${party1.address}${party1.pincode && !party1.address.includes(party1.pincode) ? ` - ${party1.pincode}` : ''}` : ''}${party1.phone ? ` (Mob: ${party1.phone})` : ''}, do hereby issue this No Objection Certificate at ${execLocComma} on this ${execDate}${nocRecipientName ? ` in favour of ${nocRecipientName}` : ''}${prop?.fullAddress ? ` in respect of premises situated at ${prop.fullAddress}` : ''}, and confirm as follows:`
      );

      list.push({
        id: 'noc_issuer_intro',
        estHeight: Math.max(70, Math.ceil(nocIntro.length / 78) * 20 + 20),
        node: (
          <p className="text-justify pb-3">
            {nocIntro}
          </p>
        )
      });
    } else if (isUnilateralDoc) {
      const declIntro = cleanLegalProseText(
        pickVal(effectivePreambleText) ||
          `I, ${party1.fullName}${party1.entityType ? ` (${party1.entityType})` : ''}${party1.relativeName ? `, ${party1.relationshipType} ${party1.relativeName}` : ''}${party1.age ? `, ${formatAgeOrDobSegment(party1.age)}` : ''}${party1.pan ? `, PAN: ${party1.pan}` : ''}${party1.address ? `, residing at ${party1.address}${party1.pincode && !party1.address.includes(party1.pincode) ? ` - ${party1.pincode}` : ''}` : ''}${party1.phone ? `, Mobile: ${party1.phone}` : ''}${party1.email ? `, Email: ${party1.email}` : ''}, do hereby execute and declare this ${headingTitle} at ${execLocComma} on this ${execDate} as follows:`
      );

      list.push({
        id: 'declaration_intro',
        estHeight: Math.max(66, Math.ceil(declIntro.length / 78) * 20 + 20),
        node: (
          <p className="text-justify pb-3">
            {declIntro}
          </p>
        )
      });
    } else {
      // Bilateral Agreement Header & BETWEEN / AND
      list.push({
        id: 'preamble',
        estHeight: 62,
        node: (
          <p className="text-justify pb-2.5">
            {effectivePreambleText ? (
              effectivePreambleText
            ) : (
              <>
                <strong>THIS {headingTitle.toUpperCase()}</strong> is made and executed at <strong>{execLocParen}</strong> on this <strong>{execDate}</strong>
                {prop && leaseCommencementDate && leaseCommencementDate !== execDate ? <> (with tenancy effective from <strong>{leaseCommencementDate}</strong>{leaseTenure ? <> for a tenure of <strong>{leaseTenure}</strong></> : null})</> : null}
                {safeStampDutyVal > 0 ? <> (Non-Judicial Stamp Duty: <strong>₹{safeStampDutyVal}/-</strong>{stampDutyPaidBy ? `, paid by ${stampDutyPaidBy}` : ''})</> : null}
                {party2 ? ', BETWEEN:' : ':'}
              </>
            )}
          </p>
        )
      });

      list.push({
        id: 'party1',
        estHeight: 88,
        node: (
          <div className="pl-3.5 border-l-2 border-slate-500 py-0.5 mb-2.5 text-justify">
            <p>
              <strong>{party1.fullName}</strong>
              {party1.entityType && <> ({party1.entityType})</>}
              {party1.gstin && <>, GSTIN: <strong>{party1.gstin}</strong></>}
              {party1.cin && <>, CIN: <strong>{party1.cin}</strong></>}
              {party1.relativeName && <>, {party1.relationshipType} {party1.relativeName}</>}
              {party1.age && <>, {formatAgeOrDobSegment(party1.age)}</>}
              {party1.pan && <>, bearing PAN: <strong>{party1.pan}</strong></>}
              {party1.aadhaar && <>, Aadhaar No.: <strong>{party1.aadhaar.length <= 4 ? `XXXX-XXXX-${party1.aadhaar}` : party1.aadhaar}</strong></>}
              {party1.phone && <>, Mobile: <strong>{party1.phone}</strong></>}
              {party1.email && <>, Email: <strong>{party1.email}</strong></>}
              {party1.address ? <>, residing at <em>{party1.address}{party1.pincode && !party1.address.includes(party1.pincode) ? ` — PIN: ${party1.pincode}` : ''}</em></> : null}
              {party1.authorizedSignatory && (
                <>, represented by its Authorized Signatory <strong>{party1.authorizedSignatory}</strong>{party1.designation ? <> ({party1.designation})</> : null}</>
              )}
              {(party1.signedByPoa || party1.poaHolderName) && (
                <>, acting through Power of Attorney Holder: <strong>{party1.poaHolderName || 'Authorized POA Holder'}</strong></>
              )}
              {party1.propertyOwnershipProofType && (
                <>, Ownership Proof: <strong>{party1.propertyOwnershipProofType}</strong></>
              )}{' '}
              (hereinafter referred to as the <strong>&quot;{roleLabels.party1Full}&quot;</strong>, which expression shall unless repugnant to the context include their legal heirs, executors, administrators, and assigns){party2 ? ';' : '.'}
            </p>
          </div>
        )
      });

      if (party2) {
        list.push({
          id: 'party2',
          estHeight: 94,
          node: (
            <div className="space-y-1.5 mb-3">
              <div className="text-center font-bold tracking-widest text-xs uppercase text-slate-700">
                AND
              </div>
              <div className="pl-3.5 border-l-2 border-slate-500 py-0.5 text-justify">
                <p>
                  <strong>{party2.fullName}</strong>
                  {party2.entityType && <> ({party2.entityType})</>}
                  {party2.gstin && <>, GSTIN: <strong>{party2.gstin}</strong></>}
                  {party2.cin && <>, CIN: <strong>{party2.cin}</strong></>}
                  {party2.relativeName && <>, {party2.relationshipType} {party2.relativeName}</>}
                  {party2.age && <>, {formatAgeOrDobSegment(party2.age)}</>}
                  {party2.pan && <>, bearing PAN: <strong>{party2.pan}</strong></>}
                  {party2.aadhaar && <>, Aadhaar No.: <strong>{party2.aadhaar.length <= 4 ? `XXXX-XXXX-${party2.aadhaar}` : party2.aadhaar}</strong></>}
                  {party2.phone && <>, Mobile: <strong>{party2.phone}</strong></>}
                  {party2.email && <>, Email: <strong>{party2.email}</strong></>}
                  {party2.address ? <>, residing at <em>{party2.address}{party2.pincode && !party2.address.includes(party2.pincode) ? ` — PIN: ${party2.pincode}` : ''}</em></> : null}
                  {party2.authorizedSignatory && (
                    <>, represented by its Authorized Signatory <strong>{party2.authorizedSignatory}</strong>{party2.designation ? <> ({party2.designation})</> : null}</>
                  )}
                  {formattedOccupants ? <>, Permitted Occupants: <strong>{formattedOccupants}</strong></> : null}{' '}
                  (hereinafter referred to as the <strong>&quot;{roleLabels.party2Full}&quot;</strong>, which expression shall include their permitted successors and assigns).
                </p>
              </div>
            </div>
          )
        });
      }
    }

    // 3. Recitals (Agreement WHEREAS or AI Recital)
    if (prop && !isAffidavitDoc && !isNocDoc) {
      list.push({
        id: 'recitals_header',
        estHeight: 24,
        node: (
          <h4 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-1">
            RECITALS (WHEREAS):
          </h4>
        )
      });
      list.push({
        id: 'recital_a',
        estHeight: 44,
        node: (
          <p className="text-justify pb-1">
            A. The First Party is the lawful owner{party1.propertyOwnershipProofType ? ` (evidenced by ${party1.propertyOwnershipProofType})` : ''} and in peaceful possession of the premises situated at <strong>{prop.fullAddress || 'the scheduled premises'}</strong>{prop.premisesType || documentCategoryStr ? ` (${prop.premisesType || documentCategoryStr})` : ''}.
          </p>
        )
      });
      list.push({
        id: 'recital_b',
        estHeight: 44,
        node: (
          <p className="text-justify pb-2.5">
            B. The Second Party has agreed to take the said premises on {/license/i.test(roleLabels.party2Short) ? 'leave and license' : 'lease/tenancy'}{purposeOfTenancy ? ` for ${purposeOfTenancy}` : ''}{leaseCommencementDate ? `, commencing from ${leaseCommencementDate}` : ''}{leaseEndDate ? ` until ${leaseEndDate}` : ''}{leaseTenure ? ` (tenure: ${leaseTenure})` : ''}, on the rent, deposit, and covenants recorded hereinafter.
          </p>
        )
      });
    } else if (legalData.recital && safeStr(legalData.recital).trim() && !isAffidavitDoc) {
      const cleanedRecital = normalizeDatesInProse(cleanLegalProseText(safeStr(legalData.recital)));
      if (cleanedRecital) {
        if (!isUnilateralDoc && !isNocDoc) {
          list.push({
            id: 'recitals_header',
            estHeight: 24,
            node: (
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-900 pb-1">
                RECITALS (WHEREAS):
              </h4>
            )
          });
        }
        list.push({
          id: 'recital_ai',
          estHeight: Math.max(46, Math.ceil(cleanedRecital.length / 80) * 20 + 18),
          node: (
            <p className="text-justify pb-2.5 whitespace-pre-line">
              {cleanedRecital}
            </p>
          )
        });
      }
    }

    // 4. Clean Bordered Schedule / Particulars Table (for Gadgets, Vehicles, Property, Name Change, etc.)
    const leaseScheduleRows: ParticularsRow[] = [];
    if (prop) {
      if (prop.fullAddress) leaseScheduleRows.push({ label: 'Scheduled Premises', value: prop.fullAddress });
      if (prop.monthlyRentOrConsideration) leaseScheduleRows.push({ label: 'Monthly Rent / Consideration', value: `₹${prop.monthlyRentOrConsideration}/-` });
      if (prop.securityDeposit) leaseScheduleRows.push({ label: 'Security Deposit', value: `₹${prop.securityDeposit}/-` });
      if (leaseTenure) leaseScheduleRows.push({ label: 'Tenure / Duration', value: leaseTenure });
      if (leaseCommencementDate) leaseScheduleRows.push({ label: 'Commencement Date', value: leaseCommencementDate });
      if (leaseEndDate) leaseScheduleRows.push({ label: 'Expiry Date', value: leaseEndDate });
      if (maintenanceCharges) leaseScheduleRows.push({ label: 'Maintenance Charges', value: maintenanceCharges });
      if (prop.lockInPeriodMonths) leaseScheduleRows.push({ label: 'Lock-In Period', value: `${prop.lockInPeriodMonths} Months` });
      if (prop.noticePeriodDays) leaseScheduleRows.push({ label: 'Notice Period', value: `${prop.noticePeriodDays} Days` });
      if (prop.utilityChargesBorneBy) leaseScheduleRows.push({ label: 'Utilities Borne By', value: prop.utilityChargesBorneBy });
    }

    const combinedTableRows = [...leaseScheduleRows];
    const seenTableNorm = new Set(combinedTableRows.map((r) => normalizeDedupKey(r.label)));
    particularsRows.forEach((r) => {
      const nl = normalizeDedupKey(r.label);
      if (!seenTableNorm.has(nl)) {
        seenTableNorm.add(nl);
        combinedTableRows.push(r);
      }
    });

    if (combinedTableRows.length > 0) {
      const CHUNK_SIZE = 18;
      const isDenseTable = combinedTableRows.length > 6;
      for (let start = 0; start < combinedTableRows.length; start += CHUNK_SIZE) {
        const chunkRows = combinedTableRows.slice(start, start + CHUNK_SIZE);
        const chunkIdx = Math.floor(start / CHUNK_SIZE);
        list.push({
          id: `particulars_table_${chunkIdx}`,
          estHeight: 34 + chunkRows.length * (isDenseTable ? 23 : 26),
          node: (
            <div className="pb-3 legal-keep-together">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                {chunkIdx === 0
                  ? prop
                    ? 'Schedule of Premises & Commercial Particulars'
                    : 'Schedule of Material Particulars'
                  : 'Schedule Particulars (Continued)'}
              </div>
              <table className={`w-full border-collapse border border-slate-500 ${isDenseTable ? 'text-[12px]' : 'text-[12.5px]'}`}>
                <tbody>
                  {chunkRows.map((row, idx) => (
                    <tr key={idx} className={idx < chunkRows.length - 1 ? 'border-b border-slate-300' : ''}>
                      <td className={`w-48 bg-slate-50 font-bold text-slate-800 px-2.5 ${isDenseTable ? 'py-0.5' : 'py-1'} border-r border-slate-400 align-top`}>
                        {row.label}
                      </td>
                      <td className={`px-2.5 ${isDenseTable ? 'py-0.5' : 'py-1'} text-slate-900 align-top`}>
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        });
      }
    }

    // 5. Operative Heading
    const defaultOperativeHeading = isAffidavitDoc
      ? 'STATEMENT ON OATH:'
      : isNocDoc
      ? 'CONDITIONS & CONFIRMATION OF NO OBJECTION:'
      : isDeclarationDoc
      ? 'DECLARATION & UNDERTAKINGS:'
      : 'NOW THIS AGREEMENT WITNESSETH AS UNDER:';

    list.push({
      id: 'operative_header',
      estHeight: 32,
      node: (
        <h4 className="font-bold text-xs uppercase tracking-wider text-slate-900 mb-2 border-b border-slate-400 pb-1">
          {cleanLegalProseText(safeStr(legalData.operativeHeading)) || defaultOperativeHeading}
        </h4>
      )
    });

    // 6. Formal Numbered Clauses / Statements (strictly deduplicated, single clean numbering, typos polished)
    clauses.forEach((clause, index) => {
      const cleanClauseTitle = polishUserSubmittedProse(
        String(clause.title || '').replace(/^(?:\s*(?:clause|covenant|affirmation|para(?:graph)?)?\s*\d+\s*[.):\-–—]+\s*)+/i, '').trim()
      );
      const segments = splitLongClauseText(polishUserSubmittedProse(clause.body || ''));
      segments.forEach((seg, segIdx) => {
        const cleanSeg = segIdx === 0
          ? seg.replace(/^(?:\s*(?:clause|covenant|affirmation|para(?:graph)?)?\s*\d+\s*[.):\-–—]+\s*)+/i, '').trim()
          : seg;
        list.push({
          id: `clause-${clause.id || index}-seg-${segIdx}`,
          estHeight: Math.max(38, Math.ceil(cleanSeg.length / 78) * 21 + 16),
          node: (
            <div className="pb-2.5 text-justify legal-keep-together">
              {segIdx === 0 && (
                <span className="font-bold">
                  {index + 1}. {cleanClauseTitle && !/^clause\s*\d+$/i.test(cleanClauseTitle) ? `${cleanClauseTitle}: ` : ''}
                </span>
              )}
              <span>{cleanSeg}</span>
            </div>
          )
        });
      });
    });

    // 7. Mandatory VERIFICATION Block (Strictly synced to final clauses.length)
    const verClauseText = syncVerificationClauseCount(
      !hasBoilerplateClauses ? safeStr(legalData.verificationClause) : '',
      clauses.length,
      docCategory,
      nestedCtx.verificationPlace || execPlace,
      stateName,
      nestedCtx.verificationDate || execDate
    );
    if (verClauseText && (isAffidavitDoc || isDeclarationDoc)) {
      list.push({
        id: 'verification_clause',
        estHeight: Math.max(52, Math.ceil(verClauseText.length / 78) * 20 + 20),
        node: (
          <div className="pt-2 pb-2.5 text-justify legal-keep-together">
            <p className="font-normal">{verClauseText}</p>
          </div>
        )
      });
    }

    // 8. Closing Statement (never repeats Verification location & date on Affidavits)
    const hasBilateralSig = Boolean(party2 || isBilateralAgreementCategory);
    const defaultClosing = isAffidavitDoc
      ? 'Solemnly affirmed and signed by the Deponent.'
      : isNocDoc
      ? `Issued and signed by the Owner / Issuer at ${execLocComma} on this ${execDate}.`
      : witnesses.length > 0 && hasBilateralSig
      ? `IN WITNESS WHEREOF, the First Party (${roleLabels.party1Short}) and the Second Party (${roleLabels.party2Short}) have set their respective hands hereunto at ${execLocComma} on this ${execDate} in the presence of the witnesses named below.`
      : hasBilateralSig
      ? `IN WITNESS WHEREOF, the First Party (${roleLabels.party1Short}) and the Second Party (${roleLabels.party2Short}) have executed and signed this Agreement at ${execLocComma} on this ${execDate}.`
      : `IN WITNESS WHEREOF, the Declarant has executed and signed this instrument at ${execLocComma} on this ${execDate}.`;

    const rawClosing = cleanLegalProseText(pickVal(legalData.closingStatement));
    let effectiveClosing =
      isAffidavitDoc && (!rawClosing || /\bon\s+(?:this\s+)?\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/i.test(rawClosing) || /\bat\s+/i.test(rawClosing))
        ? 'Solemnly affirmed and signed by the Deponent.'
        : rawClosing || defaultClosing;
    if (witnesses.length === 0) {
      effectiveClosing = effectiveClosing
        .replace(/,?\s*in\s+the\s+presence\s+of\s+the\s+(?:following\s+)?witnesses(?:\s*named\s*below)?/gi, '')
        .replace(/\s+,/g, ',')
        .replace(/\s+\./g, '.')
        .trim();
    }
    const closingStatement = normalizeDatesInProse(effectiveClosing);

    list.push({
      id: 'closing_statement',
      estHeight: 46,
      node: (
        <p className="text-justify pt-2 pb-3 font-medium">
          {closingStatement}
        </p>
      )
    });

    // 9. Signature Block (Bilateral Agreements ALWAYS show First Party + Second Party vs Unilateral Affidavit / NOC / Declaration)
    list.push({
      id: 'party_signatures',
      estHeight: 88,
      node: hasBilateralSig ? (
        <div className="pt-6 pb-3 grid grid-cols-2 gap-10 text-center legal-keep-together">
          <div className="border-t border-slate-800 pt-2">
            <div className="font-bold text-slate-950">{party1.fullName}</div>
            {party1.authorizedSignatory && (
              <div className="text-[10.5px] text-slate-700 font-medium">
                Auth. Signatory: {party1.authorizedSignatory}{party1.designation ? ` (${party1.designation})` : ''}
              </div>
            )}
            <div className="text-[11px] text-slate-600 uppercase font-semibold tracking-wide">
              {roleLabels.party1Full}
            </div>
            {order?.esignStatus?.party1Signed && (
              <div className="mt-1 text-[10px] text-emerald-700 font-mono flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Digitally Signed
              </div>
            )}
          </div>
          <div className="border-t border-slate-800 pt-2">
            <div className="font-bold text-slate-950">{party2?.fullName || roleLabels.party2Short}</div>
            {party2?.authorizedSignatory && (
              <div className="text-[10.5px] text-slate-700 font-medium">
                Auth. Signatory: {party2.authorizedSignatory}{party2.designation ? ` (${party2.designation})` : ''}
              </div>
            )}
            <div className="text-[11px] text-slate-600 uppercase font-semibold tracking-wide">
              {roleLabels.party2Full}
            </div>
            {order?.esignStatus?.party2Signed && (
              <div className="mt-1 text-[10px] text-emerald-700 font-mono flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Digitally Signed
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="pt-6 pb-3 flex justify-end legal-keep-together">
          <div className="w-64 text-center border-t border-slate-800 pt-2">
            <div className="font-bold text-slate-950">{party1.fullName}</div>
            {party1.authorizedSignatory && (
              <div className="text-[10.5px] text-slate-700 font-medium">
                Auth. Signatory: {party1.authorizedSignatory}{party1.designation ? ` (${party1.designation})` : ''}
              </div>
            )}
            <div className="text-[11px] text-slate-600 uppercase font-semibold tracking-wide">
              {roleLabels.party1Full}
            </div>
            {order?.esignStatus?.party1Signed && (
              <div className="mt-1 text-[10px] text-emerald-700 font-mono flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Digitally Signed
              </div>
            )}
          </div>
        </div>
      )
    });

    // 10. Witnesses Table — rendered for submitted witnesses OR bilateral Agreements
    if (witnesses.length > 0) {
      const hasAnyWitnessDetail = witnesses.some((w) => Boolean(w.fatherName || w.address || w.phone || w.email || w.profession));
      const allBlankSlots = witnesses.every((w) => w.isBlankSlot);
      list.push({
        id: 'witnesses_signatures',
        estHeight: 46 + witnesses.length * (allBlankSlots ? 40 : 38),
        node: (
          <div className="pt-2 legal-keep-together">
            <div className="font-bold text-xs uppercase tracking-wider text-slate-800 mb-1.5">
              Witnesses:
            </div>
            <table className="w-full border-collapse border border-slate-400 text-[12px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-400 text-left">
                  <th className="px-2.5 py-1 border-r border-slate-300 w-10">#</th>
                  <th className="px-2.5 py-1 border-r border-slate-300">
                    {allBlankSlots ? 'Witness Name & Address' : 'Witness Name'}
                  </th>
                  {hasAnyWitnessDetail && (
                    <th className="px-2.5 py-1 border-r border-slate-300">Particulars / Contact</th>
                  )}
                  <th className="px-2.5 py-1 w-36">Signature</th>
                </tr>
              </thead>
              <tbody>
                {witnesses.map((w, idx) => (
                  <tr key={idx} className={idx < witnesses.length - 1 ? 'border-b border-slate-300' : ''}>
                    <td className="px-2.5 py-2 border-r border-slate-300 font-bold align-top">{idx + 1}.</td>
                    <td className="px-2.5 py-2 border-r border-slate-300 font-semibold align-top">
                      {w.isBlankSlot ? (
                        <div className="text-slate-600 font-medium text-[11px] pb-3">{w.name}:</div>
                      ) : (
                        <div>
                          <div>{w.name}</div>
                          {w.fatherName && <div className="text-[11px] font-normal text-slate-600">S/o / D/o / W/o: {w.fatherName}</div>}
                        </div>
                      )}
                    </td>
                    {hasAnyWitnessDetail && (
                      <td className="px-2.5 py-2 border-r border-slate-300 text-slate-700 align-top">
                        {[
                          w.address,
                          w.phone ? `Tel: ${w.phone}` : '',
                          w.email ? `Email: ${w.email}` : '',
                          w.profession ? `Profession: ${w.profession}` : ''
                        ].filter(Boolean).join(' • ')}
                      </td>
                    )}
                    <td className="px-2.5 py-2 align-bottom">&nbsp;</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      });
    }

    return list;
  }, [
    order, legalData, effectivePreambleText, party1, party2, prop, clauses, witnesses, particularsRows,
    nestedCtx, formattedOccupants, stampPaperMode, stampDutyPaidBy, stampData?.uin,
    leaseCommencementDate, leaseEndDate, leaseTenure, maintenanceCharges,
    purposeOfTenancy, documentCategoryStr, rawDisplayTitle, safeStampDutyVal,
    isAffidavitDoc, isNocDoc, isDeclarationDoc, isUnilateralDoc, isBilateralAgreementCategory, isOverlayActive,
    roleLabels, nocRecipientName, isGeminiFormatted, formattedDoc, stampData?.verified, stampData?.uin
  ]);

  const displayDocTitle = isGeminiFormatted && formattedDoc ? formattedDoc.header.documentTitle : safeFormName;
  const displayDocCategory = isGeminiFormatted && formattedDoc ? formattedDoc.header.documentCategory : docCategory;
  const displayStampDuty = isGeminiFormatted && formattedDoc ? formattedDoc.header.stampDutyAmount : safeStampDutyVal;

  // Dual-width height bucket pagination (Page 1 measured at page1ContentWidthPx, Page 2+ at A4_CONTENT_WIDTH_PX)
  const computeDualWidthPageBuckets = (
    page1Heights: number[],
    contHeights: number[],
    firstPageLimit: number
  ): number[][] => {
    const computedPages: number[][] = [];
    let currentPage: number[] = [];
    let currentHeight = 0;

    for (let i = 0; i < page1Heights.length; i++) {
      const isFirst = computedPages.length === 0;
      const limit = isFirst ? firstPageLimit : STANDARD_USABLE_HEIGHT_PX;
      const h = isFirst ? page1Heights[i] : contHeights[i];

      if (currentPage.length > 0 && currentHeight + h > limit) {
        computedPages.push(currentPage);
        currentPage = [i];
        currentHeight = contHeights[i];
      } else {
        currentPage.push(i);
        currentHeight += h;
      }
    }
    if (currentPage.length > 0) {
      computedPages.push(currentPage);
    }
    return computedPages.length > 0 ? computedPages : [page1Heights.map((_, i) => i)];
  };

  const measurePage1Refs = useRef<Array<HTMLDivElement | null>>([]);
  const measureContRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [pages, setPages] = useState<number[][]>(() =>
    computeDualWidthPageBuckets(
      blocks.map((b) => b.estHeight),
      blocks.map((b) => b.estHeight),
      page1CapacityPx
    )
  );

  useLayoutEffect(() => {
    measurePage1Refs.current.length = blocks.length;
    measureContRefs.current.length = blocks.length;

    const heightsP1 = blocks.map((b, i) => {
      const el = measurePage1Refs.current[i];
      if (!el) return b.estHeight;
      const rectH = el.getBoundingClientRect().height;
      const offsetH = el.offsetHeight;
      return rectH > 4 ? rectH : (offsetH > 4 ? offsetH : b.estHeight);
    });

    const heightsCont = blocks.map((b, i) => {
      const el = measureContRefs.current[i];
      if (!el) return b.estHeight;
      const rectH = el.getBoundingClientRect().height;
      const offsetH = el.offsetHeight;
      return rectH > 4 ? rectH : (offsetH > 4 ? offsetH : b.estHeight);
    });

    setPages(computeDualWidthPageBuckets(heightsP1, heightsCont, page1CapacityPx));
  }, [blocks, page1CapacityPx, page1ContentWidthPx]);

  const safePages = useMemo(() => {
    const valid = pages
      .map((indices) => indices.filter((idx) => idx >= 0 && idx < blocks.length))
      .filter((indices) => indices.length > 0);
    return valid.length > 0 ? valid : [blocks.map((_, i) => i)];
  }, [pages, blocks]);

  const handlePrint = () => {
    window.print();
  };

  const handleCopyText = () => {
    const docElement = document.getElementById('printable-legal-document');
    if (docElement) {
      navigator.clipboard.writeText(docElement.innerText);
    }
  };

  const isStampPdf = uploadedStampImage.toLowerCase().includes('application/pdf') || uploadedStampImage.toLowerCase().endsWith('.pdf');

  if (showEStampOverlay && !hasUploadedStamp && !useSampleEStamp) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-amber-300 p-10 text-center max-w-2xl mx-auto space-y-3">
        <Stamp className="w-10 h-10 text-amber-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">No Uploaded e-Stamp Paper</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          No e-Stamp paper has been uploaded for this order yet. Upload the e-Stamp paper in the Upload tab to generate the overlaid A4 format.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Action Ribbon (No-Print) */}
      {!hideRibbon && (
        <div className="no-print bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <Stamp className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>{safeFormName}</span>
                {stampData?.verified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                    <CheckCircle className="w-3 h-3" /> e-Stamp Attached
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                    e-Stamp Pending
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500">
                Category: <span className="uppercase font-semibold">{docCategory}</span> • Stamp Duty: ₹{safeStampDutyVal} • State: {safeStr(legalData.state, 'Delhi')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!stampData && onUploadStampRequest && (
              <button
                onClick={onUploadStampRequest}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-xs transition-colors cursor-pointer"
              >
                Attach e-Stamp
              </button>
            )}

            {onEditRequest && (
              <button
                onClick={onEditRequest}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-gray-200 transition-colors cursor-pointer"
              >
                Edit Fields
              </button>
            )}

            <button
              onClick={handleCopyText}
              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-gray-200 transition-colors cursor-pointer"
              title="Copy Legal Text"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all active:scale-95 print-keep cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print A4 Document
            </button>
          </div>
        </div>
      )}

      {/* Multi-Page Summary Bar (No-Print) */}
      <div className="no-print max-w-[794px] mx-auto bg-white rounded-xl border border-gray-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <Layers className="w-4 h-4 text-blue-600" />
          <span>
            Total A4 Pages: <strong className="text-blue-700">{safePages.length}</strong>{' '}
            ({safePages.length === 1 ? '1 Sheet' : `${safePages.length} Sheets`})
          </span>
          <span className="text-[11px] font-bold uppercase text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
            {displayDocCategory} Format
          </span>
          {isGeminiFormatted && formattedDoc && (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              <Sparkles className="w-3 h-3" />
              Approved by AI
            </span>
          )}
        </div>
        {isOverlayActive ? (
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
            {hasUploadedStamp ? 'e-Stamp Paper Overlaid' : 'Complete St. Paper (Testing Preview)'} •{' '}
            {safePages.length > 1 ? `Pages 2–${safePages.length}: Continuation A4` : 'Fits on Page 1'}
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-slate-500">
            Standard A4 Multi-Page Format (210mm × 297mm)
          </span>
        )}
      </div>

      {/* Hidden Measurement Containers (Page 1 width vs Continuation Page width) */}
      <div
        aria-hidden="true"
        className="font-legal text-slate-900 leading-[1.55] text-[14.5px]"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: `${page1ContentWidthPx}px`,
          visibility: 'hidden',
          pointerEvents: 'none'
        }}
      >
        {blocks.map((block, idx) => (
          <div
            key={`m1-${block.id}`}
            ref={(el) => {
              measurePage1Refs.current[idx] = el;
            }}
          >
            {block.node}
          </div>
        ))}
      </div>

      <div
        aria-hidden="true"
        className="font-legal text-slate-900 leading-[1.55] text-[14.5px]"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: `${A4_CONTENT_WIDTH_PX}px`,
          visibility: 'hidden',
          pointerEvents: 'none'
        }}
      >
        {blocks.map((block, idx) => (
          <div
            key={`mc-${block.id}`}
            ref={(el) => {
              measureContRefs.current[idx] = el;
            }}
          >
            {block.node}
          </div>
        ))}
      </div>

      {/* Rendered Multi-Page A4 Sheets Container */}
      <div ref={containerRef} id="printable-legal-document" className="print-only-container space-y-6">
        {safePages.map((blockIndices, pageIdx) => {
          const isFirstPage = pageIdx === 0;
          const isOverlaidPage1 = isFirstPage && isOverlayActive;

          return (
            <div
              key={pageIdx}
              style={{
                width: `${Math.round(A4_WIDTH_PX * scale)}px`,
                height: `${Math.round(A4_HEIGHT_PX * scale)}px`
              }}
              className="a4-sheet-wrapper mx-auto"
            >
              <div
                style={{
                  width: `${A4_WIDTH_PX}px`,
                  height: `${A4_HEIGHT_PX}px`,
                  transform: scale < 1 ? `scale(${scale})` : undefined,
                  transformOrigin: 'top left'
                }}
                className="a4-sheet-page relative bg-white border border-gray-300 shadow-lg overflow-hidden font-legal text-slate-950 leading-[1.55] text-[14.5px]"
              >
                {/* Page 1 e-Stamp Background Layer (strictly at z-0 below overlay text) */}
                {isOverlaidPage1 && (
                  <>
                    {!hasUploadedStamp && isSampleEStamp ? (
                      <IndianNonJudicialStampBackdrop
                        certificateNo={sampleCertNo}
                        issuedDate={formatDateDDMMYYYY(legalData.executionDate) || normalizeDatesInProse(safeStr(legalData.executionDate)) || getTodayDDMMYYYY()}
                        accountReference={`SUB_BK-${sampleStateCode}-${sampleCityUpper}-01`}
                        uniqueDocReference={`SUBIN-${sampleStateCode}${sampleStateCode}852096${sampleIdTail}T`}
                        purchasedBy={party1.fullName}
                        description={`${rawDisplayTitle}${legalData.statutoryArticle ? ` (${legalData.statutoryArticle})` : ''}`}
                        propertyDescription={pickVal(prop?.fullAddress, purposeOfTenancy, documentCategoryStr)}
                        considerationPrice={pickVal(
                          prop?.monthlyRentOrConsideration ? `₹${prop.monthlyRentOrConsideration}/-` : '',
                          raw.considerationAmount ? `₹${raw.considerationAmount}/-` : ''
                        )}
                        firstParty={isGeminiFormatted && formattedDoc ? (formattedDoc.partyBlocks[0]?.displayName || party1.fullName) : party1.fullName}
                        secondParty={isGeminiFormatted && formattedDoc ? (formattedDoc.partyBlocks[1]?.displayName || '') : pickVal(party2?.fullName, nocRecipientName)}
                        stampDutyPaidBy={isGeminiFormatted && formattedDoc ? (formattedDoc.header.stampDutyPaidBy || formattedDoc.partyBlocks[0]?.displayName || '') : (stampDutyPaidBy || party1.fullName)}
                        stampDutyAmount={displayStampDuty > 0 ? displayStampDuty : 0}
                        stateName={sampleStateName}
                      />
                    ) : isStampPdf ? (
                      <div
                        className="absolute top-0 left-0 right-0 z-0 bg-white overflow-hidden"
                        style={{ height: `${page1TopPx}px` }}
                      >
                        <object
                          data={uploadedStampImage}
                          type="application/pdf"
                          aria-label="Uploaded e-Stamp PDF"
                          className="w-full h-full border-0 pointer-events-none"
                        >
                          <div className="w-full h-full flex flex-col justify-between p-8 border-b-2 border-slate-300 bg-slate-50/90">
                            <div className="text-center border-b border-slate-300 pb-3">
                              <div className="text-xs font-sans font-bold uppercase tracking-widest text-emerald-700">
                                Uploaded Official e-Stamp PDF Certificate
                              </div>
                              <div className="text-sm font-black text-slate-900 mt-1">
                                UIN: {safeStr(stampData?.uin, 'ATTACHED')} • ₹{Number(stampData?.stampDutyAmount ?? safeStampDutyVal)}/- ({safeStr(stampData?.state || legalData.state, 'Delhi')})
                              </div>
                            </div>
                            <div className="text-center text-[11px] font-sans text-slate-500">
                              Embedded PDF Certificate Header Zone (0% – {blankStartPercent}%)
                            </div>
                          </div>
                        </object>
                      </div>
                    ) : !stampImageFailed ? (
                      <img
                        src={uploadedStampImage}
                        alt="Uploaded Official e-Stamp Paper"
                        onError={() => setStampImageFailed(true)}
                        className="absolute inset-0 z-0 w-full h-full object-fill pointer-events-none select-none"
                      />
                    ) : (
                      <div
                        className="absolute top-0 left-0 right-0 z-0 flex flex-col justify-center items-center p-6 border-b border-emerald-200 bg-emerald-50/40"
                        style={{ height: `${Math.max(80, page1TopPx - 8)}px` }}
                      >
                        <div className="text-xs font-sans font-bold uppercase tracking-wider text-emerald-800">
                          Official e-Stamp Attached — UIN: {safeStr(stampData?.uin, 'ATTACHED')}
                        </div>
                        <div className="text-[11px] font-sans text-slate-600 mt-0.5">
                          Stamp Duty: ₹{Number(stampData?.stampDutyAmount ?? safeStampDutyVal)}/- • {safeStr(stampData?.state || legalData.state, 'Delhi')}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Continuation Header on Page 2+ */}
                {!isFirstPage && (
                  <div className="absolute top-4 left-[52px] right-[52px] z-20 flex items-center justify-between text-[10px] font-sans text-slate-500 border-b border-slate-200 pb-1">
                    <span>
                      {isOverlayActive && (stampData?.uin || isSampleEStamp)
                        ? `Continuation Sheet to e-Stamp ${stampData?.uin ? `UIN: ${safeStr(stampData.uin)}` : `(Sample: ${sampleCertNo})`}`
                        : `${displayDocTitle} — Continuation Sheet`}
                    </span>
                    <span className="font-semibold uppercase tracking-wide">{displayDocCategory}</span>
                  </div>
                )}

                {/* Agreement Content Layer (Bounded inside 4-sided Print Box on Page 1, always at z-20 above e-Stamp) */}
                <div
                  className="a4-sheet-content absolute z-20"
                  style={{
                    left: `${isOverlaidPage1 ? page1LeftPx : A4_SIDE_PADDING_PX}px`,
                    right: `${isOverlaidPage1 ? page1RightPx : A4_SIDE_PADDING_PX}px`,
                    top: `${isOverlaidPage1 ? page1TopPx : 50}px`,
                    bottom: `${isOverlaidPage1 ? Math.max(32, A4_HEIGHT_PX - page1BottomPx) : 44}px`,
                    overflow: 'hidden'
                  }}
                >
                  {blockIndices.map((idx) => {
                    const block = blocks[idx];
                    if (!block) return null;
                    return <React.Fragment key={block.id}>{block.node}</React.Fragment>;
                  })}
                </div>

                {/* Page Footer (Clean legal footer — never prints internal order_cot_har IDs inside official document) */}
                <div
                  className={`absolute left-[52px] right-[52px] z-30 flex items-center justify-between text-[10px] font-sans text-slate-500 ${
                    isOverlaidPage1 && isSampleEStamp ? 'bottom-1 text-[9px]' : 'bottom-3 border-t border-slate-200/80 pt-1'
                  }`}
                >
                  <span>{displayDocTitle}</span>
                  <span className="font-bold text-slate-700">
                    Page {pageIdx + 1} of {safePages.length}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const DocumentRenderer: React.FC<DocumentRendererProps> = (props) => {
  return (
    <DocumentErrorBoundary>
      <DocumentRendererInner {...props} />
    </DocumentErrorBoundary>
  );
};
