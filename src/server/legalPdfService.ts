/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Production Legal Document Service & Media Storage Pipeline
 * Clean, flexible legal agreement PDF generation with e-Stamp continuation support
 * Automatic media & image upload to Cloudinary with secure local document store fallback.
 */

import PDFDocument from 'pdfkit';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractCompleteOrderInspection, extractNestedOrderContext, isValueEmpty } from '../utils/formFieldExtractor.ts';
import { extractOrderQaDocument } from '../utils/qaPayloadUtils.ts';
import {
  assembleSplitAddresses,
  buildRichCategoryFallbackClauses,
  classifyLegalDocumentCategory,
  cleanLegalProseText,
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
} from '../utils/legalDocumentHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Secure local storage directories
const LOCAL_DOCS_DIR = path.resolve(__dirname, '../../public/uploads/documents');
const LOCAL_MEDIA_DIR = path.resolve(__dirname, '../../public/uploads/media');

[LOCAL_DOCS_DIR, LOCAL_MEDIA_DIR].forEach((dir) => {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // ignore
  }
});

export interface LegalOrderPayload {
  id?: string;
  formName?: string;
  formType?: string;
  documentTitle?: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  stampDutyValue?: number;
  stampDutyAmount?: number;
  category?: string;
  overlayProvision?: boolean;
  stampData?: {
    uin?: string;
    stampDutyPaidBy?: string;
    [key: string]: any;
  };
  legalData?: {
    documentTitle?: string;
    documentType?: string;
    stampDutyAmount?: number;
    state?: string;
    executionDate?: string;
    executionPlace?: string;
    statutoryArticle?: string;
    instrumentStyle?: string;
    documentCategory?: string;
    preambleText?: string;
    recital?: string;
    operativeHeading?: string;
    verificationClause?: string;
    closingStatement?: string;
    particularsTable?: Array<{ label: string; value: string }>;
    includeSecondParty?: boolean;
    includePropertySchedule?: boolean;
    includeWitnesses?: boolean;
    aiFormatted?: boolean;
    party1?: {
      fullName: string;
      relativeName?: string;
      relationshipType?: string;
      pan?: string;
      aadhaarLast4?: string;
      phone?: string;
      email?: string;
      address?: string;
      photo?: string;
      [key: string]: any;
    };
    party2?: {
      fullName: string;
      relativeName?: string;
      relationshipType?: string;
      pan?: string;
      aadhaarLast4?: string;
      phone?: string;
      email?: string;
      address?: string;
      photo?: string;
      [key: string]: any;
    };
    propertyDetails?: {
      fullAddress?: string;
      monthlyRentOrConsideration?: number | string;
      securityDeposit?: number | string;
      agreementDurationMonths?: number | string;
      [key: string]: any;
    };
    affidavitDetails?: any;
    clauses?: Array<{ title: string; body: string }>;
    witnesses?: Array<{ name?: string; address?: string; phone?: string }>;
    [key: string]: any;
  };
  photo?: string;
  photoUrl?: string;
  photos?: string[];
  applicantPhoto?: string;
  signatureImage?: string;
  attachments?: Array<{ name?: string; url?: string; data?: string }>;
  [key: string]: any;
}

function normalizePdfDedupKey(str: string): string {
  return String(str || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function derivePdfTopicTitle(text: string, category: LegalDocumentCategory): string {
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

function safePdfStr(val: any, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return val.map((v) => safePdfStr(v)).filter(Boolean).join(', ') || fallback;
  if (typeof val === 'object') {
    if ('value' in val && val.value !== undefined) return safePdfStr(val.value, fallback);
    if ('label' in val && val.label !== undefined) return safePdfStr(val.label, fallback);
    if ('text' in val && val.text !== undefined) return safePdfStr(val.text, fallback);
    const parts = Object.entries(val)
      .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      .map(([k, v]) => `${k}: ${safePdfStr(v)}`);
    return parts.length > 0 ? parts.join(', ') : fallback;
  }
  return fallback;
}

function getCloudinaryCredentials(): { cloudName: string; apiKey: string; apiSecret: string } | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  const cloudinaryUrl = process.env.CLOUDINARY_URL?.trim();
  if (cloudinaryUrl) {
    const m = cloudinaryUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/i);
    if (m) {
      return { apiKey: decodeURIComponent(m[1]), apiSecret: decodeURIComponent(m[2]), cloudName: m[3] };
    }
  }
  return null;
}

/**
 * Generates a court-ready, clean Legal Document PDF.
 * - Strict 4-category formatting ('agreement' | 'affidavit' | 'noc' | 'declaration').
 * - Strips UI/form metadata & platform indemnity disclaimers.
 * - Supports 4-sided e-Stamp print bounding box on Page 1 (top, bottom, left, right).
 */
export async function generateLegalAgreementPdf(
  order: LegalOrderPayload,
  options: {
    overlayProvision?: boolean;
    topBlankSpace?: number;
    bottomBlankSpace?: number;
    leftBlankSpace?: number;
    rightBlankSpace?: number;
    stampImageBase64?: string;
  } = {}
): Promise<Buffer> {
  // Pre-fetch remote Cloudinary / HTTP stamp image buffer if needed before building PDF synchronously
  let stampImageBuffer: Buffer | null = null;
  const isOverlay = options.overlayProvision ?? (order.overlayProvision || false);
  if (isOverlay && options.stampImageBase64 && typeof options.stampImageBase64 === 'string') {
    const imgSrc = options.stampImageBase64.trim();
    const imgMatch = imgSrc.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (imgMatch && imgMatch[2]) {
      try {
        stampImageBuffer = Buffer.from(imgMatch[2].replace(/\s+/g, ''), 'base64');
      } catch {}
    } else if (/^https?:\/\//i.test(imgSrc) && !/\.pdf(\?|$)/i.test(imgSrc)) {
      try {
        const imgResp = await fetch(imgSrc);
        if (imgResp.ok) {
          const ct = (imgResp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('image/png') || ct.includes('image/jpeg') || ct.includes('image/jpg')) {
            stampImageBuffer = Buffer.from(await imgResp.arrayBuffer());
          }
        }
      } catch {}
    }
  }

  return new Promise((resolve, reject) => {
    try {
      const startY = isOverlay ? Math.max(120, Math.min(720, options.topBlankSpace || 440)) : 45;
      const bottomLimitY = isOverlay
        ? Math.max(startY + 90, Math.min(812, options.bottomBlankSpace || 791))
        : 792;
      const page1BottomMargin = isOverlay ? Math.max(30, Math.round(841.89 - bottomLimitY)) : 45;
      const page1LeftMargin = isOverlay ? Math.max(14, Math.min(200, Math.round(options.leftBlankSpace ?? 42))) : 45;
      const page1RightMargin = isOverlay ? Math.max(14, Math.min(200, Math.round(options.rightBlankSpace ?? 42))) : 45;

      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, bottom: page1BottomMargin, left: page1LeftMargin, right: page1RightMargin },
        autoFirstPage: true,
        bufferPages: true
      });

      let currentPageIndex = 0;
      const activeLeft = () => (currentPageIndex === 0 && isOverlay ? page1LeftMargin : 45);
      const activeRight = () => (currentPageIndex === 0 && isOverlay ? page1RightMargin : 45);
      const activeWidth = () => Math.max(180, 595.28 - activeLeft() - activeRight());

      doc.on('pageAdded', () => {
        currentPageIndex += 1;
        doc.page.margins.top = 40;
        doc.page.margins.bottom = 45;
        doc.page.margins.left = 45;
        doc.page.margins.right = 45;
        doc.x = 45;
      });

      const pageMaxY = (clearance = 36) => {
        const limit = currentPageIndex === 0 && isOverlay ? bottomLimitY : 792;
        return limit - clearance;
      };

      const ensurePageSpace = (minSpace = 50) => {
        if (doc.y > pageMaxY(minSpace)) {
          doc.addPage();
        }
      };

      const drawBorderedRows = (rows: Array<{ label: string; value: string }>, titleHeader?: string) => {
        if (rows.length === 0) return;
        const leftX = activeLeft();
        const totalW = activeWidth();
        const labelW = Math.min(180, Math.round(totalW * 0.36));
        const valW = totalW - labelW;

        if (titleHeader) {
          ensurePageSpace(48);
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(titleHeader, leftX, doc.y, { width: totalW });
          doc.moveDown(0.25);
        }

        for (const row of rows) {
          doc.font('Times-Bold').fontSize(8.8);
          const h1 = doc.heightOfString(row.label, { width: labelW - 10 });
          doc.font('Times-Roman').fontSize(8.8);
          const h2 = doc.heightOfString(row.value, { width: valW - 10 });
          const rowH = Math.max(h1, h2) + 8;

          ensurePageSpace(rowH + 6);
          const startRowY = doc.y;
          const curLeft = activeLeft();
          const curTotalW = activeWidth();
          const curLabelW = Math.min(180, Math.round(curTotalW * 0.36));
          const curValW = curTotalW - curLabelW;

          doc.rect(curLeft, startRowY, curLabelW, rowH).fillAndStroke('#f8fafc', '#94a3b8');
          doc.rect(curLeft + curLabelW, startRowY, curValW, rowH).stroke('#94a3b8');

          doc.font('Times-Bold').fontSize(8.8).fillColor('#0f172a').text(row.label, curLeft + 5, startRowY + 4, {
            width: curLabelW - 10
          });
          doc.font('Times-Roman').fontSize(8.8).fillColor('#1e293b').text(row.value, curLeft + curLabelW + 5, startRowY + 4, {
            width: curValW - 10
          });
          doc.y = startRowY + rowH;
          doc.x = curLeft;
        }
        doc.moveDown(0.5);
      };

      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const pickVal = (...candidates: any[]): string => {
        for (const c of candidates) {
          if (c !== undefined && c !== null) {
            const s = safePdfStr(c).trim();
            if (s !== '' && !isMissingPlaceholderValue(s)) return s;
          }
        }
        return '';
      };

      const pickNameVal = (...candidates: any[]): string => {
        for (const c of candidates) {
          if (c !== undefined && c !== null) {
            const s = safePdfStr(c).trim();
            if (s !== '' && !isMissingPlaceholderValue(s) && !isGenericRolePlaceholderName(s)) return s;
          }
        }
        return '';
      };

      const raw =
        (order.rawPayload && typeof order.rawPayload === 'object')
          ? order.rawPayload
          : ((order as any).raw_payload && typeof (order as any).raw_payload === 'object')
            ? (order as any).raw_payload
            : order;
      const normalizedOrder: any = {
        ...order,
        rawPayload: raw,
        formName: pickVal(order.formName, (order as any).serviceName, (order as any).service_name, raw.formName, raw.documentTitle, raw.title, order.documentTitle),
        documentTitle: pickVal(order.documentTitle, order.formName, (order as any).serviceName, (order as any).service_name, raw.documentTitle, raw.title),
        clientName: pickVal(order.clientName, (order as any).customerName, (order as any).customer_name),
        clientEmail: pickVal(order.clientEmail, (order as any).customerEmail, (order as any).customer_email),
        clientPhone: pickVal(order.clientPhone, (order as any).customerPhone, (order as any).customer_phone),
      };
      const rawFormData = (raw.formData && typeof raw.formData === 'object')
        ? raw.formData
        : (raw.fields && typeof raw.fields === 'object')
          ? raw.fields
          : (raw.answers && typeof raw.answers === 'object')
            ? raw.answers
            : {};

      const nestedCtx = extractNestedOrderContext(normalizedOrder);
      const inspection = extractCompleteOrderInspection(normalizedOrder);
      const viewQaEntries = collectCompleteViewQaEntries(extractOrderQaDocument(normalizedOrder, 'view').sections || []);
      const assembledAddresses = assembleSplitAddresses(viewQaEntries);
      const viewDobOrAge = findAuthoritativeViewField(viewQaEntries, [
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
      ]);

      const docCategory: LegalDocumentCategory = classifyLegalDocumentCategory(normalizedOrder, order.legalData, nestedCtx);
      const safeFormTitle = cleanLegalProseText(pickVal(order.legalData?.documentTitle, normalizedOrder.formName, normalizedOrder.documentTitle, raw.title, raw.formName)) || 'LEGAL INSTRUMENT';
      const docTitle = docCategory === 'affidavit' && !/affidavit/i.test(safeFormTitle)
        ? `AFFIDAVIT — ${safeFormTitle.toUpperCase()}`
        : docCategory === 'noc' && !/no\s*objection|noc/i.test(safeFormTitle)
        ? `NO OBJECTION CERTIFICATE (${safeFormTitle.toUpperCase()})`
        : safeFormTitle.toUpperCase();
      const roleLabels = getPartyRoleLabels(docCategory, docTitle);

      const viewP1Name = findAuthoritativeViewField(viewQaEntries, [
        /^(?:seller|landlord|lessor|first\s*party|employer|disclosing\s*party|owner|deponent|declarant)(?:\s*full)?\s*name$/i,
        /\b(?:first\s*party|seller|landlord|lessor)\b.*\bname\b/i
      ]);
      const viewP2Name = findAuthoritativeViewField(viewQaEntries, [
        /^(?:buyer|purchaser|tenant|lessee|second\s*party|vendor|service\s*provider|employee|receiving\s*party|partner\s*2|co[\s-]*founder)(?:\s*full)?\s*name$/i,
        /\b(?:second\s*party|buyer|purchaser|tenant|lessee)\b.*\bname\b/i
      ]);

      const p1Raw: any = order.legalData?.party1 || order.party1 || raw.party1 || {};
      const p1RawName = pickNameVal(p1Raw.fullName, p1Raw.name, nestedCtx.party1.fullName, viewP1Name, order.clientName) || 'Deponent / Executant';
      const p1RawPan = pickVal(p1Raw.pan, p1Raw.panNumber, nestedCtx.party1.pan);
      const p1 = {
        ...p1Raw,
        fullName: formatPersonProperName(p1RawName) || p1RawName,
        relationshipType: pickVal(p1Raw.relationshipType, nestedCtx.party1.relationshipType) || 'S/o',
        relativeName: formatPersonProperName(pickVal(p1Raw.relativeName, p1Raw.fatherName, p1Raw.fatherHusbandName, nestedCtx.party1.relativeName)),
        age: pickVal(viewDobOrAge, p1Raw.age, nestedCtx.party1.ageOrDob, nestedCtx.party1.age),
        pan: p1RawPan ? p1RawPan.toUpperCase() : '',
        phone: pickVal(p1Raw.phone, p1Raw.mobile, nestedCtx.party1.phone, order.clientPhone),
        email: pickVal(p1Raw.email, nestedCtx.party1.email, order.clientEmail, raw.clientEmail, raw.email),
        address: polishAddressLine(
          mergeAddressSegments([
            p1Raw.address,
            p1Raw.fullAddress,
            nestedCtx.party1.address,
            raw.address,
            assembledAddresses.party1FullAddress
          ])
        ),
        entityType: formatPersonProperName(pickVal(p1Raw.entityType, nestedCtx.party1.entityType, raw.landlordEntityType, raw.firstPartyEntityType)),
        authorizedSignatory: formatPersonProperName(pickVal(p1Raw.authorizedSignatory, nestedCtx.party1.authorizedSignatory)),
        designation: polishUserSubmittedProse(pickVal(p1Raw.designation, nestedCtx.party1.designation)),
        gstin: pickVal(p1Raw.gstin, nestedCtx.party1.gstin).toUpperCase(),
        cin: pickVal(p1Raw.cin, nestedCtx.party1.cin).toUpperCase(),
        aadhaar: pickVal(p1Raw.aadhaar, p1Raw.aadhaarNumber, p1Raw.aadhaarLast4, nestedCtx.party1.aadhaar),
        pincode: pickVal(p1Raw.pincode, nestedCtx.party1.pincode, raw.landlordPincode, rawFormData.pincode, assembledAddresses.party1Pincode),
        signedByPoa: Boolean(p1Raw.signedByPoa ?? nestedCtx.party1.signedByPoa ?? raw.signedByPoa),
        poaHolderName: formatPersonProperName(pickVal(p1Raw.poaHolderName, nestedCtx.party1.poaHolderName, raw.poaHolderName, raw.poaDetails)),
        propertyOwnershipProofType: polishUserSubmittedProse(pickVal(p1Raw.propertyOwnershipProofType, nestedCtx.party1.propertyOwnershipProofType, raw.propertyOwnershipProofType))
      };

      const isStrictUnilateral = docCategory === 'affidavit' || docCategory === 'noc';
      const isBilateralAgreementDoc = docCategory === 'agreement' && order.legalData?.includeSecondParty !== false;
      const shouldIncludeSecondParty =
        !isStrictUnilateral &&
        (nestedCtx.hasRealParty2 || Boolean(viewP2Name)) &&
        order.legalData?.includeSecondParty !== false;
      const p2Raw: any = shouldIncludeSecondParty ? (order.legalData?.party2 || order.party2 || raw.party2 || {}) : null;
      const p2RawPan = p2Raw ? pickVal(p2Raw.pan, p2Raw.panNumber, nestedCtx.party2?.pan) : '';
      const p2 = p2Raw
        ? {
            ...p2Raw,
            fullName: formatPersonProperName(pickNameVal(p2Raw.fullName, p2Raw.name, nestedCtx.party2?.fullName, viewP2Name)),
            relationshipType: pickVal(p2Raw.relationshipType, nestedCtx.party2?.relationshipType) || 'S/o',
            relativeName: formatPersonProperName(pickVal(p2Raw.relativeName, p2Raw.fatherName, p2Raw.fatherHusbandName, nestedCtx.party2?.relativeName)),
            age: pickVal(p2Raw.age, nestedCtx.party2?.ageOrDob, nestedCtx.party2?.age),
            pan: p2RawPan ? p2RawPan.toUpperCase() : '',
            phone: pickVal(p2Raw.phone, p2Raw.mobile, nestedCtx.party2?.phone),
            email: pickVal(p2Raw.email, nestedCtx.party2?.email, raw.tenantEmail),
            address: polishAddressLine(
              mergeAddressSegments([
                p2Raw.address,
                p2Raw.fullAddress,
                nestedCtx.party2?.address,
                assembledAddresses.party2FullAddress
              ])
            ),
            entityType: formatPersonProperName(pickVal(p2Raw.entityType, nestedCtx.party2?.entityType, raw.lesseeEntityType)),
            authorizedSignatory: formatPersonProperName(pickVal(p2Raw.authorizedSignatory, nestedCtx.party2?.authorizedSignatory)),
            designation: polishUserSubmittedProse(pickVal(p2Raw.designation, nestedCtx.party2?.designation)),
            gstin: pickVal(p2Raw.gstin, nestedCtx.party2?.gstin).toUpperCase(),
            cin: pickVal(p2Raw.cin, nestedCtx.party2?.cin).toUpperCase(),
            aadhaar: pickVal(p2Raw.aadhaar, p2Raw.aadhaarNumber, p2Raw.aadhaarLast4, nestedCtx.party2?.aadhaar),
            pincode: pickVal(p2Raw.pincode, nestedCtx.party2?.pincode, raw.tenantPincode, assembledAddresses.party2Pincode)
          }
        : null;
      const hasValidP2 = Boolean(p2 && (p2.fullName || p2.phone || p2.email || p2.address));

      const nocRecipientName = docCategory === 'noc'
        ? formatPersonProperName(pickVal(nestedCtx.party2?.fullName, order.legalData?.party2?.fullName, raw.applicantName, raw.businessName, raw.tenantName, raw.companyName))
        : '';

      const rawProp: any = order.legalData?.propertyDetails || order.propertyDetails || raw.propertyDetails || null;
      const hasRealProp = Boolean(
        ((rawProp && typeof rawProp === 'object' && Object.values(rawProp).some((v) => !isValueEmpty(v))) || assembledAddresses.premisesFullAddress) &&
          order.legalData?.includePropertySchedule !== false
      );
      const prop = hasRealProp
        ? {
            ...(rawProp || {}),
            fullAddress: polishAddressLine(
              mergeAddressSegments([
                rawProp?.fullAddress,
                rawProp?.propertyAddress,
                rawProp?.address,
                assembledAddresses.premisesFullAddress
              ])
            )
          }
        : null;
      const aff: any = order.legalData?.affidavitDetails || order.affidavitDetails || raw.affidavitDetails || null;

      const viewStampDutyStr = findAuthoritativeViewField(viewQaEntries, [
        /^stamp\s*(?:duty|paper)\s*(?:value|amount)$/i,
        /^stamp\s*(?:value|amount|duty)$/i,
        /stampdutyvalue|stamppapervalue|stampdutyamount/i
      ]);
      const state = formatPersonProperName(pickVal(order.legalData?.state, nestedCtx.state, order.state, raw.state)) || 'Delhi';
      const duty = (() => {
        for (const cand of [
          nestedCtx.stampDutyValue,
          viewStampDutyStr,
          raw.stampPaperValue,
          raw.stampDutyValue,
          raw.stampDutyAmount,
          raw.stampDuty,
          order.legalData?.stampDutyValue,
          order.legalData?.stampDutyAmount,
          order.stampData?.stampDutyAmount,
          order.stampDutyValue,
          order.stampDutyAmount
        ]) {
          if (cand === undefined || cand === null || cand === '') continue;
          const n = Number(String(cand).replace(/[^0-9.]/g, ''));
          if (Number.isFinite(n) && n > 0) return n;
        }
        return 0;
      })();
      const rawExecDate = pickVal(order.legalData?.executionDate, nestedCtx.executionDate, raw.executionDate);
      const execDate = formatDateDDMMYYYY(rawExecDate) || normalizeDatesInProse(rawExecDate) || getTodayDDMMYYYY();
      const rawExecPlaceVal = formatPersonProperName(pickVal(order.legalData?.executionPlace, nestedCtx.executionPlace, raw.executionPlace, ''));
      const derivedPdfCity = extractCityFromAddress(p1.address || prop?.fullAddress, state);
      const execPlace =
        (rawExecPlaceVal && normalizePdfDedupKey(rawExecPlaceVal) !== normalizePdfDedupKey(state) ? rawExecPlaceVal : '') ||
        derivedPdfCity ||
        state ||
        'New Delhi';
      const execLocComma = formatPlaceAndState(execPlace, state, 'comma');
      const execLocParen = formatPlaceAndState(execPlace, state, 'paren');

      const documentCategoryStr = pickVal(nestedCtx.documentCategory, raw.documentCategory, raw.rentCategory, raw.leaseCategory, prop?.premisesType);
      const purposeOfTenancy = polishUserSubmittedProse(pickVal(raw.purposeOfTenancy, raw.specificPurpose, raw.tenancyPurpose, rawFormData.purposeOfTenancy));
      const stampPaperMode = pickVal(nestedCtx.stampPaperMode, raw.stampPaperMode, raw.stampProcurementMode, raw.procurementMode);
      const stampDutyPaidBy = pickVal(nestedCtx.stampDutyPaidBy, order.stampDutyPaidBy, raw.stampDutyPaidBy, order.stampData?.stampDutyPaidBy);

      const rawOccupants = p2?.occupantDetails ?? raw.occupantDetails ?? raw.familyMemberDetails ?? raw.occupants ?? rawFormData.occupantDetails;
      let formattedOccupants = '';
      if (typeof rawOccupants === 'string') {
        formattedOccupants = rawOccupants.trim();
      } else if (Array.isArray(rawOccupants)) {
        formattedOccupants = rawOccupants
          .map((occ: any, idx: number) => {
            if (typeof occ === 'string') return occ;
            if (occ && typeof occ === 'object') {
              const parts = [occ.name || occ.fullName || `Occupant ${idx + 1}`];
              if (occ.relationship || occ.relation) parts.push(`(${occ.relationship || occ.relation})`);
              if (occ.age) parts.push(`Age: ${occ.age}`);
              if (occ.idNumber || occ.aadhaar) parts.push(`ID: ${occ.idNumber || occ.aadhaar}`);
              return parts.join(' ');
            }
            return '';
          })
          .filter(Boolean)
          .join('; ');
      }

      const rawLeaseCommence = pickVal(prop?.leaseCommencementDate, raw.leaseCommencementDate, raw.commencementDate, raw.startDate);
      const leaseCommencementDate = formatDateDDMMYYYY(rawLeaseCommence) || normalizeDatesInProse(rawLeaseCommence);
      const rawLeaseEnd = pickVal(prop?.leaseEndDate, raw.leaseEndDate, raw.expiryDate, raw.endDate);
      const leaseEndDate = formatDateDDMMYYYY(rawLeaseEnd) || normalizeDatesInProse(rawLeaseEnd);
      const leaseTenure = pickVal(prop?.leaseTenure, prop?.agreementDurationMonths ? `${prop.agreementDurationMonths} Months` : '', raw.leaseTenure, raw.leaseDuration);
      const maintenanceCharges = pickVal(prop?.maintenanceCharges, raw.maintenanceCharges, raw.monthlyMaintenance);

      const isAffidavitDoc = docCategory === 'affidavit';
      const isNocDoc = docCategory === 'noc';
      const isDeclarationDoc = docCategory === 'declaration';
      const isUnilateralDoc = !hasValidP2 && !isBilateralAgreementDoc && (isAffidavitDoc || isNocDoc || isDeclarationDoc || order.legalData?.includeSecondParty === false);

      const submittedWitnesses = (nestedCtx.witnesses || [])
        .map((w, idx) => {
          const rawName = safePdfStr(w.name).trim();
          const hasRealName = Boolean(rawName && !isMissingPlaceholderValue(rawName) && !isGenericRolePlaceholderName(rawName));
          const fatherName = formatPersonProperName(safePdfStr((w as any).fatherName || ''));
          const address = polishAddressLine(w.address || '');
          const phone = safePdfStr(w.phone || '').trim();
          const email = safePdfStr((w as any).email || '').trim();
          const profession = polishUserSubmittedProse(safePdfStr((w as any).profession || ''));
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

      const witnessSel = resolveWitnessSelection(normalizedOrder, submittedWitnesses);
      const effectiveWitnesses = !witnessSel.includeWitnesses
        ? []
        : submittedWitnesses.length > 0
        ? (submittedWitnesses.length === 1 && isBilateralAgreementDoc && witnessSel.explicitlyOptedIn
            ? [
                submittedWitnesses[0],
                { name: 'Witness 2 (Name & Address)', fatherName: '', address: '', phone: '', email: '', profession: '', isBlankSlot: true }
              ]
            : submittedWitnesses)
        : (isBilateralAgreementDoc && witnessSel.explicitlyOptedIn
            ? [
                { name: 'Witness 1 (Name & Address)', fatherName: '', address: '', phone: '', email: '', profession: '', isBlankSlot: true },
                { name: 'Witness 2 (Name & Address)', fatherName: '', address: '', phone: '', email: '', profession: '', isBlankSlot: true }
              ]
            : []);

      const confirmedDeclarationTexts: string[] = [];
      const seenDeclNorm = new Set<string>();
      const pushDeclText = (rawTxt: string) => {
        const cleaned = cleanLegalProseText(rawTxt);
        if (!cleaned || cleaned.length < 10 || isPlatformIndemnityText(cleaned) || isBannedNoiseText(cleaned)) return;
        const nk = normalizePdfDedupKey(cleaned);
        if (!nk || seenDeclNorm.has(nk)) return;
        seenDeclNorm.add(nk);
        confirmedDeclarationTexts.push(cleaned);
      };
      inspection.checkboxes
        .filter((cb) => cb.checked && cb.label && !/^checkbox\s*\d+$/i.test(cb.label.trim()))
        .forEach((cb) => pushDeclText(cb.label));
      viewQaEntries
        .filter((entry) => entry.kind === 'declaration')
        .forEach((entry) => pushDeclText(entry.question));

      // Pre-clean saved/AI clauses first and discard stale generic boilerplate ("a certain original document")
      let rawClausesList: Array<{ id?: string; title?: string; body?: string }> = [];
      if (Array.isArray(order.legalData?.clauses) && order.legalData.clauses.length > 0) {
        rawClausesList = order.legalData.clauses.map((c: any, idx: number) => ({
          id: `ld-${idx}`,
          title: safePdfStr(c?.title || `Clause ${idx + 1}`),
          body: safePdfStr(c?.body || c?.text || c)
        }));
      } else if (Array.isArray(order.clauses) && order.clauses.length > 0) {
        rawClausesList = order.clauses.map((c: any, idx: number) => ({
          id: `ord-${idx}`,
          title: safePdfStr(c?.title || `Clause ${idx + 1}`),
          body: safePdfStr(c?.body || c?.text || c)
        }));
      }
      const cleanedPrebuilt = deduplicateAndCleanClauses(rawClausesList);
      const hasBoilerplateClauses = isGenericBoilerplateClauses(cleanedPrebuilt);
      const prebuiltAiClauses = hasBoilerplateClauses
        ? []
        : refineClausesWithDocumentSpecifics(cleanedPrebuilt, viewQaEntries, {
            docTitle: safeFormTitle,
            pan: p1.pan,
            aadhaar: p1.aadhaar
          });

      const rawPreambleCandidate = safePdfStr(order.legalData?.preambleText);
      const shouldDropPreamble =
        !rawPreambleCandidate.trim() ||
        shouldDiscardPrebuiltPreamble(rawPreambleCandidate, viewDobOrAge || p1.age, hasBoilerplateClauses, {
          relativeName: p1.relativeName,
          address: p1.address,
          fullName: p1.fullName
        });
      let effectivePreambleText = shouldDropPreamble
        ? ''
        : normalizeDatesInProse(polishUserSubmittedProse(cleanLegalProseText(rawPreambleCandidate)));
      if (effectivePreambleText && isAffidavitDoc) {
        effectivePreambleText = effectivePreambleText
          .replace(/\bdeclare\s+on\s+oath\s+at\s+[^,]+(?:,\s*[^,]+)?\s+on\s+this\s+\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\s+as\s+under\s*:?$/i, 'declare on oath as under:')
          .trim();
      }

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
        'totalamountpayableinr', 'totalprice', 'billingamount', 'invoicetotal',
        'selectedplan', 'planselected', 'planname', 'plan', 'plantype', 'planoption',
        'chosenplan', 'pricingplan', 'checkoutplan', 'billingplan', 'orderplan',
        'subscriptionplan', 'notaryplan', 'deliveryplan', 'deliverymode', 'deliverytype',
        'signingmode', 'servicemode', 'servicetype', 'executionmode', 'processingmode',
        'esignmode', 'esigntype', 'esignoption', 'digitalesign', 'onlinewithdigitalesign',
        'packagename', 'selectedpackage', 'checkouttotal', 'ordertotalpaid'
      ]);

      // Extract clean, concise particulars rows (short key-value facts only; narratives go into Clauses)
      const particularsRows: ParticularsRow[] = [];
      const seenPartNorm = new Set<string>();
      const isFreshAi = Boolean(order.legalData?.aiFormatted && Number(order.legalData?.aiDraftVersion || 0) >= 11 && !hasBoilerplateClauses);

      if (Array.isArray(order.legalData?.particularsTable) && order.legalData.particularsTable.length > 0) {
        for (const r of order.legalData.particularsTable) {
          const lbl = cleanLegalProseText(safePdfStr(r?.label));
          const val = polishParticularValue(lbl, safePdfStr(r?.value));
          if (!lbl || !val || isMissingPlaceholderValue(val) || isBannedNoiseKey(lbl) || isBannedNoiseText(val) || isPlatformIndemnityText(val)) continue;
          const nl = normalizePdfDedupKey(lbl);
          if (!nl || seenPartNorm.has(nl) || coreSkipNorms.has(nl)) continue;
          if (!isFreshAi && val.length > 70) continue;
          if (particularsRows.length >= 8) break;
          seenPartNorm.add(nl);
          particularsRows.push({ label: lbl, value: val });
        }
      }

      let searchableText = [
        docTitle,
        effectivePreambleText,
        safePdfStr(order.legalData?.recital),
        safePdfStr(order.legalData?.operativeHeading),
        safePdfStr(order.legalData?.verificationClause),
        safePdfStr(order.legalData?.closingStatement),
        ...prebuiltAiClauses.map((c) => `${c.title} ${c.body}`),
        ...particularsRows.map((r) => `${r.label}: ${r.value}`),
        ...assembledAddresses.assembledList.map((a) => a.fullAddress),
        JSON.stringify(p1),
        p2 ? JSON.stringify(p2) : '',
        prop ? JSON.stringify(prop) : '',
        JSON.stringify(submittedWitnesses),
        aff ? JSON.stringify(aff) : '',
        state,
        duty > 0 ? String(duty) : '',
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
      let searchableNorm = normalizePdfDedupKey(searchableText);

      for (const entry of viewQaEntries) {
        if (entry.kind !== 'field') continue;
        if (assembledAddresses.consumedEntrySignatures.has(entrySignature(entry))) continue;
        if (isBannedNoiseKey(entry.question) || isBannedNoiseKey(entry.key)) continue;
        const nl = normalizePdfDedupKey(entry.question);
        const kl = normalizePdfDedupKey(entry.key);
        if (!nl || seenPartNorm.has(nl) || coreSkipNorms.has(nl) || coreSkipNorms.has(kl)) continue;
        if (isViewEntryCoveredInText(entry, searchableText, searchableNorm)) continue;

        const polishedVal = polishParticularValue(entry.question, entry.answer);
        if (!polishedVal || polishedVal.length > 70 || particularsRows.length >= 8) continue;

        seenPartNorm.add(nl);
        particularsRows.push({ label: entry.question, value: polishedVal });
        searchableText += ` ${entry.question} ${polishedVal}`;
        searchableNorm = normalizePdfDedupKey(searchableText);
      }

      if (particularsRows.length === 0 || !order.legalData?.particularsTable?.length) {
        const pushFallbackRows = (rows: ParticularsRow[]) => {
          for (const r of rows) {
            const nl = normalizePdfDedupKey(r.label);
            if (!nl || seenPartNorm.has(nl) || coreSkipNorms.has(nl)) continue;
            if (r.value.length > 70 || particularsRows.length >= 8) continue;
            const covered = isViewEntryCoveredInText(
              { kind: 'field', pageTitle: '', key: r.label, question: r.label, answer: r.value },
              searchableText,
              searchableNorm
            );
            if (covered) continue;
            seenPartNorm.add(nl);
            particularsRows.push(r);
            searchableText += ` ${r.label} ${r.value}`;
            searchableNorm = normalizePdfDedupKey(searchableText);
          }
        };
        pushFallbackRows(extractCleanParticularsRows(nestedCtx.block4Entries, coreSkipNorms));
        pushFallbackRows(extractCleanParticularsRows(nestedCtx.allCleanFields, coreSkipNorms));
      }

      // Embed uploaded e-Stamp image across Page 1 if available (PNG / JPEG buffer)
      if (isOverlay && stampImageBuffer) {
        try {
          doc.image(stampImageBuffer, 0, 0, { width: 595.28, height: 841.89 });
        } catch {
          // Ignore unsupported image format
        }
      }

      if (isOverlay && !stampImageBuffer) {
        doc.font('Helvetica').fontSize(7.5).fillColor('#94a3b8');
        doc.text('— [e-STAMP CERTIFICATE CONTINUATION AREA] —', activeLeft(), Math.max(24, startY - 18), { align: 'center', width: activeWidth() });
        doc.moveTo(activeLeft(), Math.max(32, startY - 8)).lineTo(595.28 - activeRight(), Math.max(32, startY - 8)).lineWidth(0.5).stroke('#cbd5e1');
      }

      // Title & Statutory Subline
      doc.y = startY;
      doc.x = activeLeft();
      if (isNocDoc) {
        doc.font('Times-Bold').fontSize(10).fillColor('#334155').text('TO WHOMSOEVER IT MAY CONCERN', activeLeft(), doc.y, { align: 'center', width: activeWidth() });
        doc.moveDown(0.2);
      }
      doc.font('Times-Bold').fontSize(13.5).fillColor('#0f172a').text(docTitle, activeLeft(), doc.y, { align: 'center', width: activeWidth() });
      doc.moveDown(0.25);

      const subParts = [
        order.legalData?.statutoryArticle || null,
        state,
        duty > 0 ? `Non-Judicial Stamp Duty: ₹${duty}/-` : null,
        stampDutyPaidBy ? `Paid by ${stampDutyPaidBy}` : null
      ].filter(Boolean);
      if (subParts.length > 0) {
        doc.font('Times-Roman').fontSize(8.8).fillColor('#475569').text(subParts.join(' • '), activeLeft(), doc.y, { align: 'center', width: activeWidth() });
      }
      doc.moveDown(0.6);

      // Single non-duplicative e-Stamp & Execution Summary Table (Standard A4 only)
      const stampDutySummaryText = [
        duty > 0 ? `₹${duty}/-` : '',
        stampDutyPaidBy ? `Paid by ${stampDutyPaidBy}` : '',
        stampPaperMode,
        order.stampData?.uin ? `UIN: ${order.stampData.uin}` : ''
      ]
        .filter(Boolean)
        .join(' • ');

      if (!isOverlay && (stampDutySummaryText || order.stampData?.uin)) {
        const secondPartySummary = hasValidP2 && p2
          ? `${p2.fullName} (${roleLabels.party2Short})`
          : isNocDoc && nocRecipientName
          ? `${nocRecipientName} (Permitted Applicant)`
          : '';
        drawBorderedRows([
          { label: isAffidavitDoc ? 'Purchased By / Deponent' : isNocDoc ? 'Purchased By / Issuer' : 'Purchased By / First Party', value: p1.fullName },
          { label: 'Description of Document', value: `${docTitle}${order.legalData?.statutoryArticle ? ` (${order.legalData.statutoryArticle})` : ''}` },
          ...(secondPartySummary ? [{ label: 'Second Party', value: secondPartySummary }] : []),
          ...(stampDutySummaryText ? [{ label: 'Stamp Duty & Paid By', value: stampDutySummaryText }] : [])
        ]);
      }

      // Preamble & Parties (Strict 4-Category Routing)
      ensurePageSpace(60);
      const p1EntityType = stripOuterParens(p1.entityType);
      const p1Designation = stripOuterParens(p1.designation);
      const p2EntityType = p2 ? stripOuterParens(p2.entityType) : '';
      const p2Designation = p2 ? stripOuterParens(p2.designation) : '';
      if (isAffidavitDoc) {
        const openingSentence = cleanLegalProseText(
          pickVal(effectivePreambleText) ||
            `I, ${p1.fullName}${p1EntityType ? ` (${p1EntityType})` : ''}${p1.relativeName ? `, ${p1.relationshipType} ${p1.relativeName}` : ''}${p1.age ? `, ${formatAgeOrDobSegment(p1.age)}` : ''}${p1.pan ? `, holding PAN ${p1.pan}` : ''}${p1.aadhaar ? `, Aadhaar No. ${p1.aadhaar.length <= 4 ? `XXXX-XXXX-${p1.aadhaar}` : p1.aadhaar}` : ''}${p1.address ? `, residing at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - ${p1.pincode}` : ''}` : ''}${p1.phone ? ` (Mob: ${p1.phone})` : ''}${p1.email ? ` (Email: ${p1.email})` : ''}, do hereby solemnly affirm and declare on oath as under:`
        );
        doc.font('Times-Roman').fontSize(10).fillColor('#1e293b').text(openingSentence, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
        doc.moveDown(0.65);
      } else if (isNocDoc) {
        const nocIntro = cleanLegalProseText(
          pickVal(effectivePreambleText) ||
            `I, ${p1.fullName}${p1EntityType ? ` (${p1EntityType})` : ''}${p1.relativeName ? `, ${p1.relationshipType} ${p1.relativeName}` : ''}${p1.age ? `, ${formatAgeOrDobSegment(p1.age)}` : ''}${p1.pan ? `, holding PAN ${p1.pan}` : ''}${p1.address ? `, owner / authorized signatory residing at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - ${p1.pincode}` : ''}` : ''}${p1.phone ? ` (Mob: ${p1.phone})` : ''}, do hereby issue this No Objection Certificate at ${execLocComma} on this ${execDate}${nocRecipientName ? ` in favour of ${nocRecipientName}` : ''}${prop?.fullAddress ? ` in respect of premises situated at ${prop.fullAddress}` : ''}, and confirm as follows:`
        );
        doc.font('Times-Roman').fontSize(10).fillColor('#1e293b').text(nocIntro, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
        doc.moveDown(0.65);
      } else if (isUnilateralDoc) {
        const declIntro = cleanLegalProseText(
          pickVal(effectivePreambleText) ||
            `I, ${p1.fullName}${p1EntityType ? ` (${p1EntityType})` : ''}${p1.relativeName ? `, ${p1.relationshipType} ${p1.relativeName}` : ''}${p1.age ? `, ${formatAgeOrDobSegment(p1.age)}` : ''}${p1.pan ? `, PAN: ${p1.pan}` : ''}${p1.address ? `, residing at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - ${p1.pincode}` : ''}` : ''}${p1.phone ? `, Mobile: ${p1.phone}` : ''}${p1.email ? `, Email: ${p1.email}` : ''}, do hereby execute and declare this ${docTitle} at ${execLocComma} on this ${execDate} as follows:`
        );
        doc.font('Times-Roman').fontSize(10).fillColor('#1e293b').text(declIntro, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
        doc.moveDown(0.65);
      } else {
        const preambleStr = cleanLegalProseText(
          pickVal(effectivePreambleText) ||
            `THIS ${docTitle} is made and executed at ${execLocParen} on this ${execDate}${prop && leaseCommencementDate && leaseCommencementDate !== execDate ? ` (with tenancy effective from ${leaseCommencementDate}${leaseTenure ? ` for a tenure of ${leaseTenure}` : ''})` : ''}${duty > 0 ? ` (Non-Judicial Stamp Duty: ₹${duty}/-${stampDutyPaidBy ? `, paid by ${stampDutyPaidBy}` : ''})` : ''}${hasValidP2 ? ', BETWEEN:' : ':'}`
        );
        doc.font('Times-Roman').fontSize(10).fillColor('#1e293b').text(preambleStr, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
        doc.moveDown(0.5);

        ensurePageSpace(65);
        const p1Parts: string[] = [p1.fullName];
        if (p1EntityType) p1Parts.push(`(${p1EntityType})`);
        if (p1.gstin) p1Parts.push(`GSTIN: ${p1.gstin}`);
        if (p1.cin) p1Parts.push(`CIN: ${p1.cin}`);
        if (p1.authorizedSignatory) {
          p1Parts.push(`represented by its Authorized Signatory ${p1.authorizedSignatory}${p1Designation ? ` (${p1Designation})` : ''}`);
        }
        if (p1.relativeName) p1Parts.push(`${p1.relationshipType} ${p1.relativeName}`);
        if (p1.age) p1Parts.push(formatAgeOrDobSegment(p1.age));
        if (p1.pan) p1Parts.push(`PAN: ${p1.pan}`);
        if (p1.aadhaar) p1Parts.push(`Aadhaar No.: ${p1.aadhaar.length <= 4 ? `XXXX-XXXX-${p1.aadhaar}` : p1.aadhaar}`);
        if (p1.phone) p1Parts.push(`Mobile: ${p1.phone}`);
        if (p1.email) p1Parts.push(`Email: ${p1.email}`);
        if (p1.address) p1Parts.push(`residing / having address at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - PIN: ${p1.pincode}` : ''}`);
        if (p1.signedByPoa || p1.poaHolderName) p1Parts.push(`acting through Power of Attorney Holder: ${p1.poaHolderName || 'Authorized POA Holder'}`);
        if (p1.propertyOwnershipProofType) p1Parts.push(`Ownership Proof: ${p1.propertyOwnershipProofType}`);

        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(`${roleLabels.party1Full}:`, activeLeft(), doc.y, { width: activeWidth() });
        doc.font('Times-Roman').fontSize(9.5).fillColor('#334155').text(
          `${p1Parts.join(', ')} (hereinafter referred to as the "${roleLabels.party1Full}", which expression shall include their legal heirs, executors, and administrators)${hasValidP2 ? ';' : '.'}`,
          activeLeft(),
          doc.y,
          { width: activeWidth(), align: 'justify' }
        );
        doc.moveDown(0.45);

        if (hasValidP2 && p2) {
          ensurePageSpace(65);
          doc.font('Times-Bold').fontSize(9).fillColor('#475569').text('AND', activeLeft(), doc.y, { align: 'center', width: activeWidth() });
          doc.moveDown(0.2);

          const p2Parts: string[] = [p2.fullName || roleLabels.party2Short];
          if (p2EntityType) p2Parts.push(`(${p2EntityType})`);
          if (p2.gstin) p2Parts.push(`GSTIN: ${p2.gstin}`);
          if (p2.cin) p2Parts.push(`CIN: ${p2.cin}`);
          if (p2.authorizedSignatory) {
            p2Parts.push(`represented by its Authorized Signatory ${p2.authorizedSignatory}${p2Designation ? ` (${p2Designation})` : ''}`);
          }
          if (p2.relativeName) p2Parts.push(`${p2.relationshipType} ${p2.relativeName}`);
          if (p2.age) p2Parts.push(formatAgeOrDobSegment(p2.age));
          if (p2.pan) p2Parts.push(`PAN: ${p2.pan}`);
          if (p2.aadhaar) p2Parts.push(`Aadhaar No.: ${p2.aadhaar.length <= 4 ? `XXXX-XXXX-${p2.aadhaar}` : p2.aadhaar}`);
          if (p2.phone) p2Parts.push(`Mobile: ${p2.phone}`);
          if (p2.email) p2Parts.push(`Email: ${p2.email}`);
          if (p2.address) p2Parts.push(`residing / having address at ${p2.address}${p2.pincode && !String(p2.address).includes(p2.pincode) ? ` - PIN: ${p2.pincode}` : ''}`);
          if (formattedOccupants) p2Parts.push(`Permitted Occupants: ${formattedOccupants}`);

          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(`${roleLabels.party2Full}:`, activeLeft(), doc.y, { width: activeWidth() });
          doc.font('Times-Roman').fontSize(9.5).fillColor('#334155').text(
            `${p2Parts.join(', ')} (hereinafter referred to as the "${roleLabels.party2Full}", which expression shall include their permitted successors and assigns).`,
            activeLeft(),
            doc.y,
            { width: activeWidth(), align: 'justify' }
          );
          doc.moveDown(0.6);
        }
      }

      // Recitals (Agreement WHEREAS or AI Recital)
      if (prop && !isAffidavitDoc && !isNocDoc) {
        ensurePageSpace(70);
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('RECITALS (WHEREAS):', activeLeft(), doc.y, { width: activeWidth() });
        doc.font('Times-Roman').fontSize(9.5).fillColor('#334155');
        doc.text(
          `A. The First Party is the lawful owner${p1.propertyOwnershipProofType ? ` (evidenced by ${p1.propertyOwnershipProofType})` : ''} and in possession of the premises situated at ${prop.fullAddress || 'the scheduled premises'}${prop.premisesType || documentCategoryStr ? ` (${prop.premisesType || documentCategoryStr})` : ''}.`,
          activeLeft(),
          doc.y,
          { width: activeWidth(), align: 'justify' }
        );
        doc.moveDown(0.2);
        doc.text(
          `B. The Second Party has agreed to take the said premises on ${/license/i.test(roleLabels.party2Short) ? 'leave and license' : 'lease/tenancy'}${purposeOfTenancy ? ` for ${purposeOfTenancy}` : ''}${leaseCommencementDate ? `, commencing from ${leaseCommencementDate}` : ''}${leaseEndDate ? ` until ${leaseEndDate}` : ''}${leaseTenure ? ` (tenure: ${leaseTenure})` : ''}, on the terms recorded hereinafter.`,
          activeLeft(),
          doc.y,
          { width: activeWidth(), align: 'justify' }
        );
        doc.moveDown(0.55);
      } else if (order.legalData?.recital && String(order.legalData.recital).trim() && !isAffidavitDoc) {
        const cleanRec = normalizeDatesInProse(cleanLegalProseText(String(order.legalData.recital)));
        if (cleanRec) {
          ensurePageSpace(55);
          if (!isUnilateralDoc && !isNocDoc) {
            doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('RECITALS (WHEREAS):', activeLeft(), doc.y, { width: activeWidth() });
          }
          doc.font('Times-Roman').fontSize(9.5).fillColor('#334155').text(cleanRec, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
          doc.moveDown(0.55);
        }
      }

      // Schedule / Bordered Particulars Table (Property, Gadget, Vehicle, Name Change, etc.)
      const scheduleRows: ParticularsRow[] = [];
      if (prop) {
        if (prop.fullAddress) scheduleRows.push({ label: 'Scheduled Premises', value: safePdfStr(prop.fullAddress) });
        if (!isValueEmpty(prop.monthlyRentOrConsideration)) scheduleRows.push({ label: 'Monthly Rent / Consideration', value: `₹${prop.monthlyRentOrConsideration}/-` });
        if (!isValueEmpty(prop.securityDeposit)) scheduleRows.push({ label: 'Security Deposit', value: `₹${prop.securityDeposit}/-` });
        if (leaseTenure) scheduleRows.push({ label: 'Tenure / Duration', value: leaseTenure });
        if (leaseCommencementDate) scheduleRows.push({ label: 'Commencement Date', value: leaseCommencementDate });
        if (leaseEndDate) scheduleRows.push({ label: 'Expiry Date', value: leaseEndDate });
        if (maintenanceCharges) scheduleRows.push({ label: 'Maintenance Charges', value: maintenanceCharges });
        if (!isValueEmpty(prop.lockInPeriodMonths)) scheduleRows.push({ label: 'Lock-In Period', value: `${prop.lockInPeriodMonths} Months` });
        if (!isValueEmpty(prop.noticePeriodDays)) scheduleRows.push({ label: 'Notice Period', value: `${prop.noticePeriodDays} Days` });
        if (!isValueEmpty(prop.utilityChargesBorneBy)) scheduleRows.push({ label: 'Utilities Borne By', value: safePdfStr(prop.utilityChargesBorneBy) });
      }
      const seenScheduleNorm = new Set(scheduleRows.map((r) => normalizePdfDedupKey(r.label)));
      particularsRows.forEach((r) => {
        const nl = normalizePdfDedupKey(r.label);
        if (!seenScheduleNorm.has(nl)) {
          seenScheduleNorm.add(nl);
          scheduleRows.push(r);
        }
      });
      if (scheduleRows.length > 0) {
        drawBorderedRows(scheduleRows, prop ? 'SCHEDULE OF PREMISES & COMMERCIAL PARTICULARS:' : 'SCHEDULE OF MATERIAL PARTICULARS:');
      }

      // Operative Heading
      ensurePageSpace(50);
      const defaultOpHeading = isAffidavitDoc
        ? 'STATEMENT ON OATH:'
        : isNocDoc
        ? 'CONDITIONS & CONFIRMATION OF NO OBJECTION:'
        : isDeclarationDoc
        ? 'DECLARATION & UNDERTAKINGS:'
        : 'NOW THIS AGREEMENT WITNESSETH AS UNDER:';
      doc.font('Times-Bold').fontSize(10).fillColor('#0f172a').text(
        cleanLegalProseText(pickVal(order.legalData?.operativeHeading)) || defaultOpHeading,
        activeLeft(),
        doc.y,
        { width: activeWidth() }
      );
      doc.moveDown(0.45);

      // Clauses / Statements (AI-formatted reconciled with View fields/declarations OR fact-woven fallback)
      let clausesToPrint = prebuiltAiClauses;

      if (clausesToPrint.length > 0) {
        let coveredText = [
          ...clausesToPrint.map((c) => `${c.title} ${c.body}`),
          ...particularsRows.map((r) => `${r.label} ${r.value}`),
          ...assembledAddresses.assembledList.map((a) => a.fullAddress),
          effectivePreambleText,
          safePdfStr(order.legalData?.recital),
          JSON.stringify(p1),
          p2 ? JSON.stringify(p2) : '',
          prop ? JSON.stringify(prop) : '',
          JSON.stringify(submittedWitnesses),
          aff ? JSON.stringify(aff) : '',
          state,
          duty > 0 ? String(duty) : '',
          stampDutyPaidBy,
          stampPaperMode,
          documentCategoryStr
        ].join(' ');
        let coveredNorm = normalizePdfDedupKey(coveredText);
        const extraClauses: Array<{ id?: string; title?: string; body?: string }> = [];

        for (const entry of viewQaEntries) {
          if (entry.kind !== 'field') continue;
          if (assembledAddresses.consumedEntrySignatures.has(entrySignature(entry))) continue;
          if (isBannedNoiseKey(entry.question) || isBannedNoiseKey(entry.key)) continue;
          if (VIEW_CORE_PERSON_PROP_NORMS.has(normalizePdfDedupKey(entry.key)) || VIEW_CORE_PERSON_PROP_NORMS.has(normalizePdfDedupKey(entry.question))) {
            continue;
          }
          if (isViewEntryCoveredInText(entry, coveredText, coveredNorm)) continue;
          const synthesized = synthesizeNaturalClauseFromEntry(entry, docCategory);
          if (!synthesized) continue;
          extraClauses.push({
            id: `view-field-${extraClauses.length + 1}`,
            title: synthesized.title,
            body: synthesized.body
          });
          coveredText += ` ${entry.question} ${entry.answer} ${synthesized.body}`;
          coveredNorm = normalizePdfDedupKey(coveredText);
        }

        for (const declText of confirmedDeclarationTexts) {
          const entry = { kind: 'declaration' as const, pageTitle: '', key: declText, question: declText, answer: 'Confirmed' };
          if (isViewEntryCoveredInText(entry, coveredText, coveredNorm)) continue;
          const bodyStr = isAffidavitDoc && !/^(that|i)\b/i.test(declText)
            ? `That ${declText.charAt(0).toLowerCase()}${declText.slice(1)}`
            : declText;
          extraClauses.push({
            id: `view-decl-${extraClauses.length + 1}`,
            title: derivePdfTopicTitle(declText, docCategory),
            body: bodyStr
          });
          coveredText += ` ${bodyStr}`;
          coveredNorm = normalizePdfDedupKey(coveredText);
        }

        if (extraClauses.length > 0) {
          clausesToPrint = deduplicateAndCleanClauses([...clausesToPrint, ...extraClauses]);
        }
        clausesToPrint = refineClausesWithDocumentSpecifics(clausesToPrint, viewQaEntries, {
          docTitle: safeFormTitle,
          pan: p1.pan,
          aadhaar: p1.aadhaar
        });
      }

      if (clausesToPrint.length === 0) {
        clausesToPrint = buildRichCategoryFallbackClauses({
          docCategory,
          docTitle: safeFormTitle,
          party1Name: p1.fullName,
          party1Address: p1.address,
          nocRecipientName,
          purpose: nestedCtx.purpose,
          execPlace,
          propAddress: prop?.fullAddress,
          affidavit: aff
            ? {
                oldName: aff.oldName,
                newName: aff.newName,
                reasonForAffidavit: aff.reasonForAffidavit,
                gapDuration: aff.gapDuration,
                educationalInstitution: aff.educationalInstitution,
                declarationStatements: Array.isArray(aff.declarationStatements) ? aff.declarationStatements : undefined
              }
            : undefined,
          particularsRows,
          viewQaEntries,
          confirmedDeclarationTexts,
          actReference: order.legalData?.statutoryArticle
        });
      }

      clausesToPrint = refineClausesWithDocumentSpecifics(
        clausesToPrint.map((cl) => ({
          ...cl,
          title: polishUserSubmittedProse(normalizeDatesInProse(cl.title || '')),
          body: polishUserSubmittedProse(normalizeDatesInProse(cl.body || ''))
        })),
        viewQaEntries,
        {
          docTitle: safeFormTitle,
          pan: p1.pan,
          aadhaar: p1.aadhaar
        }
      );

      clausesToPrint.forEach((cl, index) => {
        const cleanTitleStr = polishUserSubmittedProse(
          String(cl.title || '').replace(/^(?:\s*(?:clause|covenant|affirmation|para(?:graph)?)?\s*\d+\s*[.):\-–—]+\s*)+/i, '').trim()
        );
        const hasTitle = Boolean(cleanTitleStr && !/^clause\s*\d+$/i.test(cleanTitleStr));
        const body = polishUserSubmittedProse(
          String(cl.body || '').replace(/^(?:\s*(?:clause|covenant|affirmation|para(?:graph)?)?\s*\d+\s*[.):\-–—]+\s*)+/i, '').trim()
        );
        const approxH = Math.max(30, Math.ceil((cleanTitleStr.length + body.length) / 72) * 14 + 16);
        ensurePageSpace(Math.min(110, approxH));
        if (hasTitle) {
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(`${index + 1}. ${cleanTitleStr}`, activeLeft(), doc.y, { width: activeWidth(), lineGap: 1.5 });
          doc.font('Times-Roman').fontSize(9.5).fillColor('#1e293b').text(body, activeLeft(), doc.y + 1, { align: 'justify', width: activeWidth(), lineGap: 2 });
        } else {
          doc.font('Times-Roman').fontSize(9.5).fillColor('#1e293b').text(`${index + 1}. ${body}`, activeLeft(), doc.y, { align: 'justify', width: activeWidth(), lineGap: 2 });
        }
        doc.moveDown(0.45);
      });

      // Mandatory Verification Paragraph (Strictly synced to final clausesToPrint.length)
      const verClauseText = syncVerificationClauseCount(
        !hasBoilerplateClauses ? order.legalData?.verificationClause || '' : '',
        clausesToPrint.length,
        docCategory,
        nestedCtx.verificationPlace || execPlace,
        state,
        nestedCtx.verificationDate || execDate
      );
      if (verClauseText && (isAffidavitDoc || isDeclarationDoc)) {
        ensurePageSpace(55);
        doc.moveDown(0.25);
        doc.font('Times-Roman').fontSize(9.5).fillColor('#1e293b').text(verClauseText, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
        doc.moveDown(0.5);
      }

      // Closing & Signatures (never repeats Verification location & date on Affidavits)
      ensurePageSpace(115);
      doc.moveDown(0.4);
      const hasBilateralSig = Boolean((hasValidP2 && p2) || isBilateralAgreementDoc);
      const defaultClosing = isAffidavitDoc
        ? 'Solemnly affirmed and signed by the Deponent.'
        : isNocDoc
        ? `Issued and signed by the Owner / Issuer at ${execLocComma} on this ${execDate}.`
        : effectiveWitnesses.length > 0 && hasBilateralSig
        ? `IN WITNESS WHEREOF, the First Party (${roleLabels.party1Short}) and the Second Party (${roleLabels.party2Short}) have set their respective hands hereunto at ${execLocComma} on this ${execDate} in the presence of the witnesses named below.`
        : hasBilateralSig
        ? `IN WITNESS WHEREOF, the First Party (${roleLabels.party1Short}) and the Second Party (${roleLabels.party2Short}) have executed and signed this Agreement at ${execLocComma} on this ${execDate}.`
        : `IN WITNESS WHEREOF, the Declarant has signed and executed this instrument at ${execLocComma} on this ${execDate}.`;

      const rawClosingPdf = cleanLegalProseText(pickVal(order.legalData?.closingStatement));
      const strippedClosingPdf =
        effectiveWitnesses.length === 0 && rawClosingPdf
          ? rawClosingPdf
              .replace(/,?\s*in the presence of the (?:following )?witnesses(?:\s*named\s*below)?\s*:?/gi, '')
              .replace(/\s+\./g, '.')
              .trim()
          : rawClosingPdf;
      const effectiveClosingPdf =
        isAffidavitDoc && (!strippedClosingPdf || /\bon\s+(?:this\s+)?\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/i.test(strippedClosingPdf) || /\bat\s+/i.test(strippedClosingPdf))
          ? 'Solemnly affirmed and signed by the Deponent.'
          : strippedClosingPdf || defaultClosing;
      const closingStatement = normalizeDatesInProse(effectiveClosingPdf);
      doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(closingStatement, activeLeft(), doc.y, { width: activeWidth(), align: 'justify' });
      doc.moveDown(1.8);

      const sigY = doc.y;
      const curLeft = activeLeft();
      const curRightEdge = 595.28 - activeRight();
      const curWidth = activeWidth();
      let afterSigY = sigY + 48;

      if (hasBilateralSig) {
        const colW = Math.min(185, Math.round(curWidth * 0.44));
        doc.moveTo(curLeft, sigY + 15).lineTo(curLeft + colW, sigY + 15).lineWidth(0.8).stroke('#334155');
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(p1.fullName, curLeft, sigY + 21, { width: colW });
        let p1SigEndY = doc.y + 1;
        if (p1.authorizedSignatory) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(
            `Auth. Signatory: ${p1.authorizedSignatory}${p1.designation ? ` (${p1.designation})` : ''}`,
            curLeft,
            p1SigEndY,
            { width: colW }
          );
          p1SigEndY = doc.y + 1;
        }
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text(roleLabels.party1Full, curLeft, p1SigEndY, { width: colW });
        p1SigEndY = doc.y;

        doc.moveTo(curRightEdge - colW, sigY + 15).lineTo(curRightEdge, sigY + 15).lineWidth(0.8).stroke('#334155');
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(p2?.fullName || roleLabels.party2Short, curRightEdge - colW, sigY + 21, { align: 'right', width: colW });
        let p2SigEndY = doc.y + 1;
        if (p2?.authorizedSignatory) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(
            `Auth. Signatory: ${p2.authorizedSignatory}${p2.designation ? ` (${p2.designation})` : ''}`,
            curRightEdge - colW,
            p2SigEndY,
            { align: 'right', width: colW }
          );
          p2SigEndY = doc.y + 1;
        }
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text(roleLabels.party2Full, curRightEdge - colW, p2SigEndY, { align: 'right', width: colW });
        p2SigEndY = doc.y;
        afterSigY = Math.max(afterSigY, p1SigEndY, p2SigEndY);
      } else {
        const sigW = Math.min(200, curWidth);
        doc.moveTo(curRightEdge - sigW, sigY + 15).lineTo(curRightEdge, sigY + 15).lineWidth(0.8).stroke('#334155');
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(p1.fullName, curRightEdge - sigW, sigY + 21, { align: 'center', width: sigW });
        let p1SigEndY = doc.y + 1;
        if (p1.authorizedSignatory) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(
            `Auth. Signatory: ${p1.authorizedSignatory}${p1.designation ? ` (${p1.designation})` : ''}`,
            curRightEdge - sigW,
            p1SigEndY,
            { align: 'center', width: sigW }
          );
          p1SigEndY = doc.y + 1;
        }
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text(roleLabels.party1Full, curRightEdge - sigW, p1SigEndY, { align: 'center', width: sigW });
        afterSigY = Math.max(afterSigY, doc.y);
      }

      // Witnesses — rendered ONLY when witnesses are submitted or explicitly opted-in
      if (effectiveWitnesses.length > 0) {
        doc.y = Math.max(sigY + 55, afterSigY + 12);
        ensurePageSpace(65);
        const witnessRows = effectiveWitnesses.map((w, idx) => ({
          label: `${idx + 1}. ${w.name}${w.fatherName ? `\nS/o / D/o / W/o: ${w.fatherName}` : ''}`,
          value: w.isBlankSlot
            ? 'Signature: ______________________'
            : `${[
                w.address,
                w.phone ? `Tel: ${w.phone}` : '',
                w.email ? `Email: ${w.email}` : '',
                w.profession ? `Profession: ${w.profession}` : ''
              ].filter(Boolean).join(' • ') || 'Attesting Witness'}   |   Signature: ______________`
        }));
        drawBorderedRows(witnessRows, 'WITNESSES:');
      }

      // Add multi-page footers cleanly across every generated page (never prints internal cot_har_ order IDs)
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.moveTo(45, 798).lineTo(550, 798).lineWidth(0.5).stroke('#e2e8f0');
        doc.font('Helvetica').fontSize(7).fillColor('#64748b').text(
          `${safeFormTitle} • Page ${i + 1} of ${range.count}`,
          45,
          804,
          { align: 'center', width: 505, lineBreak: false }
        );
        doc.page.margins.bottom = savedBottomMargin;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Uploads a raw buffer (PDF or file) to Cloudinary or falls back to local static serving.
 * All credentials strictly read from process.env with NO hardcoded fallbacks.
 */
export async function uploadPdfToCloudinary(
  pdfBuffer: Buffer,
  orderId: string,
  fileName: string = 'legal_document.pdf'
): Promise<{ success: boolean; url: string; provider: string; publicId?: string; error?: string }> {
  const creds = getCloudinaryCredentials();

  if (creds) {
    try {
      const { cloudName, apiKey, apiSecret } = creds;
      const timestamp = Math.round(Date.now() / 1000);
      const publicId = `ctc_${orderId}_${timestamp}`;
      const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

      const formData = new FormData();
      const base64Pdf = `data:application/pdf;base64,${pdfBuffer.toString('base64')}`;
      formData.append('file', base64Pdf);
      formData.append('api_key', apiKey);
      formData.append('timestamp', String(timestamp));
      formData.append('public_id', publicId);
      formData.append('signature', signature);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`, {
        method: 'POST',
        body: formData
      });

      const json = await res.json();
      if (json.secure_url || json.url) {
        return {
          success: true,
          url: json.secure_url || json.url,
          provider: 'Cloudinary Cloud Storage',
          publicId: json.public_id
        };
      }
    } catch (err: any) {
      console.warn('Cloudinary upload error, using local secure document store:', err.message);
    }
  }

  // Local static file store
  try {
    const safeName = `ctc_${orderId}_${Date.now()}.pdf`;
    const localFilePath = path.join(LOCAL_DOCS_DIR, safeName);
    fs.writeFileSync(localFilePath, pdfBuffer);

    return {
      success: true,
      url: `/uploads/documents/${safeName}`,
      provider: 'Secure Document Store'
    };
  } catch (err: any) {
    return {
      success: true,
      url: `data:application/pdf;base64,${pdfBuffer.toString('base64')}`,
      provider: 'Direct Inline Store'
    };
  }
}

export interface UploadedFileRecord {
  name: string;
  url: string;
  mimeType: string;
  kind: 'pdf' | 'image' | 'file';
  provider: string;
}

function inferMimeAndExtension(dataStr: string, hintName?: string, hintMime?: string): { mimeType: string; ext: string; kind: 'pdf' | 'image' | 'file'; rawBase64: string } {
  const dataUriMatch = dataStr.match(/^data:([^;]+);base64,(.+)$/s);
  let mimeType = hintMime || '';
  let rawBase64 = dataStr;

  if (dataUriMatch) {
    mimeType = dataUriMatch[1].toLowerCase().trim();
    rawBase64 = dataUriMatch[2].replace(/\s+/g, '');
  } else {
    rawBase64 = dataStr.replace(/\s+/g, '');
    // Detect magic bytes if raw base64
    if (!mimeType) {
      if (rawBase64.startsWith('JVBERi0')) mimeType = 'application/pdf';
      else if (rawBase64.startsWith('/9j/')) mimeType = 'image/jpeg';
      else if (rawBase64.startsWith('iVBORw0KGgo')) mimeType = 'image/png';
      else if (rawBase64.startsWith('UklGR')) mimeType = 'image/webp';
      else if (rawBase64.startsWith('R0lGOD')) mimeType = 'image/gif';
    }
  }

  const lowerName = (hintName || '').toLowerCase();
  if (!mimeType && lowerName.endsWith('.pdf')) mimeType = 'application/pdf';
  if (!mimeType && (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg'))) mimeType = 'image/jpeg';
  if (!mimeType && lowerName.endsWith('.png')) mimeType = 'image/png';
  if (!mimeType && lowerName.endsWith('.webp')) mimeType = 'image/webp';

  let ext = 'bin';
  let kind: 'pdf' | 'image' | 'file' = 'file';

  if (mimeType === 'application/pdf' || lowerName.endsWith('.pdf')) {
    mimeType = 'application/pdf';
    ext = 'pdf';
    kind = 'pdf';
  } else if (mimeType.startsWith('image/')) {
    kind = 'image';
    const sub = mimeType.split('/')[1]?.split('+')[0] || 'png';
    ext = sub === 'jpeg' ? 'jpg' : sub;
  } else if (mimeType === 'application/msword' || lowerName.endsWith('.doc')) {
    ext = 'doc';
  } else if (mimeType.includes('wordprocessingml') || lowerName.endsWith('.docx')) {
    ext = 'docx';
  } else if (lowerName.includes('.')) {
    ext = lowerName.split('.').pop() || 'bin';
  } else {
    mimeType = mimeType || 'application/octet-stream';
  }

  return { mimeType, ext, kind, rawBase64 };
}

function classifyUrlKind(url: string, hintName?: string, hintMime?: string): { mimeType: string; kind: 'pdf' | 'image' | 'file' } {
  const target = `${url} ${hintName || ''} ${hintMime || ''}`.toLowerCase();
  if (target.includes('application/pdf') || target.includes('.pdf')) {
    return { mimeType: 'application/pdf', kind: 'pdf' };
  }
  if (
    target.includes('image/') ||
    target.includes('.png') ||
    target.includes('.jpg') ||
    target.includes('.jpeg') ||
    target.includes('.webp') ||
    target.includes('.gif')
  ) {
    return { mimeType: hintMime || 'image/jpeg', kind: 'image' };
  }
  return { mimeType: hintMime || 'application/octet-stream', kind: 'file' };
}

/**
 * Uploads an image/PDF/document file (base64 data URI, raw base64, or URL) to Cloudinary
 * or stores locally in /public/uploads/documents/ or /public/uploads/media/.
 */
export async function uploadMediaToCloudinary(
  mediaData: string,
  publicIdPrefix: string,
  options?: { fileName?: string; mimeType?: string }
): Promise<{ success: boolean; url: string; provider: string; mimeType?: string; kind?: 'pdf' | 'image' | 'file' }> {
  if (!mediaData || typeof mediaData !== 'string') {
    return { success: false, url: '', provider: 'none' };
  }

  const trimmed = mediaData.trim();

  // If already an HTTP URL or local /uploads/ path, return as-is
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/uploads/')) {
    const classified = classifyUrlKind(trimmed, options?.fileName, options?.mimeType);
    return {
      success: true,
      url: trimmed,
      provider: trimmed.startsWith('/uploads/') ? 'Local Store' : 'External Remote URL',
      mimeType: classified.mimeType,
      kind: classified.kind
    };
  }

  const { mimeType, ext, kind, rawBase64 } = inferMimeAndExtension(trimmed, options?.fileName, options?.mimeType);

  const creds = getCloudinaryCredentials();

  if (creds) {
    try {
      const { cloudName, apiKey, apiSecret } = creds;
      const timestamp = Math.round(Date.now() / 1000);
      const publicId = `${publicIdPrefix}_${timestamp}`;
      const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

      const uploadDataUri = trimmed.startsWith('data:')
        ? trimmed
        : `data:${mimeType};base64,${rawBase64}`;

      const formData = new FormData();
      formData.append('file', uploadDataUri);
      formData.append('api_key', apiKey);
      formData.append('timestamp', String(timestamp));
      formData.append('public_id', publicId);
      formData.append('signature', signature);

      const resourceType = kind === 'image' ? 'image' : 'raw';
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
        method: 'POST',
        body: formData
      });

      const json = await res.json();
      if (json.secure_url || json.url) {
        return {
          success: true,
          url: json.secure_url || json.url,
          provider: 'Cloudinary Cloud Storage',
          mimeType,
          kind
        };
      }
    } catch (err: any) {
      console.warn('Cloudinary media upload failed, using local store:', err.message);
    }
  }

  // Local storage fallback (documents for PDFs/files, media for images)
  try {
    const safePrefix = publicIdPrefix.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeName = `${safePrefix}_${Date.now()}.${ext}`;
    const targetDir = kind === 'image' ? LOCAL_MEDIA_DIR : LOCAL_DOCS_DIR;
    const urlBase = kind === 'image' ? '/uploads/media' : '/uploads/documents';
    const localFilePath = path.join(targetDir, safeName);
    fs.writeFileSync(localFilePath, Buffer.from(rawBase64, 'base64'));

    return {
      success: true,
      url: `${urlBase}/${safeName}`,
      provider: kind === 'image' ? 'Local Media Store' : 'Secure Document Store',
      mimeType,
      kind
    };
  } catch {
    return {
      success: true,
      url: trimmed.startsWith('data:') ? trimmed : `data:${mimeType};base64,${rawBase64}`,
      provider: 'Inline Media',
      mimeType,
      kind
    };
  }
}

/**
 * Recursively scans order payload for any photo/image/PDF/file/attachment fields,
 * uploads them to Cloudinary (or local store), and populates URLs & uploadedFiles.
 */
export async function processOrderMedia(
  orderData: any,
  orderId: string
): Promise<{ photoUrl: string | null; mediaUrls: string[]; uploadedFiles: UploadedFileRecord[] }> {
  const mediaUrls: string[] = [];
  const uploadedFiles: UploadedFileRecord[] = [];
  let primaryPhotoUrl: string | null = null;
  let counter = 0;

  const registerFile = (name: string, url: string, mimeType: string, kind: 'pdf' | 'image' | 'file', provider: string) => {
    if (!url) return;
    if (!mediaUrls.includes(url)) {
      mediaUrls.push(url);
    }
    if (!uploadedFiles.some((f) => f.url === url)) {
      uploadedFiles.push({ name, url, mimeType, kind, provider });
    }
    if (kind === 'image' && !primaryPhotoUrl) {
      primaryPhotoUrl = url;
    }
  };

  const isUploadableString = (val: unknown): val is string => {
    if (typeof val !== 'string') return false;
    const s = val.trim();
    if (!s) return false;
    if (s.startsWith('data:') && s.includes(';base64,')) return true;
    if (s.startsWith('http://') || s.startsWith('https://')) {
      return /\.(pdf|png|jpe?g|webp|gif|docx?|xlsx?)(\?|$)/i.test(s) || s.includes('cloudinary.com');
    }
    if (s.startsWith('/uploads/')) return true;
    // Raw base64 PDF or image magic header with substantial length
    if (s.length > 100 && /^(JVBERi0|\/9j\/|iVBORw0KGgo|UklGR|R0lGOD)/.test(s)) return true;
    return false;
  };

  const uploadSingleEntry = async (
    val: string,
    labelName: string,
    hintMime?: string
  ): Promise<string> => {
    const idx = counter++;
    const res = await uploadMediaToCloudinary(val, `ctc_media_${orderId}_${idx}`, {
      fileName: labelName,
      mimeType: hintMime
    });
    if (res.success && res.url) {
      registerFile(
        labelName,
        res.url,
        res.mimeType || hintMime || 'application/octet-stream',
        res.kind || 'file',
        res.provider
      );
      return res.url;
    }
    return val;
  };

  // 1. Named top-level and party photo/file fields
  const namedFields: Array<[any, string, (url: string) => void]> = [
    [orderData.photo, 'Applicant Photo', (u) => { orderData.photo = u; }],
    [orderData.applicantPhoto, 'Applicant Photo', (u) => { orderData.applicantPhoto = u; }],
    [orderData.photoUrl, 'Primary Photo', (u) => { orderData.photoUrl = u; }],
    [orderData.signatureImage, 'Signature', (u) => { orderData.signatureImage = u; }],
    [orderData.signature, 'Signature', (u) => { orderData.signature = u; }],
    [orderData.pdf, 'Attached PDF', (u) => { orderData.pdf = u; }],
    [orderData.pdfData, 'Attached PDF', (u) => { orderData.pdfData = u; }],
    [orderData.pdfUrl, 'Attached PDF', (u) => { orderData.pdfUrl = u; }],
    [orderData.file, 'Attached File', (u) => { orderData.file = u; }],
    [orderData.fileData, 'Attached File', (u) => { orderData.fileData = u; }],
    [orderData.documentUrl, 'Attached Document', (u) => { orderData.documentUrl = u; }],
    [orderData.idProof, 'ID Proof', (u) => { orderData.idProof = u; }],
    [orderData.aadhaarFile, 'Aadhaar Document', (u) => { orderData.aadhaarFile = u; }],
    [orderData.panFile, 'PAN Document', (u) => { orderData.panFile = u; }],
    [orderData.party1?.photo, 'Party 1 Photo', (u) => { if (orderData.party1) orderData.party1.photo = u; }],
    [orderData.party1?.signature, 'Party 1 Signature', (u) => { if (orderData.party1) orderData.party1.signature = u; }],
    [orderData.party1?.idProof, 'Party 1 ID Proof', (u) => { if (orderData.party1) orderData.party1.idProof = u; }],
    [orderData.legalData?.party1?.photo, 'Party 1 Photo', (u) => { if (orderData.legalData?.party1) orderData.legalData.party1.photo = u; }],
    [orderData.party2?.photo, 'Party 2 Photo', (u) => { if (orderData.party2) orderData.party2.photo = u; }],
    [orderData.party2?.signature, 'Party 2 Signature', (u) => { if (orderData.party2) orderData.party2.signature = u; }],
    [orderData.party2?.idProof, 'Party 2 ID Proof', (u) => { if (orderData.party2) orderData.party2.idProof = u; }],
    [orderData.legalData?.party2?.photo, 'Party 2 Photo', (u) => { if (orderData.legalData?.party2) orderData.legalData.party2.photo = u; }]
  ];

  for (const [val, label, setter] of namedFields) {
    if (isUploadableString(val)) {
      const uploadedUrl = await uploadSingleEntry(val, label);
      setter(uploadedUrl);
    }
  }

  // 2. Arrays of file/attachment/photo objects or strings
  const arrayKeys = ['photos', 'attachments', 'files', 'documents', 'uploadedFiles', 'media', 'kycDocuments'];
  for (const key of arrayKeys) {
    const arr = orderData[key];
    if (!Array.isArray(arr)) continue;

    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (typeof item === 'string' && isUploadableString(item)) {
        arr[i] = await uploadSingleEntry(item, `${key}_${i + 1}`);
      } else if (item && typeof item === 'object') {
        const rawContent = item.data || item.base64 || item.content || item.fileData || item.url || item.fileUrl;
        const name = item.name || item.fileName || item.label || item.title || `${key}_${i + 1}`;
        const mime = item.mimeType || item.type || item.contentType;
        if (typeof rawContent === 'string' && (rawContent.startsWith('http') || isUploadableString(rawContent))) {
          const uploadedUrl = await uploadSingleEntry(rawContent, name, mime);
          item.url = uploadedUrl;
          delete item.data;
          delete item.base64;
          delete item.content;
          delete item.fileData;
        }
      }
    }
  }

  // 3. Registration documentChecklist items
  const checklist = orderData.registrationData?.documentChecklist || orderData.documentChecklist;
  if (Array.isArray(checklist)) {
    for (let i = 0; i < checklist.length; i++) {
      const docItem = checklist[i];
      if (!docItem || typeof docItem !== 'object') continue;
      const rawContent = docItem.data || docItem.base64 || docItem.fileData || docItem.fileUrl || docItem.url;
      if (typeof rawContent === 'string' && (rawContent.startsWith('http') || isUploadableString(rawContent))) {
        const uploadedUrl = await uploadSingleEntry(rawContent, docItem.label || docItem.name || `Checklist_${i + 1}`, docItem.mimeType);
        docItem.fileUrl = uploadedUrl;
        docItem.uploaded = true;
        delete docItem.data;
        delete docItem.base64;
        delete docItem.fileData;
      }
    }
  }

  // 4. Deep recursive sweep for any remaining base64 data URIs anywhere inside orderData (so no base64 bloats DB)
  const visited = new Set<any>();
  const sweepNested = async (node: any, keyPath: string, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 5 || visited.has(node)) return;
    visited.add(node);

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const v = node[i];
        if (typeof v === 'string' && v.startsWith('data:') && v.includes(';base64,')) {
          node[i] = await uploadSingleEntry(v, `${keyPath}_${i + 1}`);
        } else if (v && typeof v === 'object') {
          await sweepNested(v, `${keyPath}_${i}`, depth + 1);
        }
      }
      return;
    }

    for (const k of Object.keys(node)) {
      const v = node[k];
      if (typeof v === 'string' && v.startsWith('data:') && v.includes(';base64,')) {
        node[k] = await uploadSingleEntry(v, k);
      } else if (v && typeof v === 'object') {
        await sweepNested(v, k, depth + 1);
      }
    }
  };

  await sweepNested(orderData, 'attachment', 0);

  if (primaryPhotoUrl) {
    orderData.photoUrl = primaryPhotoUrl;
  }
  orderData.mediaUrls = mediaUrls;
  orderData.uploadedFiles = uploadedFiles;

  return { photoUrl: primaryPhotoUrl, mediaUrls, uploadedFiles };
}

