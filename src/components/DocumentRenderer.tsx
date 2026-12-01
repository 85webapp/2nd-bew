/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Production Multi-Page A4 Legal Document Rendering & e-Stamp Overlay Engine
 * - Wrapped in an outer ErrorBoundary so a white page crash is impossible.
 * - Strictly coerces every field/array/clause/witness so malformed Website A or Supabase data never throws.
 * - Splits large sections (property terms, long clauses, checkboxes, extra particulars) into granular atomic rows
 *   so documents paginate cleanly across however many A4 sheets (1..1000+) are needed without clipping.
 * - In e-Stamp Overlaid mode: places Page 1 content strictly inside [blankStartPercent%, blankEndPercent%]
 *   with explicit z-index layering above the e-Stamp background and flows remaining clauses onto continuation A4 sheets.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Order } from '../types';
import { LEGAL_TEMPLATES, STATUTORY_FORMAT_TEMPLATES } from '../utils/templates';
import { extractCompleteOrderInspection, extractNestedOrderContext, isValueEmpty } from '../utils/formFieldExtractor';
import { Printer, Download, CheckCircle, Shield, Stamp, FileText, Layers, ArrowLeft, AlertTriangle } from 'lucide-react';

interface DocumentRendererProps {
  order: Order;
  onEditRequest?: () => void;
  onUploadStampRequest?: () => void;
  hideRibbon?: boolean;
  showEStampOverlay?: boolean;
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

function normalizeDedupValue(val: any): string {
  const s = safeStr(val);
  if (!s) return '';
  return s
    .toLowerCase()
    .replace(/₹|rs\.?|inr|\/-/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

function splitLongClauseText(body: string, maxLen = 650): string[] {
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
  showEStampOverlay = false
}) => {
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
      stampDutyAmount: Number(existingLegal.stampDutyAmount ?? nestedCtx.stampDutyValue ?? order?.stampDutyValue ?? 0) || 0,
      state: safeStr(existingLegal.state || nestedCtx.state || order?.state || raw.state, 'Delhi'),
      executionDate: safeStr(existingLegal.executionDate || nestedCtx.executionDate || raw.executionDate, new Date().toISOString().split('T')[0]),
      executionPlace: safeStr(existingLegal.executionPlace || nestedCtx.executionPlace || raw.executionPlace || existingLegal.state || order?.state, 'New Delhi'),
      party1: safeObj(existingLegal.party1 || raw.party1),
      party2: existingLegal.party2 || raw.party2 ? safeObj(existingLegal.party2 || raw.party2) : undefined,
      propertyDetails: existingLegal.propertyDetails || raw.propertyDetails ? safeObj(existingLegal.propertyDetails || raw.propertyDetails) : undefined,
      affidavitDetails: existingLegal.affidavitDetails || raw.affidavitDetails ? safeObj(existingLegal.affidavitDetails || raw.affidavitDetails) : undefined,
      clauses: existingLegal.clauses ?? raw.clauses,
      witnesses: existingLegal.witnesses ?? raw.witnesses,
      statutoryArticle: existingLegal.statutoryArticle,
      instrumentStyle: existingLegal.instrumentStyle,
      preambleText: existingLegal.preambleText,
      recital: existingLegal.recital,
      operativeHeading: existingLegal.operativeHeading,
      verificationClause: existingLegal.verificationClause,
      closingStatement: existingLegal.closingStatement,
      includeSecondParty: existingLegal.includeSecondParty,
      includePropertySchedule: existingLegal.includePropertySchedule,
      includeWitnesses: existingLegal.includeWitnesses,
      aiFormatted: Boolean(existingLegal.aiFormatted)
    };
  }, [order, raw, nestedCtx]);

  const templateMeta = legalData.documentType ? LEGAL_TEMPLATES[legalData.documentType] : undefined;
  const formatTemplateMeta = STATUTORY_FORMAT_TEMPLATES.find(
    (f) => f.id === legalData.documentType || f.id === order?.formType
  );

  const pickVal = (...candidates: any[]): string => {
    for (const c of candidates) {
      const s = safeStr(c).trim();
      if (s !== '' && !/^(not provided|not filled|undefined|null|n\/a|na|-+|_+)$/i.test(s)) return s;
    }
    return '';
  };

  const party1Raw = safeObj(legalData.party1);
  const party1 = useMemo(
    () => ({
      ...party1Raw,
      fullName: pickVal(party1Raw.fullName, party1Raw.name, nestedCtx.party1.fullName, order?.clientName) || 'Deponent / Executant',
      relationshipType: pickVal(party1Raw.relationshipType, nestedCtx.party1.relationshipType) || 'S/o',
      relativeName: pickVal(party1Raw.relativeName, party1Raw.fatherName, party1Raw.fatherHusbandName, nestedCtx.party1.relativeName),
      age: pickVal(party1Raw.age, nestedCtx.party1.ageOrDob, nestedCtx.party1.age),
      pan: pickVal(party1Raw.pan, party1Raw.panNumber, nestedCtx.party1.pan),
      phone: pickVal(party1Raw.phone, party1Raw.mobile, nestedCtx.party1.phone, order?.clientPhone),
      email: pickVal(party1Raw.email, nestedCtx.party1.email, order?.clientEmail),
      address: pickVal(party1Raw.address, party1Raw.fullAddress, nestedCtx.party1.address, raw.address),
      entityType: pickVal(party1Raw.entityType, nestedCtx.party1.entityType),
      aadhaar: pickVal(party1Raw.aadhaar, party1Raw.aadhaarNumber, party1Raw.aadhaarLast4, nestedCtx.party1.aadhaar),
      pincode: pickVal(party1Raw.pincode, nestedCtx.party1.pincode),
      signedByPoa: Boolean(party1Raw.signedByPoa ?? nestedCtx.party1.signedByPoa),
      poaHolderName: pickVal(party1Raw.poaHolderName, nestedCtx.party1.poaHolderName),
      propertyOwnershipProofType: pickVal(party1Raw.propertyOwnershipProofType, nestedCtx.party1.propertyOwnershipProofType)
    }),
    [party1Raw, nestedCtx, order?.clientName, order?.clientPhone, order?.clientEmail, raw.address]
  );

  const shouldIncludeSecondParty =
    nestedCtx.hasRealParty2 && legalData.includeSecondParty !== false;

  const party2 = useMemo(() => {
    if (!shouldIncludeSecondParty) return undefined;
    const p2 = safeObj(legalData.party2);
    const fullName = pickVal(p2.fullName, p2.name, nestedCtx.party2?.fullName);
    const phone = pickVal(p2.phone, p2.mobile, nestedCtx.party2?.phone);
    const email = pickVal(p2.email, nestedCtx.party2?.email);
    const address = pickVal(p2.address, p2.fullAddress, nestedCtx.party2?.address);
    if (!fullName && !phone && !email && !address) return undefined;
    return {
      ...p2,
      fullName: fullName || 'Second Party',
      relationshipType: pickVal(p2.relationshipType, nestedCtx.party2?.relationshipType) || 'S/o',
      relativeName: pickVal(p2.relativeName, p2.fatherName, p2.fatherHusbandName, nestedCtx.party2?.relativeName),
      age: pickVal(p2.age, nestedCtx.party2?.ageOrDob, nestedCtx.party2?.age),
      pan: pickVal(p2.pan, p2.panNumber, nestedCtx.party2?.pan),
      phone,
      email,
      address,
      entityType: pickVal(p2.entityType, nestedCtx.party2?.entityType),
      aadhaar: pickVal(p2.aadhaar, p2.aadhaarNumber, p2.aadhaarLast4, nestedCtx.party2?.aadhaar),
      pincode: pickVal(p2.pincode, nestedCtx.party2?.pincode)
    };
  }, [shouldIncludeSecondParty, legalData.party2, nestedCtx.party2]);

  const rawProp = useMemo(() => safeObj(legalData.propertyDetails), [legalData.propertyDetails]);
  const hasRealPropValues = useMemo(
    () => Object.values(rawProp).some((v) => !isValueEmpty(v)),
    [rawProp]
  );
  const prop = useMemo(() => {
    if (!hasRealPropValues || legalData.includePropertySchedule === false) return undefined;
    return {
      ...rawProp,
      fullAddress: pickVal(rawProp.fullAddress, rawProp.propertyAddress, rawProp.address),
      premisesType: pickVal(rawProp.premisesType, rawProp.propertyType),
      monthlyRentOrConsideration: pickVal(rawProp.monthlyRentOrConsideration, rawProp.monthlyRent, rawProp.rentAmount),
      securityDeposit: pickVal(rawProp.securityDeposit, rawProp.depositAmount),
      agreementDurationMonths: pickVal(rawProp.agreementDurationMonths, rawProp.durationMonths),
      lockInPeriodMonths: pickVal(rawProp.lockInPeriodMonths, rawProp.lockInPeriod),
      noticePeriodDays: pickVal(rawProp.noticePeriodDays, rawProp.noticePeriod),
      utilityChargesBorneBy: pickVal(rawProp.utilityChargesBorneBy, rawProp.electricityWaterCharges)
    };
  }, [rawProp, hasRealPropValues, legalData.includePropertySchedule]);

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
      deponentName: pickVal(a.deponentName),
      reasonForAffidavit: pickVal(a.reasonForAffidavit),
      oldName: pickVal(a.oldName),
      newName: pickVal(a.newName),
      gapDuration: pickVal(a.gapDuration),
      educationalInstitution: pickVal(a.educationalInstitution),
      declarationStatements: statements
    };
  }, [legalData.affidavitDetails]);

  const titleAndTypeLower = `${safeStr(legalData.documentTitle)} ${safeStr(order?.formName)} ${safeStr(order?.formType)}`.toLowerCase();
  const isAffidavitDoc =
    legalData.instrumentStyle === 'affidavit' ||
    titleAndTypeLower.includes('affidavit') ||
    titleAndTypeLower.includes('sworn') ||
    Boolean(affidavit);
  const isNocOrDeclarationDoc =
    legalData.instrumentStyle === 'noc' ||
    legalData.instrumentStyle === 'declaration' ||
    titleAndTypeLower.includes('noc') ||
    titleAndTypeLower.includes('no objection') ||
    titleAndTypeLower.includes('declaration');
  const isUnilateralDoc = !party2 && (isAffidavitDoc || isNocOrDeclarationDoc || legalData.includeSecondParty === false);

  // Genuine witnesses ONLY (strictly zero fake placeholders)
  const witnesses = useMemo(() => {
    if (legalData.includeWitnesses === false) return [];
    return nestedCtx.witnesses;
  }, [legalData.includeWitnesses, nestedCtx.witnesses]);

  // Checked declarations only (never "[ ] Not Selected", never "Checkbox 1 is selected")
  const confirmedDeclarationTexts = useMemo(() => {
    return inspection.checkboxes
      .filter((cb) => cb.checked && cb.label && !/^checkbox\s*\d+$/i.test(cb.label.trim()))
      .map((cb) => cb.label.replace(/^[^:]+:\s*/, '').trim())
      .filter(Boolean);
  }, [inspection.checkboxes]);

  // Formal clauses: prefer AI-generated clauses; if AI hasn't run yet, compose clean formal legal clauses from submitted data & confirmed declarations
  const clauses = useMemo(() => {
    const rawClauses = legalData.clauses;
    let parsedList = safeArr(rawClauses);

    if (parsedList.length === 0 && typeof rawClauses === 'string' && rawClauses.trim()) {
      parsedList = rawClauses
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, idx) => ({ id: `str-clause-${idx}`, title: `Clause ${idx + 1}`, body: line }));
    }

    if (parsedList.length > 0) {
      return parsedList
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
    }

    const builtClauses: Array<{ id: string; title: string; body: string }> = [];

    // Weave real block4 inputs into formal legal statements if AI hasn't formatted yet
    const renderedCoreNorm = new Set([
      'state', 'stateut', 'stampdutypaidby', 'stamppapermode', 'stamppaperoverride',
      'stampdutyvalue', 'stampdutyamount', 'executiondate', 'executionplace',
      'verificationdate', 'verificationplace', 'fullname', 'name', 'entitytype',
      'fatherhusbandname', 'age', 'dob', 'ageordob', 'pan', 'pannumber', 'phone',
      'email', 'address', 'fulladdress', 'witnesses'
    ]);
    const extraParticularParts: string[] = [];
    nestedCtx.block4Entries.forEach((entry) => {
      const nk = normalizeDedupKey(entry.key);
      if (renderedCoreNorm.has(nk)) return;
      const valStr = safeStr(entry.value).trim();
      if (!valStr) return;
      if (Array.isArray(entry.value)) {
        entry.value.forEach((pt, idx) => {
          const s = safeStr(pt).trim();
          if (s) {
            builtClauses.push({
              id: `b4-pt-${idx}`,
              title: `${entry.label} (${idx + 1})`,
              body: s
            });
          }
        });
      } else {
        extraParticularParts.push(`${entry.label}: ${valStr}`);
      }
    });

    if (extraParticularParts.length > 0) {
      builtClauses.push({
        id: 'b4-summary',
        title: isAffidavitDoc ? 'Particulars & Solemn Statement' : 'Subject Matter & Material Particulars',
        body: `${isAffidavitDoc ? 'That the Deponent hereby declares and affirms the following material particulars: ' : 'The material particulars governing this instrument are recorded as follows: '}${extraParticularParts.join('; ')}.`
      });
    }

    if (confirmedDeclarationTexts.length > 0) {
      confirmedDeclarationTexts.forEach((declText, idx) => {
        builtClauses.push({
          id: `decl-clause-${idx}`,
          title: isAffidavitDoc ? `Affirmation ${builtClauses.length + 1}` : `Covenant ${builtClauses.length + 1}`,
          body: declText.endsWith('.') ? declText : `${declText}.`
        });
      });
    }

    if (builtClauses.length > 0) {
      return builtClauses;
    }

    if (formatTemplateMeta?.mandatoryClauses?.length) {
      return formatTemplateMeta.mandatoryClauses.map((c: string, idx: number) => ({
        id: `tpl-${idx}`,
        title: c,
        body: `All covenants, statements, and obligations relating to ${c.toLowerCase()} shall be honored in accordance with ${formatTemplateMeta.actReference || templateMeta?.article || 'applicable Indian law'}.`
      }));
    }

    if (isAffidavitDoc) {
      return [
        { id: 'aff-1', title: 'Identity & Competency', body: `That I am a citizen of India and competent to swear and execute this Affidavit on oath.` },
        { id: 'aff-2', title: 'Truth & Bona Fides', body: `That the statements and particulars set forth hereinabove are true, correct, and made in good faith for lawful record and statutory compliance.` },
        { id: 'aff-3', title: 'Non-Concealment', body: `That nothing material has been concealed or misrepresented herein, and this Affidavit is executed voluntarily without any coercion or undue influence.` }
      ];
    }

    return [
      { id: 'c1', title: 'Terms & Undertakings', body: 'All conditions, representations, and covenants enumerated herein shall remain binding and enforceable under applicable Indian law.' },
      { id: 'c2', title: 'Statutory Compliance', body: 'All applicable central, state, and local statutory requirements shall be duly complied with.' },
      { id: 'c3', title: 'Dispute Jurisdiction', body: `Any disputes arising out of this instrument shall be subject to the exclusive jurisdiction of the competent civil courts at ${safeStr(legalData.executionPlace || legalData.state, 'New Delhi')}.` }
    ];
  }, [legalData.clauses, legalData.executionPlace, legalData.state, nestedCtx.block4Entries, confirmedDeclarationTexts, formatTemplateMeta, templateMeta, isAffidavitDoc]);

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

  const leaseCommencementDate = pickVal(rawProp.leaseCommencementDate, raw.leaseCommencementDate, raw.commencementDate, raw.startDate, rawFormData.leaseCommencementDate);
  const leaseEndDate = pickVal(rawProp.leaseEndDate, raw.leaseEndDate, raw.expiryDate, raw.endDate, rawFormData.leaseEndDate);
  const leaseTenure = pickVal(rawProp.leaseTenure, prop?.agreementDurationMonths ? `${prop.agreementDurationMonths} Months` : '', raw.leaseTenure, raw.leaseDuration);
  const maintenanceCharges = pickVal(rawProp.maintenanceCharges, raw.maintenanceCharges, raw.monthlyMaintenance, rawFormData.maintenanceCharges);
  const purposeOfTenancy = pickVal(raw.purposeOfTenancy, raw.specificPurpose, raw.tenancyPurpose, rawFormData.purposeOfTenancy);
  const documentCategory = pickVal(nestedCtx.documentCategory, raw.documentCategory, raw.rentCategory, raw.leaseCategory, rawFormData.documentCategory, prop?.premisesType);
  const stampPaperMode = pickVal(nestedCtx.stampPaperMode, raw.stampPaperMode, raw.stampProcurementMode, raw.procurementMode, rawFormData.stampPaperMode);
  const stampDutyPaidBy = pickVal(nestedCtx.stampDutyPaidBy, order?.stampDutyPaidBy, raw.stampDutyPaidBy, stampData?.stampDutyPaidBy, rawFormData.stampDutyPaidBy);

  const safeFormName = safeStr(order?.formName, 'Legal Document');
  const safeOrderId = safeStr(order?.id, 'CTC-ORDER');
  const safeStampDutyVal = Number(nestedCtx.stampDutyValue ?? order?.stampDutyValue ?? legalData.stampDutyAmount ?? 0) || 0;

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
  }, [hasUploadedStamp, showEStampOverlay, safeOrderId]);

  // Build pure Indian legal document blocks (NO raw data boxes, NO checkbox grids, NO unsubmitted placeholders)
  const blocks = useMemo(() => {
    const list: Array<{ id: string; estHeight: number; node: React.ReactNode }> = [];
    const execDate = safeStr(legalData.executionDate, new Date().toISOString().split('T')[0]);
    const execPlace = safeStr(legalData.executionPlace || legalData.state, 'New Delhi');
    const stateName = safeStr(legalData.state, 'Delhi');

    // 1. Formal Legal Title & Statutory Subline
    list.push({
      id: 'title',
      estHeight: 68,
      node: (
        <div className="text-center pb-3">
          <div className="inline-block border-y-2 border-slate-900 py-1 px-6">
            <h2 className="text-base font-black tracking-wider uppercase text-slate-950">
              {safeStr(legalData.documentTitle, safeFormName)}
            </h2>
          </div>
          <div className="text-[11px] text-slate-600 uppercase tracking-widest mt-1.5">
            {legalData.statutoryArticle ? `${legalData.statutoryArticle} • ` : ''}
            {stateName}
            {safeStampDutyVal > 0 ? ` • Stamp Duty: ₹${safeStampDutyVal}/-` : ''}
            {stampDutyPaidBy ? ` (Paid by ${stampDutyPaidBy})` : ''}
          </div>
        </div>
      )
    });

    // 2. Preamble / Opening & Parties (Adapts cleanly between Unilateral Affidavit/NOC and Bilateral Agreement)
    if (isUnilateralDoc) {
      const openingSentence = legalData.preambleText
        ? safeStr(legalData.preambleText)
        : isAffidavitDoc
        ? `I, ${party1.fullName}${party1.entityType ? ` (${party1.entityType})` : ''}${party1.relativeName ? `, ${party1.relationshipType} ${party1.relativeName}` : ''}${party1.age ? `, aged ${party1.age}` : ''}${party1.pan ? `, holding PAN ${party1.pan}` : ''}${party1.aadhaar ? `, Aadhaar No. ${party1.aadhaar.length <= 4 ? `XXXX-XXXX-${party1.aadhaar}` : party1.aadhaar}` : ''}${party1.address ? `, residing at ${party1.address}${party1.pincode && !party1.address.includes(party1.pincode) ? ` - ${party1.pincode}` : ''}` : ''}${party1.phone ? ` (Mob: ${party1.phone})` : ''}${party1.email ? ` (Email: ${party1.email})` : ''}, do hereby solemnly affirm and declare on oath at ${execPlace}, ${stateName} on this ${execDate} as under:`
        : `TO WHOMSOEVER IT MAY CONCERN — I, ${party1.fullName}${party1.entityType ? ` (${party1.entityType})` : ''}${party1.relativeName ? `, ${party1.relationshipType} ${party1.relativeName}` : ''}${party1.age ? `, aged ${party1.age}` : ''}${party1.pan ? `, PAN: ${party1.pan}` : ''}${party1.address ? `, residing at ${party1.address}${party1.pincode && !party1.address.includes(party1.pincode) ? ` - ${party1.pincode}` : ''}` : ''}${party1.phone ? `, Mobile: ${party1.phone}` : ''}${party1.email ? `, Email: ${party1.email}` : ''}, do hereby state, certify, and declare at ${execPlace}, ${stateName} on this ${execDate} as follows:`;

      list.push({
        id: 'unilateral_preamble',
        estHeight: Math.max(66, Math.ceil(openingSentence.length / 82) * 19 + 20),
        node: (
          <p className="text-justify pb-3 leading-relaxed">
            {openingSentence}
          </p>
        )
      });
    } else {
      list.push({
        id: 'preamble',
        estHeight: 60,
        node: (
          <p className="text-justify pb-3">
            {legalData.preambleText ? (
              safeStr(legalData.preambleText)
            ) : (
              <>
                <strong>THIS {safeStr(legalData.documentTitle || safeFormName).toUpperCase()}</strong> is made and executed at <strong>{execPlace}</strong> ({stateName}) on this <strong>{execDate}</strong>
                {safeStampDutyVal > 0 ? <> (Stamp Duty: <strong>₹{safeStampDutyVal}/-</strong>{stampDutyPaidBy ? `, paid by ${stampDutyPaidBy}` : ''}{stampPaperMode ? `, ${stampPaperMode}` : ''})</> : null}
                {party2 ? ', by and between:' : ':'}
              </>
            )}
          </p>
        )
      });

      list.push({
        id: 'party1',
        estHeight: 84,
        node: (
          <div className="pl-3.5 border-l-2 border-slate-500 py-0.5 mb-2.5 text-justify">
            <p>
              <strong>{party1.fullName}</strong>
              {party1.entityType && <> ({party1.entityType})</>}
              {party1.relativeName && <>, {party1.relationshipType} {party1.relativeName}</>}
              {party1.age && <>, aged {party1.age}</>}
              {party1.pan && <>, bearing PAN: <strong>{party1.pan}</strong></>}
              {party1.aadhaar && <>, Aadhaar No.: <strong>{party1.aadhaar.length <= 4 ? `XXXX-XXXX-${party1.aadhaar}` : party1.aadhaar}</strong></>}
              {party1.phone && <>, Mobile: <strong>{party1.phone}</strong></>}
              {party1.email && <>, Email: <strong>{party1.email}</strong></>}
              {party1.address ? <>, residing at <em>{party1.address}{party1.pincode && !party1.address.includes(party1.pincode) ? ` — PIN: ${party1.pincode}` : ''}</em></> : null}
              {(party1.signedByPoa || party1.poaHolderName) && (
                <>, acting through Power of Attorney (POA) Holder: <strong>{party1.poaHolderName || 'Authorized POA Holder'}</strong></>
              )}
              {party1.propertyOwnershipProofType && (
                <>, Ownership Proof: <strong>{party1.propertyOwnershipProofType}</strong></>
              )}{' '}
              (hereinafter referred to as the <strong>&quot;FIRST PARTY&quot;</strong>, which expression shall unless repugnant to the context include their legal heirs, executors, administrators, and assigns){party2 ? ';' : '.'}
            </p>
          </div>
        )
      });

      if (party2) {
        list.push({
          id: 'party2',
          estHeight: 92,
          node: (
            <div className="space-y-1.5 mb-3">
              <div className="text-center font-bold tracking-wider text-xs uppercase text-slate-600">
                — AND —
              </div>
              <div className="pl-3.5 border-l-2 border-slate-500 py-0.5 text-justify">
                <p>
                  <strong>{party2.fullName}</strong>
                  {party2.entityType && <> ({party2.entityType})</>}
                  {party2.relativeName && <>, {party2.relationshipType} {party2.relativeName}</>}
                  {party2.age && <>, aged {party2.age}</>}
                  {party2.pan && <>, bearing PAN: <strong>{party2.pan}</strong></>}
                  {party2.aadhaar && <>, Aadhaar No.: <strong>{party2.aadhaar.length <= 4 ? `XXXX-XXXX-${party2.aadhaar}` : party2.aadhaar}</strong></>}
                  {party2.phone && <>, Mobile: <strong>{party2.phone}</strong></>}
                  {party2.email && <>, Email: <strong>{party2.email}</strong></>}
                  {party2.address ? <>, residing at <em>{party2.address}{party2.pincode && !party2.address.includes(party2.pincode) ? ` — PIN: ${party2.pincode}` : ''}</em></> : null}
                  {formattedOccupants ? <>, Permitted Occupants: <strong>{formattedOccupants}</strong></> : null}{' '}
                  (hereinafter referred to as the <strong>&quot;SECOND PARTY&quot;</strong>, which expression shall include their permitted successors and assigns).
                </p>
              </div>
            </div>
          )
        });
      }
    }

    // 3. Recitals (when applicable)
    if (prop) {
      list.push({
        id: 'recitals_header',
        estHeight: 24,
        node: (
          <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800 pb-1">
            WHEREAS:
          </h4>
        )
      });
      list.push({
        id: 'recital_a',
        estHeight: 42,
        node: (
          <p className="text-justify pb-1">
            A. The First Party is the lawful owner{party1.propertyOwnershipProofType ? ` (evidenced by ${party1.propertyOwnershipProofType})` : ''} and in possession of the premises situated at <strong>{prop.fullAddress || 'the scheduled premises'}</strong>{prop.premisesType || documentCategory ? ` (${prop.premisesType || documentCategory})` : ''}.
          </p>
        )
      });
      list.push({
        id: 'recital_b',
        estHeight: 42,
        node: (
          <p className="text-justify pb-2.5">
            B. The Second Party has agreed to take the said premises on lease/tenancy{purposeOfTenancy ? ` for ${purposeOfTenancy}` : ''}{leaseCommencementDate ? `, commencing from ${leaseCommencementDate}` : ''}{leaseEndDate ? ` until ${leaseEndDate}` : ''}, on the rent, deposit, and covenants recorded hereinafter.
          </p>
        )
      });
    } else if (legalData.recital && safeStr(legalData.recital).trim()) {
      if (!isUnilateralDoc) {
        list.push({
          id: 'recitals_header',
          estHeight: 24,
          node: (
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800 pb-1">
              WHEREAS:
            </h4>
          )
        });
      }
      list.push({
        id: 'recital_ai',
        estHeight: Math.max(46, Math.ceil(safeStr(legalData.recital).length / 85) * 18 + 18),
        node: (
          <p className="text-justify pb-2.5 whitespace-pre-line">
            {safeStr(legalData.recital)}
          </p>
        )
      });
    } else if (affidavit) {
      list.push({
        id: 'recital_affidavit_intro',
        estHeight: 46,
        node: (
          <p className="text-justify pb-2">
            {affidavit.reasonForAffidavit ? <>This Affidavit is solemnly affirmed for: <strong>{affidavit.reasonForAffidavit}</strong>. </> : null}
            {affidavit.oldName || affidavit.newName ? <>Former Name: <strong>{affidavit.oldName}</strong>; Adopted / New Name: <strong>{affidavit.newName}</strong>. </> : null}
            {affidavit.gapDuration ? <>Gap Period: <strong>{affidavit.gapDuration}</strong>. </> : null}
            {affidavit.educationalInstitution ? <>Institution: <strong>{affidavit.educationalInstitution}</strong>.</> : null}
          </p>
        )
      });
    }

    // 4. Operative Heading
    const defaultOperativeHeading = isAffidavitDoc
      ? 'I, THE ABOVE-NAMED DEPONENT, DO HEREBY SOLEMNLY AFFIRM AND STATE ON OATH AS FOLLOWS:'
      : isUnilateralDoc
      ? 'NOW THIS DECLARATION / INSTRUMENT RECORDS AS UNDER:'
      : 'NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:';

    list.push({
      id: 'witnesseth_header',
      estHeight: 34,
      node: (
        <h4 className="font-bold text-xs uppercase tracking-wider text-slate-900 mb-2 border-b border-slate-300 pb-1">
          {safeStr(legalData.operativeHeading, defaultOperativeHeading)}
        </h4>
      )
    });

    // Clean Lease Particulars ONLY when genuine property terms exist
    if (prop) {
      const propLines: string[] = [];
      if (prop.monthlyRentOrConsideration) propLines.push(`Monthly Rent: ₹${prop.monthlyRentOrConsideration}/-`);
      if (prop.securityDeposit) propLines.push(`Security Deposit: ₹${prop.securityDeposit}/-`);
      if (leaseTenure) propLines.push(`Tenure: ${leaseTenure}`);
      if (leaseCommencementDate) propLines.push(`Commencement: ${leaseCommencementDate}`);
      if (leaseEndDate) propLines.push(`Expiry: ${leaseEndDate}`);
      if (maintenanceCharges) propLines.push(`Maintenance: ${maintenanceCharges}`);
      if (prop.lockInPeriodMonths) propLines.push(`Lock-In: ${prop.lockInPeriodMonths} Months`);
      if (prop.noticePeriodDays) propLines.push(`Notice Period: ${prop.noticePeriodDays} Days`);
      if (prop.utilityChargesBorneBy) propLines.push(`Utilities Borne By: ${prop.utilityChargesBorneBy}`);

      if (propLines.length > 0) {
        list.push({
          id: 'prop_summary_prose',
          estHeight: 48,
          node: (
            <p className="text-justify pb-2.5 text-[13px]">
              <strong>Principal Lease Terms:</strong> {propLines.join(' • ')}.
            </p>
          )
        });
      }
    }

    // 5. Formal Numbered Clauses / Affirmations (No raw boxes, no checkbox dumps)
    clauses.forEach((clause, index) => {
      const segments = splitLongClauseText(clause.body || '');
      segments.forEach((seg, segIdx) => {
        list.push({
          id: `clause-${clause.id || index}-seg-${segIdx}`,
          estHeight: Math.max(38, Math.ceil(seg.length / 85) * 20 + 16),
          node: (
            <div className="pb-2.5 text-justify">
              {segIdx === 0 && (
                <span className="font-bold">
                  {index + 1}. {clause.title ? `${clause.title}: ` : ''}
                </span>
              )}
              <span>{seg}</span>
            </div>
          )
        });
      });
    });

    // 6. Verification Block (For Affidavits / Verified Declarations)
    const verClauseText = pickVal(
      legalData.verificationClause,
      isAffidavitDoc
        ? `VERIFICATION: Verified at ${nestedCtx.verificationPlace || execPlace}, ${stateName} on this ${nestedCtx.verificationDate || execDate} that the contents of paragraphs 1 to ${clauses.length} of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom.`
        : ''
    );
    if (verClauseText) {
      list.push({
        id: 'verification_clause',
        estHeight: Math.max(50, Math.ceil(verClauseText.length / 85) * 19 + 18),
        node: (
          <div className="pt-2 pb-2.5 text-justify">
            <p>{verClauseText}</p>
          </div>
        )
      });
    }

    // 7. Closing Statement (Strictly omits witnesses unless genuine witness details were submitted)
    const defaultClosing = witnesses.length > 0
      ? `IN WITNESS WHEREOF, ${party2 ? 'the parties hereto have' : 'the Executant has'} set ${party2 ? 'their' : 'their'} hand hereunto at ${execPlace} on this ${execDate} in the presence of the witnesses named below:`
      : isAffidavitDoc
      ? `Solemnly affirmed and signed by the Deponent at ${execPlace}, ${stateName} on this ${execDate}.`
      : party2
      ? `IN WITNESS WHEREOF, the First Party and the Second Party have executed and signed this instrument at ${execPlace}, ${stateName} on this ${execDate}.`
      : `IN WITNESS WHEREOF, the Executant has signed and executed this instrument at ${execPlace}, ${stateName} on this ${execDate}.`;

    const closingStatement = pickVal(legalData.closingStatement) || defaultClosing;

    list.push({
      id: 'closing_statement',
      estHeight: 44,
      node: (
        <p className="text-justify pt-2 pb-3">
          {closingStatement}
        </p>
      )
    });

    // 8. Signature Block (Unilateral vs Bilateral — never prints a fake Second Party when absent)
    list.push({
      id: 'party_signatures',
      estHeight: 82,
      node: party2 ? (
        <div className="pt-5 pb-3 grid grid-cols-2 gap-8 text-center">
          <div className="border-t border-slate-800 pt-2">
            <div className="font-bold text-slate-900">{party1.fullName}</div>
            <div className="text-[11px] text-slate-500 uppercase">First Party / Executant</div>
            {order?.esignStatus?.party1Signed && (
              <div className="mt-1 text-[10px] text-emerald-600 font-mono flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Digitally Signed
              </div>
            )}
          </div>
          <div className="border-t border-slate-800 pt-2">
            <div className="font-bold text-slate-900">{party2.fullName}</div>
            <div className="text-[11px] text-slate-500 uppercase">Second Party / Acceptor</div>
            {order?.esignStatus?.party2Signed && (
              <div className="mt-1 text-[10px] text-emerald-600 font-mono flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Digitally Signed
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="pt-6 pb-3 flex justify-end">
          <div className="w-64 text-center border-t border-slate-800 pt-2">
            <div className="font-bold text-slate-900">{party1.fullName}</div>
            <div className="text-[11px] text-slate-500 uppercase">
              {isAffidavitDoc ? 'DEPONENT' : 'EXECUTANT / DECLARANT'}
            </div>
            {order?.esignStatus?.party1Signed && (
              <div className="mt-1 text-[10px] text-emerald-600 font-mono flex items-center justify-center gap-1">
                <Shield className="w-3 h-3" /> Digitally Signed
              </div>
            )}
          </div>
        </div>
      )
    });

    // 9. Witnesses Section — RENDERED ONLY IF REAL WITNESS DETAILS ARRIVED IN THE PAYLOAD
    if (witnesses.length > 0) {
      list.push({
        id: 'witnesses_signatures',
        estHeight: 86,
        node: (
          <div className="pt-2 space-y-2">
            <div className="font-bold text-xs uppercase tracking-wider text-slate-700 mb-2">
              Witnesses:
            </div>
            <div className="grid grid-cols-2 gap-6 text-xs text-slate-700">
              {witnesses.map((w, idx) => (
                <div key={idx} className="border-b border-dotted border-slate-400 pb-2">
                  <p className="font-bold">{idx + 1}. {w.name}</p>
                  {w.address && <p className="text-[11px] text-slate-600">{w.address}</p>}
                  {w.phone && <p className="text-[10px] text-slate-500">Phone: {w.phone}</p>}
                </div>
              ))}
            </div>
          </div>
        )
      });
    }

    return list;
  }, [
    order, legalData, party1, party2, prop, affidavit, clauses, witnesses,
    nestedCtx, formattedOccupants, stampPaperMode, stampDutyPaidBy,
    leaseCommencementDate, leaseEndDate, leaseTenure, maintenanceCharges,
    purposeOfTenancy, documentCategory, safeFormName, safeStampDutyVal,
    isAffidavitDoc, isUnilateralDoc
  ]);

  // Blank region percentages when overlaying on uploaded e-Stamp sheet
  const blankStartPercent = Math.max(10, Math.min(85, Number(stampData?.blankStartPercent) || 54));
  const blankEndPercent = Math.max(blankStartPercent + 8, Math.min(98, Number(stampData?.blankEndPercent) || 94));
  const isOverlayActive = Boolean(showEStampOverlay && hasUploadedStamp);
  const page1TopPx = isOverlayActive ? Math.round((blankStartPercent / 100) * A4_HEIGHT_PX) : 50;
  const page1BottomPx = isOverlayActive ? Math.round((blankEndPercent / 100) * A4_HEIGHT_PX) : A4_HEIGHT_PX - 56;
  const page1CapacityPx = Math.max(150, page1BottomPx - page1TopPx - 6);

  const computePageBuckets = (heights: number[], firstPageLimit: number): number[][] => {
    const computedPages: number[][] = [];
    let currentPage: number[] = [];
    let currentHeight = 0;

    for (let i = 0; i < heights.length; i++) {
      const limit = computedPages.length === 0 ? firstPageLimit : STANDARD_USABLE_HEIGHT_PX;
      const h = heights[i];

      if (currentPage.length > 0 && currentHeight + h > limit) {
        computedPages.push(currentPage);
        currentPage = [i];
        currentHeight = h;
      } else {
        currentPage.push(i);
        currentHeight += h;
      }
    }
    if (currentPage.length > 0) {
      computedPages.push(currentPage);
    }
    return computedPages.length > 0 ? computedPages : [heights.map((_, i) => i)];
  };

  // Measure actual block heights off-screen (falling back cleanly if unmeasured/SSR) and paginate across A4 sheets
  const measureRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [pages, setPages] = useState<number[][]>(() =>
    computePageBuckets(blocks.map((b) => b.estHeight), page1CapacityPx)
  );

  useLayoutEffect(() => {
    measureRefs.current.length = blocks.length;
    const heights = blocks.map((b, i) => {
      const el = measureRefs.current[i];
      if (!el) return b.estHeight;
      const rectH = el.getBoundingClientRect().height;
      const offsetH = el.offsetHeight;
      return rectH > 4 ? rectH : (offsetH > 4 ? offsetH : b.estHeight);
    });

    setPages(computePageBuckets(heights, page1CapacityPx));
  }, [blocks, page1CapacityPx]);

  // Defensive sanitized page indices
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

  // If overlay mode was explicitly requested without an uploaded e-Stamp
  if (showEStampOverlay && !hasUploadedStamp) {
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
                Ref: <span className="font-mono">{safeOrderId}</span> • Stamp Duty: ₹{safeStampDutyVal} • State: {safeStr(legalData.state, 'Delhi')}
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
              title="Copy Raw Text"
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
        </div>
        {isOverlayActive ? (
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
            Page 1 Overlay Zone: {blankStartPercent}% – {blankEndPercent}% • {safePages.length > 1 ? `Pages 2–${safePages.length}: Continuation A4` : 'Fits on Page 1'}
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-slate-500">
            Standard A4 Multi-Page Format (210mm × 297mm)
          </span>
        )}
      </div>

      {/* Hidden Measurement Container (Exact A4 inner width) */}
      <div
        aria-hidden="true"
        className="font-legal text-slate-900 leading-relaxed text-[13.5px]"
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
            key={block.id}
            ref={(el) => {
              measureRefs.current[idx] = el;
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
              className="mx-auto"
            >
              <div
                style={{
                  width: `${A4_WIDTH_PX}px`,
                  height: `${A4_HEIGHT_PX}px`,
                  transform: scale < 1 ? `scale(${scale})` : undefined,
                  transformOrigin: 'top left'
                }}
                className="a4-sheet-page relative bg-white border border-gray-300 shadow-lg overflow-hidden font-legal text-slate-900 leading-relaxed text-[13.5px]"
              >
                {/* Page 1 e-Stamp Background Layer (strictly at z-0 below overlay text) */}
                {isOverlaidPage1 && (
                  <>
                    {isStampPdf ? (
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
                        className="absolute top-0 left-0 right-0 z-0 flex flex-col justify-center items-center p-6 border-b border-dashed border-emerald-300 bg-emerald-50/40"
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

                    {/* Subtle Start & End divider guides (screen only, hidden in print) */}
                    <div
                      className="no-print absolute left-[52px] right-[52px] z-30 border-t border-dashed border-blue-500/70 flex justify-end pointer-events-none"
                      style={{ top: `${Math.max(4, page1TopPx - 4)}px` }}
                    >
                      <span className="text-[9px] font-sans font-bold text-blue-600 bg-white/95 px-1.5 -mt-2.5 rounded">
                        Top Start ({blankStartPercent}%)
                      </span>
                    </div>
                    <div
                      className="no-print absolute left-[52px] right-[52px] z-30 border-t border-dashed border-emerald-500/70 flex justify-end pointer-events-none"
                      style={{ top: `${page1BottomPx}px` }}
                    >
                      <span className="text-[9px] font-sans font-bold text-emerald-700 bg-white/95 px-1.5 -mt-2.5 rounded">
                        Bottom Limit ({blankEndPercent}%)
                      </span>
                    </div>
                  </>
                )}

                {/* Continuation Header on Page 2+ */}
                {!isFirstPage && (
                  <div className="absolute top-4 left-[52px] right-[52px] z-20 flex items-center justify-between text-[10px] font-sans text-slate-400 border-b border-slate-200 pb-1">
                    <span>
                      {isOverlayActive && stampData?.uin
                        ? `Continuation Sheet to e-Stamp UIN: ${safeStr(stampData.uin)}`
                        : `${safeFormName} — Continuation Sheet`}
                    </span>
                    <span className="font-mono">Order: {safeOrderId}</span>
                  </div>
                )}

                {/* Agreement Content Layer (Bounded between Top & Bottom Lines on Page 1, always at z-20 above e-Stamp) */}
                <div
                  className="absolute z-20"
                  style={{
                    left: `${A4_SIDE_PADDING_PX}px`,
                    right: `${A4_SIDE_PADDING_PX}px`,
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

                {/* Page Footer */}
                <div className="absolute bottom-3 left-[52px] right-[52px] z-30 flex items-center justify-between text-[10px] font-sans text-slate-500 border-t border-slate-200/80 pt-1">
                  <span className="flex items-center gap-1">
                    <FileText className="w-3 h-3 text-slate-400" />
                    <span>{safeFormName} • Ref: {safeOrderId}</span>
                  </span>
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
