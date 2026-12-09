/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Order View — Clean, Complete, Deduplicated Part-by-Part Question & Answer Renderer
 * - Shows all user-submitted form fields across every document type cleanly & consistently.
 * - Guarantees core fields appear ONCE only (Total Price, Document Category,
 *   State / Union Territory, Stamp Paper Value, Stamp Duty Paid By).
 * - Removes Order ID, Form Name, Section Name from Order & Form Details.
 * - Strips raw technical flags (tickStatus, true/false toggles, Ticked (Checked) noise)
 *   and removes extra timestamp clutter so only Date, Submitted Date, Submitted Time,
 *   and Submission Overview (Submitted Timestamp ISO & IST) appear.
 */

import React, { useMemo } from 'react';
import { Order } from '../types';
import {
  extractOrderQaDocument,
  getRawAsIsSource,
  QaDocument,
  QaItem,
  QaSection
} from '../utils/qaPayloadUtils';
import { extractNestedOrderContext } from '../utils/formFieldExtractor';
import {
  formatDateStandard,
  formatTime12Hour,
  formatTimestampIST
} from '../utils/dateTime';
import { FileText, Layers } from 'lucide-react';

const VIEW_ORDER_DETAILS_REMOVE_KEYS = new Set([
  'orderid',
  'id',
  'docketid',
  'formname',
  'formtype',
  'documenttitle',
  'documenttype',
  'doctype',
  'servicetitle',
  'servicename',
  'sectionname',
  'sectiontitle',
  'sectionnumber',
  'partname',
  'referencecode',
  'refcode',
  'legalgroup',
  'subcategory',
  'maincategory',
  'source',
  'requesttype'
]);

const RAW_FLAG_KEYS = new Set([
  'tickstatus',
  'checkboxstatus',
  'acceptstatus',
  'agreestatus',
  'isticked',
  'ticked',
  'ischecked',
  'checked',
  'isaccepted',
  'isagreed',
  'isconfirmed',
  'stepcompleted',
  'iscompleted',
  'completed',
  'isvalid',
  'valid',
  'touched',
  'dirty',
  'filled',
  'isfilled',
  'rawlabel',
  'fieldid',
  'fieldkey',
  'fieldtype',
  'inputtype',
  'isrequired',
  'isoptional',
  'isempty',
  'placeholder',
  'hint',
  'helptext',
  'validation',
  'sourcepath',
  'fullwidth',
  'availableoptions',
  'optiondefinitions',
  'optionscatalog',
  'optionsmetadata',
  'fieldschema',
  'fieldsmetadata',
  'uischema',
  'formschema',
  'optionalfields',
  'requiredfields',
  'mandatoryfields',
  'completedsteps',
  'currentstep',
  'stepstatus',
  'status',
  'orderindex',
  'stepindex',
  'pagenumber',
  'stepnumber',
  'sectionnumber',
  'actionevent',
  'noticeversion',
  'draftreferenceid',
  'consentid',
  'ipaddress',
  'useragent',
  'allaccepted',
  'signatureverified',
  'hmacverified',
  'hmac',
  'hmacsignature',
  'isdecrypted',
  'aiformatted',
  'statutoryarticle'
]);

// Extra date/time/timestamp clutter to suppress everywhere in View
// (Only Date, Submitted Date, Submitted Time, and Submission Overview ISO/IST are kept,
// alongside genuine form fields like Date of Birth, Lease Commencement Date, Lease End Date)
const EXTRA_CLUTTER_TIME_KEYS = new Set([
  'createdat',
  'updatedat',
  'receivedat',
  'submittedat',
  'timestamp',
  'clienttimestamp',
  'servertimestamputc',
  'servertimestampist',
  'receivedtimestamputc',
  'receivedtimestampist',
  'ordertime',
  'orderdate',
  'submittedon',
  'submissiondate',
  'submissiontime',
  'datetime',
  'dateandtime',
  'time',
  'generatedat',
  'formattedat',
  'createddate',
  'createdtime',
  'modifiedat',
  'verifiedat',
  'decryptiontime',
  'processingtime',
  'executiontimestamp',
  'consenttimestamp',
  'submitteddateandtime',
  'submitteddatetime'
]);

const SINGLETON_ALIAS_MAP: Record<string, string> = {
  // Total Price (once)
  totalprice: 'total_price',
  totalamount: 'total_price',
  payableamount: 'total_price',
  ordertotal: 'total_price',
  grandtotal: 'total_price',
  finalamount: 'total_price',
  amountpaid: 'total_price',
  // Date / Submitted Date / Submitted Time (once each)
  date: 'exec_date',
  executiondate: 'exec_date',
  submitteddate: 'submitted_date',
  submittedtime: 'submitted_time',
  // Document Category (once)
  documentcategory: 'doc_category',
  category: 'doc_category',
  categoryname: 'doc_category',
  rentcategory: 'doc_category',
  leasecategory: 'doc_category',
  affidavitcategory: 'doc_category',
  noccategory: 'doc_category',
  agreementcategory: 'doc_category',
  // State / Union Territory (once)
  state: 'state_ut',
  stateut: 'state_ut',
  stateunionterritory: 'state_ut',
  stateorut: 'state_ut',
  stateorunionterritory: 'state_ut',
  statename: 'state_ut',
  jurisdictionstate: 'state_ut',
  stampstate: 'state_ut',
  // Stamp Paper Value (once)
  stamppapervalue: 'stamp_value',
  stampdutyvalue: 'stamp_value',
  stampdutyamount: 'stamp_value',
  stampvalue: 'stamp_value',
  stampamount: 'stamp_value',
  estampvalue: 'stamp_value',
  stampduty: 'stamp_value',
  // Stamp Duty Paid By (once)
  stampdutypaidby: 'stamp_paid_by',
  whopaysstampduty: 'stamp_paid_by',
  stamppaidby: 'stamp_paid_by',
  stampdutybearer: 'stamp_paid_by',
  dutypaidby: 'stamp_paid_by',
  stampdutywhichwaspaid: 'stamp_paid_by',
  paidby: 'stamp_paid_by',
  // Submission Overview ISO & IST (once each)
  submittedtimestampiso: 'submitted_ts_iso',
  submittedtimestampist: 'submitted_ts_ist'
};

function normViewKey(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normValueSig(val: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[₹,\s]+/g, ' ')
    .trim();
}

function isRawFlagQuestion(rawKey: string, question: string): boolean {
  const kNorm = normViewKey(rawKey);
  const qNorm = normViewKey(question);

  if (RAW_FLAG_KEYS.has(kNorm) || RAW_FLAG_KEYS.has(qNorm)) return true;
  if (/^checkbox\d+$/.test(kNorm) || /^checkbox\d+$/.test(qNorm)) return true;
  if (/^tickstatus\d*$/.test(kNorm) || /^tickstatus\d*$/.test(qNorm)) return true;
  if (/^sectionname\d*$/.test(kNorm) || /^sectionname\d*$/.test(qNorm)) return true;

  // Strip parenthetical technical metadata suffixes emitted from extra keys: e.g. "Clause (tickStatus)"
  const parenMatch = question.match(/\(([^)]+)\)\s*$/);
  if (parenMatch) {
    const insideNorm = normViewKey(parenMatch[1]);
    if (RAW_FLAG_KEYS.has(insideNorm) || insideNorm === 'accepted' || insideNorm === 'agreed' || insideNorm === 'confirmed') {
      return true;
    }
  }
  return false;
}

function cleanViewQuestionLabel(rawQ: string): string {
  let clean = String(rawQ || '').trim();
  // Remove noisy wrapper prefixes like "Legal Data — ", "Form Data — ", "Raw Payload — ", "Registration Data — "
  clean = clean
    .replace(/^(?:legal\s*data|form\s*data|registration\s*data|raw\s*payload|direct\s*data)\s*[—\-:]\s*/i, '')
    .trim();
  return clean || String(rawQ || '').trim();
}

function cleanViewAnswerValue(rawAnswer: string, isTermsSection: boolean): string {
  const trimmed = String(rawAnswer ?? '').trim();
  if (!trimmed) return '';

  const lower = trimmed.toLowerCase();
  if (
    lower === 'ticked (checked)' ||
    lower === 'ticked' ||
    lower === 'checked' ||
    lower === 'checkbox checked' ||
    lower === '[x]' ||
    lower === 'true'
  ) {
    return isTermsSection ? 'Confirmed' : 'Yes';
  }
  if (lower === 'unticked (unchecked)' || lower === 'unchecked' || lower === 'unticked' || lower === 'false') {
    return isTermsSection ? 'Not Confirmed' : 'No';
  }

  // Strip trailing noisy status markers inside sentences e.g. "... (Ticked (Checked))"
  return trimmed
    .replace(/\s*\(?(?:ticked\s*\(checked\)|tick\s*status\s*:\s*checked)\)?/gi, '')
    .trim();
}

function mapViewSectionTitle(rawTitle: string): string {
  const clean = String(rawTitle || '').trim();
  const nk = normViewKey(clean);

  if (
    nk === 'orderformdetails' ||
    nk === 'orderandformdetails' ||
    nk === 'orderdetails'
  ) {
    return 'Order & Form Details';
  }
  if (
    nk === 'documentcategorystateandstampsection' ||
    nk === 'documentcategorystatestampsection' ||
    nk === 'documentcategoryandstampsection' ||
    nk === 'documentcategorystampsection' ||
    nk === 'documentcategory' ||
    nk === 'stampandstatedetails' ||
    nk === 'stamppaperdetails' ||
    (nk.startsWith('documentcategory') && (nk.includes('stamp') || nk.includes('state')))
  ) {
    return 'Document Category';
  }
  if (nk === 'party1' || nk === 'firstparty' || nk === 'firstpartydetails' || nk === 'legaldataparty1') {
    return 'First Party Details';
  }
  if (nk === 'party2' || nk === 'secondparty' || nk === 'secondpartydetails' || nk === 'legaldataparty2') {
    return 'Second Party Details';
  }
  if (nk === 'witnesses' || nk === 'witnessdetails' || nk === 'witnessexecutionmode' || nk === 'witnessandexecutionmode') {
    return 'Witness & Execution Mode';
  }
  if (
    nk !== 'submissionoverview' &&
    (nk === 'termsandconditions' ||
      nk === 'termsconditions' ||
      nk === 'termsinputs' ||
      nk === 'termsandinputs' ||
      nk === 'documenttermsandconditions' ||
      nk === 'generaltermsandconditions' ||
      nk === 'leaseterms' ||
      nk === 'leasetermsandconditions' ||
      nk === 'commercialleaseterms' ||
      nk === 'commercialterms' ||
      nk === 'commercialtermsandconditions' ||
      nk === 'rentalterms' ||
      nk === 'rentaltermsandconditions' ||
      (nk.includes('terms') && !nk.includes('paymentterms') && !nk.includes('overview')))
  ) {
    return 'Lease Terms & Conditions';
  }
  if (nk === 'submissionoverview' || nk.includes('submissionoverview')) {
    return 'Submission Overview';
  }
  return clean;
}

function isValidIsoString(val: any): string {
  if (typeof val !== 'string' || !val.trim()) return '';
  const d = new Date(val.trim());
  return Number.isNaN(d.getTime()) ? '' : val.trim();
}

function resolveViewTimestamps(order: Order, raw: Record<string, any>): {
  iso: string;
  ist: string;
  dateStr: string;
  timeStr: string;
} {
  const cp =
    (raw?.consentProof && typeof raw.consentProof === 'object' ? raw.consentProof : null) ||
    (raw?.proof && typeof raw.proof === 'object' ? raw.proof : null) ||
    {};

  const iso =
    isValidIsoString(cp.serverTimestampUTC) ||
    isValidIsoString(cp.server_timestamp_utc) ||
    isValidIsoString(raw?.serverTimestampUTC) ||
    isValidIsoString(raw?.submittedTimestampIso) ||
    isValidIsoString(raw?.submittedTimestampISO) ||
    isValidIsoString(raw?.submissionOverview?.submittedTimestampIso) ||
    isValidIsoString(raw?.submissionOverview?.submittedTimestampISO) ||
    isValidIsoString(cp.clientTimestamp) ||
    isValidIsoString(raw?.submittedAt) ||
    isValidIsoString((order as any).submittedAt) ||
    isValidIsoString(raw?.createdAt) ||
    isValidIsoString(order.createdAt);

  const ist =
    (cp.serverTimestampIST && String(cp.serverTimestampIST).trim()) ||
    (raw?.serverTimestampIST && String(raw.serverTimestampIST).trim()) ||
    (raw?.submissionOverview?.submittedTimestampIst && String(raw.submissionOverview.submittedTimestampIst).trim()) ||
    (iso ? formatTimestampIST(iso) : '');

  const dateStr = iso ? formatDateStandard(iso) : '';
  const timeStr = iso ? formatTime12Hour(iso) : '';

  return { iso, ist, dateStr, timeStr };
}

export function buildViewQaDocument(order: Order): QaDocument {
  const base = extractOrderQaDocument(order);
  const raw = getRawAsIsSource(order);
  const nestedCtx = extractNestedOrderContext(order);
  const canonicalTs = resolveViewTimestamps(order, raw);

  const usedSingletons = new Map<string, string>();
  const globalSeenPairs = new Set<string>();
  const globalSeenClauseTexts = new Set<string>();

  const sectionsMap = new Map<string, QaSection>();
  const orderedSectionKeys: string[] = [];

  const getOrCreateSection = (title: string): QaSection => {
    const key = normViewKey(title) || title;
    let sec = sectionsMap.get(key);
    if (!sec) {
      sec = {
        id: `section_${orderedSectionKeys.length + 1}`,
        title,
        items: []
      };
      sectionsMap.set(key, sec);
      orderedSectionKeys.push(key);
    }
    return sec;
  };

  // Pre-seed core section ordering: Order & Form Details -> Document Category -> ... -> Submission Overview
  const orderDetailsSec = getOrCreateSection('Order & Form Details');
  const docCategorySec = getOrCreateSection('Document Category');

  const trySetSingleton = (
    singletonId: string,
    targetSec: QaSection,
    rawKey: string,
    canonicalQuestion: string,
    answer: string
  ): boolean => {
    const cleanA = String(answer ?? '').trim();
    if (!cleanA) return false;
    if (usedSingletons.has(singletonId)) return false;
    usedSingletons.set(singletonId, cleanA);
    const sig = `${normViewKey(canonicalQuestion)}::${normValueSig(cleanA)}`;
    globalSeenPairs.add(sig);
    targetSec.items.push({
      id: `${targetSec.id}_item_${targetSec.items.length + 1}`,
      key: rawKey,
      question: canonicalQuestion,
      answer: cleanA
    });
    return true;
  };

  // Route singleton values found anywhere in the extracted Q&A into their exact home once
  for (const sec of base.sections) {
    const mappedTitle = mapViewSectionTitle(sec.title);
    const titleNorm = normViewKey(mappedTitle);
    const isOrderDetails = titleNorm === 'orderformdetails';
    const isSubmissionOverview = titleNorm === 'submissionoverview';
    const isTermsSection = titleNorm === 'leasetermsconditions';

    for (const item of sec.items) {
      const rawKey = item.key || '';
      const cleanedQ = cleanViewQuestionLabel(item.question || '');
      const kNorm = normViewKey(rawKey);
      const qNorm = normViewKey(cleanedQ);

      if (!cleanedQ) continue;

      // 1. Strip raw flags & checkbox technical noise
      if (isRawFlagQuestion(rawKey, cleanedQ)) continue;

      // 2. Strip Order ID, Form Name, Section Name from Order & Form Details (and redundant envelope tags)
      if (isOrderDetails && (VIEW_ORDER_DETAILS_REMOVE_KEYS.has(kNorm) || VIEW_ORDER_DETAILS_REMOVE_KEYS.has(qNorm))) {
        continue;
      }

      // 3. Check singleton routing first (Total Price, Date, Submitted Date/Time, Category, State/UT, Stamp Value, Stamp Paid By, ISO/IST)
      const singletonId = SINGLETON_ALIAS_MAP[kNorm] || SINGLETON_ALIAS_MAP[qNorm];
      if (singletonId) {
        const cleanedA = cleanViewAnswerValue(item.answer, false);
        if (singletonId === 'total_price') {
          trySetSingleton('total_price', orderDetailsSec, 'totalPrice', 'Total Price', cleanedA);
        } else if (singletonId === 'exec_date') {
          trySetSingleton('exec_date', orderDetailsSec, 'date', 'Date', cleanedA);
        } else if (singletonId === 'submitted_date') {
          trySetSingleton('submitted_date', orderDetailsSec, 'submittedDate', 'Submitted Date', canonicalTs.dateStr || cleanedA);
        } else if (singletonId === 'submitted_time') {
          trySetSingleton('submitted_time', orderDetailsSec, 'submittedTime', 'Submitted Time', canonicalTs.timeStr || cleanedA);
        } else if (singletonId === 'doc_category') {
          trySetSingleton('doc_category', docCategorySec, 'documentCategory', 'Document Category', cleanedA);
        } else if (singletonId === 'state_ut') {
          trySetSingleton('state_ut', docCategorySec, 'state', 'State / Union Territory', cleanedA);
        } else if (singletonId === 'stamp_value') {
          trySetSingleton('stamp_value', docCategorySec, 'stampPaperValue', 'Stamp Paper Value', cleanedA);
        } else if (singletonId === 'stamp_paid_by') {
          trySetSingleton('stamp_paid_by', docCategorySec, 'stampDutyPaidBy', 'Stamp Duty Paid By', cleanedA);
        } else if (singletonId === 'submitted_ts_iso') {
          const ovSec = getOrCreateSection('Submission Overview');
          trySetSingleton('submitted_ts_iso', ovSec, 'submittedTimestampIso', 'Submitted Timestamp ISO', canonicalTs.iso || cleanedA);
        } else if (singletonId === 'submitted_ts_ist') {
          const ovSec = getOrCreateSection('Submission Overview');
          trySetSingleton('submitted_ts_ist', ovSec, 'submittedTimestampIst', 'Submitted Timestamp IST', canonicalTs.ist || cleanedA);
        }
        continue;
      }

      // 4. Strip extra time/date metadata clutter (Created At, Updated At, Received At, Client Timestamp, etc.)
      if (EXTRA_CLUTTER_TIME_KEYS.has(kNorm) || EXTRA_CLUTTER_TIME_KEYS.has(qNorm)) {
        continue;
      }

      // Inside Submission Overview, ONLY allow ISO & IST (handled above)
      if (isSubmissionOverview) {
        continue;
      }

      // 5. Clean answer value
      const cleanedA = cleanViewAnswerValue(item.answer, isTermsSection);

      // Deduplicate raw generic status markers when question itself is generic
      if (
        (qNorm === 'tickstatus' || qNorm === 'checkboxstatus' || qNorm === 'acceptstatus') ||
        (qNorm.startsWith('detail') && (cleanedA === 'Yes' || cleanedA === 'Confirmed'))
      ) {
        continue;
      }

      // Deduplicate identical clause/declaration sentences across sections
      if (isTermsSection) {
        const clauseSig = normValueSig(cleanedQ.length > cleanedA.length ? cleanedQ : cleanedA);
        if (clauseSig.length > 24 && (cleanedA === 'Confirmed' || cleanedA === 'Yes')) {
          if (globalSeenClauseTexts.has(clauseSig)) continue;
          globalSeenClauseTexts.add(clauseSig);
        } else if (normValueSig(cleanedA).length > 24) {
          globalSeenClauseTexts.add(normValueSig(cleanedA));
        }
      }

      // Global cross-section (question + answer) deduplication
      const pairSig = `${qNorm}::${normValueSig(cleanedA)}`;
      if (cleanedA && globalSeenPairs.has(pairSig)) {
        continue;
      }
      if (cleanedA) {
        globalSeenPairs.add(pairSig);
      }

      const targetSec = getOrCreateSection(mappedTitle);
      // Avoid repeating identical empty question inside same section
      if (!cleanedA && targetSec.items.some((existing) => normViewKey(existing.question) === qNorm)) {
        continue;
      }

      targetSec.items.push({
        ...item,
        id: `${targetSec.id}_item_${targetSec.items.length + 1}`,
        question: cleanedQ,
        answer: cleanedA
      });
    }
  }

  // Ensure canonical main fields exist consistently across EVERY form type (if present on order/context)
  const rawTotal = (order as any).totalAmount ?? raw.totalAmount ?? raw.totalPrice ?? raw.payableAmount;
  if (!usedSingletons.has('total_price') && rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== '') {
    const numTotal = Number(rawTotal);
    const totalDisplay = Number.isFinite(numTotal) && numTotal > 0 ? `₹${numTotal}` : String(rawTotal).trim();
    trySetSingleton('total_price', orderDetailsSec, 'totalPrice', 'Total Price', totalDisplay);
  }

  const rawExecDate =
    nestedCtx.executionDate ||
    order.legalData?.executionDate ||
    raw.executionDate ||
    raw.date;
  if (!usedSingletons.has('exec_date') && rawExecDate && String(rawExecDate).trim()) {
    trySetSingleton('exec_date', orderDetailsSec, 'date', 'Date', String(rawExecDate).trim());
  }

  if (!usedSingletons.has('submitted_date') && canonicalTs.dateStr) {
    trySetSingleton('submitted_date', orderDetailsSec, 'submittedDate', 'Submitted Date', canonicalTs.dateStr);
  }
  if (!usedSingletons.has('submitted_time') && canonicalTs.timeStr) {
    trySetSingleton('submitted_time', orderDetailsSec, 'submittedTime', 'Submitted Time', canonicalTs.timeStr);
  }

  const rawDocCategory =
    nestedCtx.documentCategory ||
    order.legalData?.documentCategory ||
    raw.documentCategory ||
    order.category;
  if (!usedSingletons.has('doc_category') && rawDocCategory && String(rawDocCategory).trim()) {
    const catStr = String(rawDocCategory).trim();
    const displayCat = catStr === 'legal' ? 'Legal Document' : catStr === 'registration' ? 'Registration & Filing' : catStr;
    trySetSingleton('doc_category', docCategorySec, 'documentCategory', 'Document Category', displayCat);
  }

  const rawState = nestedCtx.state || order.state || order.legalData?.state || raw.state;
  if (!usedSingletons.has('state_ut') && rawState && String(rawState).trim()) {
    trySetSingleton('state_ut', docCategorySec, 'state', 'State / Union Territory', String(rawState).trim());
  }

  const rawStampVal =
    nestedCtx.stampDutyValue ??
    order.stampDutyValue ??
    order.legalData?.stampDutyAmount ??
    raw.stampDutyValue ??
    raw.stampPaperValue;
  if (!usedSingletons.has('stamp_value') && rawStampVal !== undefined && rawStampVal !== null && String(rawStampVal).trim() !== '') {
    const numStamp = Number(rawStampVal);
    if (Number.isFinite(numStamp) ? numStamp > 0 : Boolean(String(rawStampVal).trim())) {
      const stampDisplay = Number.isFinite(numStamp) && numStamp > 0 ? `₹${numStamp}` : String(rawStampVal).trim();
      trySetSingleton('stamp_value', docCategorySec, 'stampPaperValue', 'Stamp Paper Value', stampDisplay);
    }
  }

  const rawStampPaidBy =
    nestedCtx.stampDutyPaidBy ||
    order.stampDutyPaidBy ||
    order.stampData?.stampDutyPaidBy ||
    raw.stampDutyPaidBy;
  if (!usedSingletons.has('stamp_paid_by') && rawStampPaidBy && String(rawStampPaidBy).trim()) {
    trySetSingleton('stamp_paid_by', docCategorySec, 'stampDutyPaidBy', 'Stamp Duty Paid By', String(rawStampPaidBy).trim());
  }

  // Ensure Submission Overview always appears consistently at the end if timestamp exists
  if (canonicalTs.iso || canonicalTs.ist) {
    const ovSec = getOrCreateSection('Submission Overview');
    if (canonicalTs.iso) {
      trySetSingleton('submitted_ts_iso', ovSec, 'submittedTimestampIso', 'Submitted Timestamp ISO', canonicalTs.iso);
    }
    if (canonicalTs.ist) {
      trySetSingleton('submitted_ts_ist', ovSec, 'submittedTimestampIst', 'Submitted Timestamp IST', canonicalTs.ist);
    }
  }

  // Final ordered non-empty sections: Order & Form Details, Document Category, form-specific parts..., Submission Overview last
  const nonOverviewKeys = orderedSectionKeys.filter((k) => k !== 'submissionoverview');
  const finalOrderedKeys = sectionsMap.has('submissionoverview')
    ? [...nonOverviewKeys, 'submissionoverview']
    : nonOverviewKeys;

  const finalSections: QaSection[] = [];
  for (const k of finalOrderedKeys) {
    const sec = sectionsMap.get(k);
    if (!sec || sec.items.length === 0) continue;
    const newId = `section_${finalSections.length + 1}`;
    finalSections.push({
      id: newId,
      title: sec.title,
      items: sec.items.map((it: QaItem, idx: number) => ({
        ...it,
        id: `${newId}_item_${idx + 1}`
      }))
    });
  }

  return {
    ...base,
    sections: finalSections
  };
}

interface SubmittedFormDetailsViewProps {
  order: Order;
  selectedSectionId?: string | null;
}

export const SubmittedFormDetailsView: React.FC<SubmittedFormDetailsViewProps> = ({
  order,
  selectedSectionId
}) => {
  const qaDoc = useMemo(() => buildViewQaDocument(order), [order]);

  const visibleSections = useMemo(() => {
    if (!selectedSectionId) return qaDoc.sections;
    return qaDoc.sections.filter((s) => s.id === selectedSectionId);
  }, [qaDoc.sections, selectedSectionId]);

  const totalQuestions = visibleSections.reduce((acc, s) => acc + s.items.length, 0);

  return (
    <div className="no-print space-y-5 w-full">
      {/* Document Title Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Document / Form Type
            </p>
            <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight leading-snug">
              {qaDoc.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>
            {visibleSections.length} {visibleSections.length === 1 ? 'Part' : 'Parts'} • {totalQuestions}{' '}
            {totalQuestions === 1 ? 'Detail' : 'Details'}
          </span>
        </div>
      </div>

      {/* Part-by-Part Question & Answer Sections */}
      {visibleSections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No submitted responses found for this section.
        </div>
      ) : (
        visibleSections.map((section) => (
          <section
            key={section.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
          >
            {/* Exact Section Header */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                {section.title}
              </h3>
              <span className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 px-2.5 py-0.5 rounded-md shrink-0">
                {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Question (Black Bold) -> Answer (Green Background + A Badge) Rows */}
            <div className="divide-y divide-slate-100">
              {section.items.map((item) => (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-4 items-center hover:bg-slate-50/40 transition-colors"
                >
                  <div className="sm:col-span-5 text-xs sm:text-[13px] font-bold text-slate-950 leading-relaxed break-words">
                    {item.question}
                  </div>
                  <div className="sm:col-span-7 bg-emerald-50/45 border border-emerald-200/75 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5 min-h-[2.5rem]">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 font-black text-[10px] shrink-0 mt-0.5 select-none">
                      A
                    </span>
                    <div className="text-sm font-bold text-slate-900 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] flex-1">
                      {item.answer ? (
                        item.answer
                      ) : (
                        <span className="text-slate-400 font-normal">—</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
};
