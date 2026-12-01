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
  documentTitle?: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  stampDutyValue?: number;
  stampDutyAmount?: number;
  category?: string;
  overlayProvision?: boolean;
  legalData?: {
    documentTitle?: string;
    stampDutyAmount?: number;
    state?: string;
    executionDate?: string;
    executionPlace?: string;
    statutoryArticle?: string;
    instrumentStyle?: string;
    preambleText?: string;
    recital?: string;
    operativeHeading?: string;
    verificationClause?: string;
    closingStatement?: string;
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
 * Generates an official, clean Legal Document PDF.
 * Does NOT generate a fake government e-Stamp header.
 * If overlayProvision is true, constrains Page 1 strictly between topBlankSpace and bottomBlankSpace
 * for clean overlay onto an official e-Stamp certificate, flowing remainder to Page 2+.
 */
export async function generateLegalAgreementPdf(
  order: LegalOrderPayload,
  options: { overlayProvision?: boolean; topBlankSpace?: number; bottomBlankSpace?: number; stampImageBase64?: string } = {}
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
      const startY = isOverlay ? Math.max(120, Math.min(700, options.topBlankSpace || 440)) : 45;
      const bottomLimitY = isOverlay
        ? Math.max(startY + 90, Math.min(805, options.bottomBlankSpace || 791))
        : 792;
      const page1BottomMargin = isOverlay ? Math.max(36, Math.round(841.89 - bottomLimitY)) : 45;

      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, bottom: page1BottomMargin, left: 45, right: 45 },
        autoFirstPage: true,
        bufferPages: true
      });

      let currentPageIndex = 0;
      doc.on('pageAdded', () => {
        currentPageIndex += 1;
        doc.page.margins.bottom = 45;
      });

      const pageMaxY = (clearance = 40) => {
        const limit = currentPageIndex === 0 && isOverlay ? bottomLimitY : 792;
        return limit - clearance;
      };

      const ensurePageSpace = (minSpace = 50) => {
        if (doc.y > pageMaxY(minSpace)) {
          doc.addPage();
        }
      };

      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const raw = (order.rawPayload && typeof order.rawPayload === 'object') ? order.rawPayload : order;
      const rawFormData = (raw.formData && typeof raw.formData === 'object')
        ? raw.formData
        : (raw.fields && typeof raw.fields === 'object')
          ? raw.fields
          : (raw.answers && typeof raw.answers === 'object')
            ? raw.answers
            : {};

      const pickVal = (...candidates: any[]): string => {
        for (const c of candidates) {
          if (c !== undefined && c !== null) {
            const s = safePdfStr(c).trim();
            if (s !== '' && !/^(not provided|not filled|undefined|null|n\/a|na|-+|_+)$/i.test(s)) return s;
          }
        }
        return '';
      };

      const nestedCtx = extractNestedOrderContext(order as any);
      const inspection = extractCompleteOrderInspection(order as any);

      const p1Raw: any = order.legalData?.party1 || order.party1 || raw.party1 || {};
      const p1 = {
        ...p1Raw,
        fullName: pickVal(p1Raw.fullName, p1Raw.name, nestedCtx.party1.fullName, order.clientName) || 'Deponent / Executant',
        relationshipType: pickVal(p1Raw.relationshipType, nestedCtx.party1.relationshipType) || 'S/o',
        relativeName: pickVal(p1Raw.relativeName, p1Raw.fatherName, p1Raw.fatherHusbandName, nestedCtx.party1.relativeName),
        age: pickVal(p1Raw.age, nestedCtx.party1.ageOrDob, nestedCtx.party1.age),
        pan: pickVal(p1Raw.pan, p1Raw.panNumber, nestedCtx.party1.pan),
        phone: pickVal(p1Raw.phone, p1Raw.mobile, nestedCtx.party1.phone, order.clientPhone),
        email: pickVal(p1Raw.email, nestedCtx.party1.email, order.clientEmail, raw.clientEmail, raw.email),
        address: pickVal(p1Raw.address, p1Raw.fullAddress, nestedCtx.party1.address, raw.address),
        entityType: pickVal(p1Raw.entityType, nestedCtx.party1.entityType, raw.landlordEntityType, raw.firstPartyEntityType),
        aadhaar: pickVal(p1Raw.aadhaar, p1Raw.aadhaarNumber, p1Raw.aadhaarLast4, nestedCtx.party1.aadhaar),
        pincode: pickVal(p1Raw.pincode, nestedCtx.party1.pincode, raw.landlordPincode, rawFormData.pincode),
        signedByPoa: Boolean(p1Raw.signedByPoa ?? nestedCtx.party1.signedByPoa ?? raw.signedByPoa),
        poaHolderName: pickVal(p1Raw.poaHolderName, nestedCtx.party1.poaHolderName, raw.poaHolderName, raw.poaDetails),
        propertyOwnershipProofType: pickVal(p1Raw.propertyOwnershipProofType, nestedCtx.party1.propertyOwnershipProofType, raw.propertyOwnershipProofType)
      };

      const shouldIncludeSecondParty = nestedCtx.hasRealParty2 && order.legalData?.includeSecondParty !== false;
      const p2Raw: any = shouldIncludeSecondParty ? (order.legalData?.party2 || order.party2 || raw.party2 || {}) : null;
      const p2 = p2Raw
        ? {
            ...p2Raw,
            fullName: pickVal(p2Raw.fullName, p2Raw.name, nestedCtx.party2?.fullName),
            relationshipType: pickVal(p2Raw.relationshipType, nestedCtx.party2?.relationshipType) || 'S/o',
            relativeName: pickVal(p2Raw.relativeName, p2Raw.fatherName, p2Raw.fatherHusbandName, nestedCtx.party2?.relativeName),
            age: pickVal(p2Raw.age, nestedCtx.party2?.ageOrDob, nestedCtx.party2?.age),
            pan: pickVal(p2Raw.pan, p2Raw.panNumber, nestedCtx.party2?.pan),
            phone: pickVal(p2Raw.phone, p2Raw.mobile, nestedCtx.party2?.phone),
            email: pickVal(p2Raw.email, nestedCtx.party2?.email, raw.tenantEmail),
            address: pickVal(p2Raw.address, p2Raw.fullAddress, nestedCtx.party2?.address),
            entityType: pickVal(p2Raw.entityType, nestedCtx.party2?.entityType, raw.lesseeEntityType),
            aadhaar: pickVal(p2Raw.aadhaar, p2Raw.aadhaarNumber, p2Raw.aadhaarLast4, nestedCtx.party2?.aadhaar),
            pincode: pickVal(p2Raw.pincode, nestedCtx.party2?.pincode, raw.tenantPincode)
          }
        : null;
      const hasValidP2 = Boolean(p2 && (p2.fullName || p2.phone || p2.email || p2.address));

      const rawProp: any = order.legalData?.propertyDetails || order.propertyDetails || raw.propertyDetails || null;
      const hasRealProp = Boolean(
        rawProp &&
          typeof rawProp === 'object' &&
          Object.values(rawProp).some((v) => !isValueEmpty(v)) &&
          order.legalData?.includePropertySchedule !== false
      );
      const prop = hasRealProp ? rawProp : null;
      const aff: any = order.legalData?.affidavitDetails || order.affidavitDetails || raw.affidavitDetails || null;

      const state = pickVal(order.legalData?.state, nestedCtx.state, order.state, raw.state) || 'Delhi';
      const duty = Number(order.stampDutyValue ?? order.stampDutyAmount ?? order.legalData?.stampDutyAmount ?? nestedCtx.stampDutyValue ?? 0) || 0;
      const docTitle = (order.legalData?.documentTitle || order.formName || order.documentTitle || 'LEGAL INSTRUMENT').toUpperCase();
      const execDate = pickVal(order.legalData?.executionDate, nestedCtx.executionDate, raw.executionDate) || new Date().toISOString().split('T')[0];
      const execPlace = pickVal(order.legalData?.executionPlace, nestedCtx.executionPlace, raw.executionPlace, state) || 'New Delhi';

      const documentCategory = pickVal(nestedCtx.documentCategory, raw.documentCategory, raw.rentCategory, raw.leaseCategory, prop?.premisesType);
      const purposeOfTenancy = pickVal(raw.purposeOfTenancy, raw.specificPurpose, raw.tenancyPurpose, rawFormData.purposeOfTenancy);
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
      } else if (rawOccupants && typeof rawOccupants === 'object') {
        formattedOccupants = Object.entries(rawOccupants)
          .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ');
      }

      const titleAndTypeLower = `${docTitle} ${order.formType || ''}`.toLowerCase();
      const isAffidavitDoc =
        order.legalData?.instrumentStyle === 'affidavit' ||
        titleAndTypeLower.includes('affidavit') ||
        titleAndTypeLower.includes('sworn') ||
        Boolean(aff);
      const isNocOrDeclarationDoc =
        order.legalData?.instrumentStyle === 'noc' ||
        order.legalData?.instrumentStyle === 'declaration' ||
        titleAndTypeLower.includes('noc') ||
        titleAndTypeLower.includes('no objection') ||
        titleAndTypeLower.includes('declaration');
      const isUnilateralDoc = !hasValidP2 && (isAffidavitDoc || isNocOrDeclarationDoc || order.legalData?.includeSecondParty === false);

      const submittedWitnesses = order.legalData?.includeWitnesses === false ? [] : nestedCtx.witnesses;
      const confirmedDeclarationTexts = inspection.checkboxes
        .filter((cb) => cb.checked && cb.label && !/^checkbox\s*\d+$/i.test(cb.label.trim()))
        .map((cb) => cb.label.replace(/^[^:]+:\s*/, '').trim())
        .filter(Boolean);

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
        doc.text('— [e-STAMP CERTIFICATE CONTINUATION AREA] —', 45, Math.max(24, startY - 18), { align: 'center', width: 505 });
        doc.moveTo(45, Math.max(32, startY - 8)).lineTo(550, Math.max(32, startY - 8)).lineWidth(0.5).stroke('#cbd5e1');
      }

      // Title & Statutory Subline
      doc.y = startY;
      doc.font('Times-Bold').fontSize(14).fillColor('#0f172a').text(docTitle, 45, doc.y, { align: 'center', width: 505 });
      doc.moveDown(0.35);

      const subParts = [
        order.legalData?.statutoryArticle || null,
        state,
        duty > 0 ? `Stamp Duty: ₹${duty}/-` : null,
        stampDutyPaidBy ? `Paid by ${stampDutyPaidBy}` : null,
        stampPaperMode ? stampPaperMode : null
      ].filter(Boolean);
      if (subParts.length > 0) {
        doc.font('Times-Roman').fontSize(9).fillColor('#475569').text(subParts.join(' • '), 45, doc.y, { align: 'center', width: 505 });
      }
      doc.moveDown(0.8);

      // Preamble & Parties (Unilateral vs Bilateral)
      ensurePageSpace(60);
      if (isUnilateralDoc) {
        const openingSentence = pickVal(order.legalData?.preambleText) || (isAffidavitDoc
          ? `I, ${p1.fullName}${p1.entityType ? ` (${p1.entityType})` : ''}${p1.relativeName ? `, ${p1.relationshipType} ${p1.relativeName}` : ''}${p1.age ? `, aged ${p1.age}` : ''}${p1.pan ? `, holding PAN ${p1.pan}` : ''}${p1.aadhaar ? `, Aadhaar No. ${p1.aadhaar.length <= 4 ? `XXXX-XXXX-${p1.aadhaar}` : p1.aadhaar}` : ''}${p1.address ? `, residing at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - ${p1.pincode}` : ''}` : ''}${p1.phone ? ` (Mob: ${p1.phone})` : ''}${p1.email ? ` (Email: ${p1.email})` : ''}, do hereby solemnly affirm and declare on oath at ${execPlace}, ${state} on this ${execDate} as under:`
          : `TO WHOMSOEVER IT MAY CONCERN — I, ${p1.fullName}${p1.entityType ? ` (${p1.entityType})` : ''}${p1.relativeName ? `, ${p1.relationshipType} ${p1.relativeName}` : ''}${p1.age ? `, aged ${p1.age}` : ''}${p1.pan ? `, PAN: ${p1.pan}` : ''}${p1.address ? `, residing at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - ${p1.pincode}` : ''}` : ''}${p1.phone ? `, Mobile: ${p1.phone}` : ''}${p1.email ? `, Email: ${p1.email}` : ''}, do hereby state, certify, and declare at ${execPlace}, ${state} on this ${execDate} as follows:`);

        doc.font('Times-Roman').fontSize(10).fillColor('#1e293b').text(openingSentence, { align: 'justify' });
        doc.moveDown(0.7);
      } else {
        const preambleStr = pickVal(order.legalData?.preambleText) ||
          `THIS ${docTitle} is made and executed at ${execPlace} (${state}) on this ${execDate}${duty > 0 ? ` (Stamp Duty: ₹${duty}/-${stampDutyPaidBy ? `, paid by ${stampDutyPaidBy}` : ''})` : ''}${hasValidP2 ? ', by and between:' : ':'}`;
        doc.font('Times-Roman').fontSize(10).fillColor('#1e293b').text(preambleStr, { align: 'justify' });
        doc.moveDown(0.6);

        ensurePageSpace(70);
        const p1Parts: string[] = [p1.fullName];
        if (p1.entityType) p1Parts.push(`(${p1.entityType})`);
        if (p1.relativeName) p1Parts.push(`${p1.relationshipType} ${p1.relativeName}`);
        if (p1.age) p1Parts.push(`aged ${p1.age}`);
        if (p1.pan) p1Parts.push(`PAN: ${p1.pan}`);
        if (p1.aadhaar) p1Parts.push(`Aadhaar No.: ${p1.aadhaar.length <= 4 ? `XXXX-XXXX-${p1.aadhaar}` : p1.aadhaar}`);
        if (p1.phone) p1Parts.push(`Mobile: ${p1.phone}`);
        if (p1.email) p1Parts.push(`Email: ${p1.email}`);
        if (p1.address) p1Parts.push(`residing at ${p1.address}${p1.pincode && !String(p1.address).includes(p1.pincode) ? ` - PIN: ${p1.pincode}` : ''}`);
        if (p1.signedByPoa || p1.poaHolderName) p1Parts.push(`acting through Power of Attorney Holder: ${p1.poaHolderName || 'Authorized POA Holder'}`);
        if (p1.propertyOwnershipProofType) p1Parts.push(`Ownership Proof: ${p1.propertyOwnershipProofType}`);

        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('1. FIRST PARTY:');
        doc.font('Times-Roman').fontSize(9.5).fillColor('#334155').text(
          `${p1Parts.join(', ')} (hereinafter referred to as the "FIRST PARTY", which expression shall include their legal heirs, executors, and administrators).`,
          { align: 'justify' }
        );
        doc.moveDown(0.55);

        if (hasValidP2 && p2) {
          ensurePageSpace(70);
          const p2Parts: string[] = [p2.fullName || 'Second Party'];
          if (p2.entityType) p2Parts.push(`(${p2.entityType})`);
          if (p2.relativeName) p2Parts.push(`${p2.relationshipType} ${p2.relativeName}`);
          if (p2.age) p2Parts.push(`aged ${p2.age}`);
          if (p2.pan) p2Parts.push(`PAN: ${p2.pan}`);
          if (p2.aadhaar) p2Parts.push(`Aadhaar No.: ${p2.aadhaar.length <= 4 ? `XXXX-XXXX-${p2.aadhaar}` : p2.aadhaar}`);
          if (p2.phone) p2Parts.push(`Mobile: ${p2.phone}`);
          if (p2.email) p2Parts.push(`Email: ${p2.email}`);
          if (p2.address) p2Parts.push(`residing at ${p2.address}${p2.pincode && !String(p2.address).includes(p2.pincode) ? ` - PIN: ${p2.pincode}` : ''}`);
          if (formattedOccupants) p2Parts.push(`Permitted Occupants: ${formattedOccupants}`);

          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('2. SECOND PARTY:');
          doc.font('Times-Roman').fontSize(9.5).fillColor('#334155').text(
            `${p2Parts.join(', ')} (hereinafter referred to as the "SECOND PARTY", which expression shall include their permitted successors and assigns).`,
            { align: 'justify' }
          );
          doc.moveDown(0.7);
        }
      }

      // Recitals / Property prose when genuine property or AI recital exists
      const leaseCommencementDate = pickVal(prop?.leaseCommencementDate, raw.leaseCommencementDate, raw.commencementDate, raw.startDate);
      const leaseEndDate = pickVal(prop?.leaseEndDate, raw.leaseEndDate, raw.expiryDate, raw.endDate);
      const leaseTenure = pickVal(prop?.leaseTenure, prop?.agreementDurationMonths ? `${prop.agreementDurationMonths} Months` : '', raw.leaseTenure, raw.leaseDuration);
      const maintenanceCharges = pickVal(prop?.maintenanceCharges, raw.maintenanceCharges, raw.monthlyMaintenance);

      if (prop) {
        ensurePageSpace(75);
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('WHEREAS:');
        doc.font('Times-Roman').fontSize(9.5).fillColor('#334155');
        doc.text(
          `A. The First Party is the lawful owner${p1.propertyOwnershipProofType ? ` (evidenced by ${p1.propertyOwnershipProofType})` : ''} and in possession of the premises situated at ${prop.fullAddress || 'the scheduled premises'}${prop.premisesType || documentCategory ? ` (${prop.premisesType || documentCategory})` : ''}.`,
          { align: 'justify' }
        );
        doc.moveDown(0.25);
        doc.text(
          `B. The Second Party has agreed to take the said premises on lease/tenancy${purposeOfTenancy ? ` for ${purposeOfTenancy}` : ''}${leaseCommencementDate ? `, commencing from ${leaseCommencementDate}` : ''}${leaseEndDate ? ` until ${leaseEndDate}` : ''}, on the terms recorded hereinafter.`,
          { align: 'justify' }
        );
        doc.moveDown(0.65);
      } else if (order.legalData?.recital && String(order.legalData.recital).trim()) {
        ensurePageSpace(60);
        if (!isUnilateralDoc) {
          doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text('WHEREAS:');
        }
        doc.font('Times-Roman').fontSize(9.5).fillColor('#334155').text(String(order.legalData.recital).trim(), { align: 'justify' });
        doc.moveDown(0.65);
      }

      // Operative Heading
      ensurePageSpace(60);
      const defaultOpHeading = isAffidavitDoc
        ? 'I, THE ABOVE-NAMED DEPONENT, DO HEREBY SOLEMNLY AFFIRM AND STATE ON OATH AS FOLLOWS:'
        : isUnilateralDoc
        ? 'NOW THIS DECLARATION / INSTRUMENT RECORDS AS UNDER:'
        : 'NOW THEREFORE THIS AGREEMENT WITNESSETH AND IT IS HEREBY MUTUALLY AGREED AS UNDER:';
      doc.font('Times-Bold').fontSize(10).fillColor('#0f172a').text(
        pickVal(order.legalData?.operativeHeading) || defaultOpHeading
      );
      doc.moveDown(0.5);

      // Principal Lease Terms prose ONLY if prop has real non-empty values
      if (prop) {
        const propSummaryParts: string[] = [];
        if (!isValueEmpty(prop.monthlyRentOrConsideration)) propSummaryParts.push(`Monthly Rent: ₹${prop.monthlyRentOrConsideration}/-`);
        if (!isValueEmpty(prop.securityDeposit)) propSummaryParts.push(`Security Deposit: ₹${prop.securityDeposit}/-`);
        if (leaseTenure) propSummaryParts.push(`Tenure: ${leaseTenure}`);
        if (leaseCommencementDate) propSummaryParts.push(`Commencement: ${leaseCommencementDate}`);
        if (leaseEndDate) propSummaryParts.push(`Expiry: ${leaseEndDate}`);
        if (maintenanceCharges) propSummaryParts.push(`Maintenance: ${maintenanceCharges}`);
        if (!isValueEmpty(prop.lockInPeriodMonths)) propSummaryParts.push(`Lock-In: ${prop.lockInPeriodMonths} Months`);
        if (!isValueEmpty(prop.noticePeriodDays)) propSummaryParts.push(`Notice Period: ${prop.noticePeriodDays} Days`);
        if (!isValueEmpty(prop.utilityChargesBorneBy)) propSummaryParts.push(`Utilities Borne By: ${prop.utilityChargesBorneBy}`);
        if (propSummaryParts.length > 0) {
          ensurePageSpace(40);
          doc.font('Times-Bold').fontSize(9.2).fillColor('#0f172a').text('Principal Lease Terms: ', 45, doc.y, { continued: true });
          doc.font('Times-Roman').fillColor('#334155').text(`${propSummaryParts.join(' • ')}.`, { align: 'justify' });
          doc.moveDown(0.5);
        }
      }

      // Clauses / Affirmations (prefer AI clauses; otherwise compose formal clauses from real block4 + declarations)
      let clausesToPrint: Array<{ title: string; body: string }> = [];
      if (Array.isArray(order.legalData?.clauses) && order.legalData.clauses.length > 0) {
        clausesToPrint = order.legalData.clauses.map((c: any, idx: number) => ({
          title: c.title || `CLAUSE ${idx + 1}`,
          body: safePdfStr(c.body || c.text || c)
        }));
      } else if (Array.isArray(order.clauses) && order.clauses.length > 0) {
        clausesToPrint = order.clauses.map((c: any, idx: number) => ({
          title: c.title || `CLAUSE ${idx + 1}`,
          body: safePdfStr(c.body || c.text || c)
        }));
      } else {
        const renderedCoreNorm = new Set([
          'state', 'stateut', 'stampdutypaidby', 'stamppapermode', 'stamppaperoverride',
          'stampdutyvalue', 'stampdutyamount', 'executiondate', 'executionplace',
          'verificationdate', 'verificationplace', 'fullname', 'name', 'entitytype',
          'fatherhusbandname', 'age', 'dob', 'ageordob', 'pan', 'pannumber', 'phone',
          'email', 'address', 'fulladdress', 'witnesses'
        ]);
        const extraParticularParts: string[] = [];
        nestedCtx.block4Entries.forEach((entry) => {
          const nk = normalizePdfDedupKey(entry.key);
          if (renderedCoreNorm.has(nk)) return;
          if (Array.isArray(entry.value)) {
            entry.value.forEach((pt: any, idx: number) => {
              const s = safePdfStr(pt).trim();
              if (s) {
                clausesToPrint.push({
                  title: `${entry.label} (${idx + 1})`,
                  body: s
                });
              }
            });
          } else {
            const valStr = safePdfStr(entry.value).trim();
            if (valStr) extraParticularParts.push(`${entry.label}: ${valStr}`);
          }
        });

        if (extraParticularParts.length > 0) {
          clausesToPrint.unshift({
            title: isAffidavitDoc ? 'Particulars & Solemn Statement' : 'Subject Matter & Material Particulars',
            body: `${isAffidavitDoc ? 'That the Deponent hereby declares and affirms the following material particulars: ' : 'The material particulars governing this instrument are recorded as follows: '}${extraParticularParts.join('; ')}.`
          });
        }

        confirmedDeclarationTexts.forEach((declText) => {
          clausesToPrint.push({
            title: isAffidavitDoc ? `Affirmation ${clausesToPrint.length + 1}` : `Covenant ${clausesToPrint.length + 1}`,
            body: declText.endsWith('.') ? declText : `${declText}.`
          });
        });

        if (clausesToPrint.length === 0) {
          clausesToPrint = isAffidavitDoc
            ? [
                { title: 'Identity & Competency', body: 'That I am a citizen of India and competent to swear and execute this Affidavit on oath.' },
                { title: 'Truth & Bona Fides', body: 'That the statements and particulars set forth hereinabove are true, correct, and made in good faith for lawful record and statutory compliance.' },
                { title: 'Non-Concealment', body: 'That nothing material has been concealed or misrepresented herein, and this Affidavit is executed voluntarily without any coercion or undue influence.' }
              ]
            : [
                { title: 'Purpose & Undertakings', body: 'All representations, conditions, and covenants recorded herein shall remain binding and enforceable under applicable Indian law.' },
                { title: 'Statutory Compliance', body: 'All applicable central, state, and local statutory requirements shall be duly complied with.' },
                { title: 'Jurisdiction', body: `Any dispute arising out of this instrument shall be subject to the exclusive jurisdiction of competent courts at ${execPlace}.` }
              ];
        }
      }

      clausesToPrint.forEach((cl, index) => {
        ensurePageSpace(55);
        const title = cl.title || `CLAUSE ${index + 1}`;
        const body = cl.body || '';
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(`${index + 1}. ${title}: `, 45, doc.y, { continued: true });
        doc.font('Times-Roman').fillColor('#334155').text(body, { align: 'justify' });
        doc.moveDown(0.5);
      });

      // Verification Paragraph (for Affidavits / Verified Declarations)
      const verClauseText = pickVal(
        order.legalData?.verificationClause,
        isAffidavitDoc
          ? `VERIFICATION: Verified at ${nestedCtx.verificationPlace || execPlace}, ${state} on this ${nestedCtx.verificationDate || execDate} that the contents of paragraphs 1 to ${clausesToPrint.length} of this Affidavit are true and correct to the best of my personal knowledge and belief, and nothing material has been concealed therefrom.`
          : ''
      );
      if (verClauseText) {
        ensurePageSpace(55);
        doc.moveDown(0.3);
        doc.font('Times-Roman').fontSize(9.5).fillColor('#1e293b').text(verClauseText, { align: 'justify' });
        doc.moveDown(0.6);
      }

      // Closing & Signatures
      ensurePageSpace(120);
      doc.moveDown(0.6);
      const defaultClosing = submittedWitnesses.length > 0
        ? `IN WITNESS WHEREOF, ${hasValidP2 ? 'the parties hereto have' : 'the Executant has'} set their respective hands hereunto at ${execPlace} on this ${execDate} in the presence of the witnesses named below:`
        : isAffidavitDoc
        ? `Solemnly affirmed and signed by the Deponent at ${execPlace}, ${state} on this ${execDate}.`
        : hasValidP2
        ? `IN WITNESS WHEREOF, the First Party and the Second Party have executed and signed this instrument at ${execPlace}, ${state} on this ${execDate}.`
        : `IN WITNESS WHEREOF, the Executant has signed and executed this instrument at ${execPlace}, ${state} on this ${execDate}.`;

      const closingStatement = pickVal(order.legalData?.closingStatement) || defaultClosing;
      doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(closingStatement, { align: 'justify' });
      doc.moveDown(2.0);

      const sigY = doc.y;
      if (hasValidP2 && p2) {
        doc.moveTo(45, sigY + 15).lineTo(220, sigY + 15).lineWidth(0.8).stroke('#334155');
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(p1.fullName, 45, sigY + 22);
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text('FIRST PARTY (Executant)', 45, sigY + 34);

        doc.moveTo(375, sigY + 15).lineTo(550, sigY + 15).lineWidth(0.8).stroke('#334155');
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(p2.fullName || 'Second Party', 375, sigY + 22, { align: 'right', width: 175 });
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text('SECOND PARTY (Acceptor)', 375, sigY + 34, { align: 'right', width: 175 });
      } else {
        doc.moveTo(355, sigY + 15).lineTo(550, sigY + 15).lineWidth(0.8).stroke('#334155');
        doc.font('Times-Bold').fontSize(9.5).fillColor('#0f172a').text(p1.fullName, 355, sigY + 22, { align: 'center', width: 195 });
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(isAffidavitDoc ? 'DEPONENT' : 'EXECUTANT / DECLARANT', 355, sigY + 34, { align: 'center', width: 195 });
      }

      // Witnesses — rendered ONLY if real witness details were submitted
      if (submittedWitnesses.length > 0) {
        doc.y = sigY + 55;
        ensurePageSpace(65);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#334155').text('WITNESSES:');
        doc.font('Times-Roman').fontSize(8.5).fillColor('#475569');
        submittedWitnesses.forEach((w, idx) => {
          const wParts = [w.name];
          if (w.address) wParts.push(`Address: ${w.address}`);
          if (w.phone) wParts.push(`Phone: ${w.phone}`);
          doc.text(`${idx + 1}. ${wParts.join('  •  ')}`, 45, doc.y + 4);
        });
      }

      // Add multi-page footers cleanly across every generated page
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.moveTo(45, 795).lineTo(550, 795).lineWidth(0.5).stroke('#e2e8f0');
        doc.font('Helvetica').fontSize(7).fillColor('#94a3b8').text(
          `Legal Document • Order ID: ${order.id || 'CTC-2026'} • Page ${i + 1} of ${range.count}`,
          45,
          802,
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
      return /\.(pdf|png|jpe?g|webp|gif|docx?|xlsx?)(\?|$)/i.test(s) || s.includes('cloudinary.com') || s.includes('supabase');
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

