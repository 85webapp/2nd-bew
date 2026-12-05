import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export const DOB_CORRECTION_REASON_OPTIONS = [
  'Typing, writing, or printing mistake',
  'Guess or rough date given earlier',
  'Other reason'
] as const;

export const DOB_CORRECTION_PURPOSE_OPTIONS = [
  'Normal record or ID match',
  'Job, exam, pension, or government benefits',
  'Sports / school or age limit requirement',
  'Other reason'
] as const;

export const DOB_CORRECTION_DECLARATION_POINTS = {
  samePersonAndNoCheat:
    'I confirm both the wrong and correct date of birth record belong to me, the same person, and I am not doing this to cheat, fake my age, or get any unfair job, sport, pension, or legal benefits.',
  noHiddenDispute:
    'I confirm I am not hiding any earlier DOB record, court order, police/criminal case, or age dispute, and I will not misuse this affidavit.',
  giveUpWrongDob:
    'I permanently give up using the wrong date of birth and will use only my real date of birth going forward.',
  trueAndAgree:
    'I confirm all my details are true, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface DobCorrectionDetails {
  // 1. Document with wrong Date of Birth
  wrongDocName: string;
  wrongDocNumber: string;
  submitOfficeOrDeptName: string;

  // 2. Wrong Date of Birth
  wrongDob: string;

  // 3. Correct Date of Birth
  correctDob: string;

  // 4. Proof of Correct Date of Birth
  hasBirthCertificateProof: boolean;
  birthCertificateDetails: string;
  birthCertificateNumber: string;

  hasSchoolOrGovtIdProof: boolean;
  schoolOrGovtDocName: string;
  schoolOrGovtDocNumber: string;

  hasOtherProof: boolean;
  otherProofName: string;
  otherProofDetail: string;

  // 5. Reason for wrong Date of Birth
  reasonForWrongDob: '' | (typeof DOB_CORRECTION_REASON_OPTIONS)[number];
  reasonOtherDetail: string;

  // 6. Purpose of Date of Birth change
  purposes: string[];
  purposeOtherDetail: string;
  importantAuthorityNote: string;

  // 4 Mandatory Declarations
  confirmSamePersonAndNoCheat: boolean;
  confirmNoHiddenDispute: boolean;
  confirmGiveUpWrongDob: boolean;
  confirmTrueAndAgree: boolean;

  // 7. Verification City
  verificationState: string;
  verificationCity: string;
}

export const DEFAULT_DOB_CORRECTION_DETAILS: DobCorrectionDetails = {
  wrongDocName: '',
  wrongDocNumber: '',
  submitOfficeOrDeptName: '',
  wrongDob: '',
  correctDob: '',
  hasBirthCertificateProof: false,
  birthCertificateDetails: '',
  birthCertificateNumber: '',
  hasSchoolOrGovtIdProof: false,
  schoolOrGovtDocName: '',
  schoolOrGovtDocNumber: '',
  hasOtherProof: false,
  otherProofName: '',
  otherProofDetail: '',
  reasonForWrongDob: '',
  reasonOtherDetail: '',
  purposes: [],
  purposeOtherDetail: '',
  importantAuthorityNote: '',
  confirmSamePersonAndNoCheat: false,
  confirmNoHiddenDispute: false,
  confirmGiveUpWrongDob: false,
  confirmTrueAndAgree: false,
  verificationState: 'Uttar Pradesh',
  verificationCity: ''
};

export function isValidDdMmYyyyDate(val: string): boolean {
  const trimmed = (val || '').trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) return false;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (year < 1900 || year > 2050 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}

export function validateDobCorrectionPage4(details: DobCorrectionDetails): string | null {
  if (!details.wrongDocName.trim()) {
    return 'Please enter ID or document name under Document with wrong Date of Birth.';
  }
  if (!details.wrongDocNumber.trim()) {
    return 'Please enter ID or document number under Document with wrong Date of Birth.';
  }
  if (!isValidDdMmYyyyDate(details.wrongDob)) {
    return 'Please enter or select a valid Wrong Date of Birth (DD/MM/YYYY).';
  }
  if (!isValidDdMmYyyyDate(details.correctDob)) {
    return 'Please enter or select a valid Correct Date of Birth (DD/MM/YYYY).';
  }
  if (
    !details.hasBirthCertificateProof &&
    !details.hasSchoolOrGovtIdProof &&
    !details.hasOtherProof
  ) {
    return 'Please select at least one proof under Proof of Correct Date of Birth.';
  }
  if (details.hasBirthCertificateProof && !details.birthCertificateDetails.trim()) {
    return 'Please enter Birth certificate / registration details.';
  }
  if (details.hasSchoolOrGovtIdProof) {
    if (!details.schoolOrGovtDocName.trim()) {
      return 'Please write a document name for School certificate / marksheet / passport / government ID proof.';
    }
    if (!details.schoolOrGovtDocNumber.trim()) {
      return 'Please write a document number for School certificate / marksheet / passport / government ID proof.';
    }
  }
  if (details.hasOtherProof) {
    if (!details.otherProofName.trim()) {
      return 'Please write the proof name under Other proof.';
    }
    if (!details.otherProofDetail.trim()) {
      return 'Please write the proof detail under Other proof.';
    }
  }
  if (!details.reasonForWrongDob) {
    return 'Please select a Reason for wrong Date of Birth.';
  }
  if (details.reasonForWrongDob === 'Other reason' && !details.reasonOtherDetail.trim()) {
    return 'Please enter details for Other reason under Reason for wrong Date of Birth.';
  }
  if (details.purposes.length === 0) {
    return 'Please select at least one option under Purpose of Date of Birth change.';
  }
  if (details.purposes.includes('Other reason') && !details.purposeOtherDetail.trim()) {
    return 'Please write clearly why you need this change under Purpose of Date of Birth change.';
  }
  if (
    !details.confirmSamePersonAndNoCheat ||
    !details.confirmNoHiddenDispute ||
    !details.confirmGiveUpWrongDob ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 mandatory confirmation checkboxes before continuing.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select State under Verification City.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification City.';
  }
  return null;
}

interface DobCorrectionAffidavitPage4Props {
  value: DobCorrectionDetails;
  onChange: (next: DobCorrectionDetails) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const DobCorrectionAffidavitPage4: React.FC<DobCorrectionAffidavitPage4Props> = ({
  value,
  onChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof DobCorrectionDetails>(
    key: K,
    val: DobCorrectionDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const togglePurpose = (option: string) => {
    if (readOnly) return;
    const exists = value.purposes.includes(option);
    const nextPurposes = exists
      ? value.purposes.filter((item) => item !== option)
      : [...value.purposes, option];
    onChange({
      ...value,
      purposes: nextPurposes
    });
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Document with wrong Date of Birth */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="Document with wrong Date of Birth"
          question="Which ID, marksheet, certificate, or record has the wrong date of birth?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ID or document name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.wrongDocName}
              onChange={(e) => update('wrongDocName', e.target.value)}
              placeholder={getPlaceholder('e.g. Class 10 Marksheet / Aadhaar Card')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ID or document number <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.wrongDocNumber}
              onChange={(e) => update('wrongDocNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. Roll No. / Certificate No. / ID No.')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-500 -mt-1">
          Like Birth Certificate, Aadhaar Card, PAN Card, Passport, or School Marksheet.
        </p>

        {/* Optional Subquestion highlighted softly in green */}
        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                Where you will submit this?
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Write the office, school, sport body, bank, or department name
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.submitOfficeOrDeptName}
              onChange={(e) => update('submitOfficeOrDeptName', e.target.value)}
              placeholder={getPlaceholder('e.g. CBSE Board / Passport Office / SBI Bank / District Sports Office')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* 2. Wrong Date of Birth */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Wrong Date of Birth"
          question="What is the wrong date of birth written on the record right now?"
          required
        />

        <div className="max-w-sm">
          <SmartDatePicker
            label="Wrong Date of Birth"
            value={value.wrongDob}
            onChange={(val) => update('wrongDob', val)}
            required
            placeholder="DD/MM/YYYY"
          />
        </div>
      </div>

      {/* 3. Correct Date of Birth */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Correct Date of Birth"
          question="What is the correct date of birth you want to update?"
          required
        />

        <div className="max-w-sm">
          <SmartDatePicker
            label="Correct Date of Birth"
            value={value.correctDob}
            onChange={(val) => update('correctDob', val)}
            required
            placeholder="DD/MM/YYYY"
          />
        </div>
      </div>

      {/* 4. Proof of Correct Date of Birth */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={4}
          title="Proof of Correct Date of Birth"
          question="Which real proof do you have for the correct date of birth?"
          required
        />

        <div className="space-y-2.5">
          {/* Option 1: Birth certificate or municipal record */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasBirthCertificateProof, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasBirthCertificateProof}
                onChange={(e) => update('hasBirthCertificateProof', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasBirthCertificateProof} className="mt-0.5" />
              <span>Birth certificate or municipal record</span>
            </label>

            {value.hasBirthCertificateProof && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Birth certificate / registration details{' '}
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.birthCertificateDetails}
                    onChange={(e) => update('birthCertificateDetails', e.target.value)}
                    placeholder={getPlaceholder('e.g. Municipal Corporation Birth Certificate, Issue Date')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/80 p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Write a specific number
                    </label>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                      Optional
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.birthCertificateNumber}
                    onChange={(e) => update('birthCertificateNumber', e.target.value)}
                    placeholder={getPlaceholder('e.g. Registration / Certificate No.')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Option 2: School certificate / marksheet / passport / or government ID */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasSchoolOrGovtIdProof, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasSchoolOrGovtIdProof}
                onChange={(e) => update('hasSchoolOrGovtIdProof', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasSchoolOrGovtIdProof} className="mt-0.5" />
              <span>School certificate / marksheet / passport / or government ID</span>
            </label>

            {value.hasSchoolOrGovtIdProof && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Write a document name <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.schoolOrGovtDocName}
                    onChange={(e) => update('schoolOrGovtDocName', e.target.value)}
                    placeholder={getPlaceholder('e.g. CBSE Class 10 Passing Certificate / Passport')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Write a document number <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.schoolOrGovtDocNumber}
                    onChange={(e) => update('schoolOrGovtDocNumber', e.target.value)}
                    placeholder={getPlaceholder('e.g. Certificate No. / Roll No. / Passport No.')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Option 3: Other proof */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasOtherProof, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasOtherProof}
                onChange={(e) => update('hasOtherProof', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasOtherProof} className="mt-0.5" />
              <span>Other proof</span>
            </label>

            {value.hasOtherProof && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Write the proof name <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.otherProofName}
                    onChange={(e) => update('otherProofName', e.target.value)}
                    placeholder={getPlaceholder('e.g. Hospital Discharge Slip / Service Book')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Write the proof detail <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.otherProofDetail}
                    onChange={(e) => update('otherProofDetail', e.target.value)}
                    placeholder={getPlaceholder('e.g. Document Ref No., Issuing Hospital & Date')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. Reason for wrong Date of Birth */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="Reason for wrong Date of Birth"
          question="Why is the date of birth wrong in your existing record?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {DOB_CORRECTION_REASON_OPTIONS.map((option) => {
            const isSelected = value.reasonForWrongDob === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="dobWrongReason"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('reasonForWrongDob', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.reasonForWrongDob === 'Other reason' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Specify Other Reason <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.reasonOtherDetail}
              onChange={(e) => update('reasonOtherDetail', e.target.value)}
              placeholder={getPlaceholder('Explain clearly why the wrong date of birth appeared on your record...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 6. Purpose of Date of Birth change */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Purpose of Date of Birth change"
          question="Why do you need this date of birth change right now? Is it for any job, exam, sport age limit, or pension?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DOB_CORRECTION_PURPOSE_OPTIONS.map((option) => {
            const isSelected = value.purposes.includes(option);
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra, true)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => togglePurpose(option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} className="mt-0.5" />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.purposes.includes('Other reason') && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write clearly why you need this change <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.purposeOtherDetail}
              onChange={(e) => update('purposeOtherDetail', e.target.value)}
              placeholder={getPlaceholder('Write clearly the specific purpose for this DOB change...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {/* Important Note / Details (Optional) highlighted in soft green */}
        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                Important Note / Details
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Any authority asked for a DOB correction? Write the details
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.importantAuthorityNote}
              onChange={(e) => update('importantAuthorityNote', e.target.value)}
              placeholder={getPlaceholder('e.g. Letter Ref No. / Notice from employer, university, sports federation, or pension office...')}
              className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* 4 Mandatory Direct-Text Confirmation Checkboxes */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Mandatory Confirmations &amp; Declarations <span className="text-red-500 font-bold">*</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            All 4 required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confirmSamePersonAndNoCheat, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmSamePersonAndNoCheat}
              onChange={(e) => update('confirmSamePersonAndNoCheat', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmSamePersonAndNoCheat} className="mt-0.5" />
            <span className="leading-relaxed">
              {DOB_CORRECTION_DECLARATION_POINTS.samePersonAndNoCheat}
            </span>
          </label>

          <label className={optionCardClass(value.confirmNoHiddenDispute, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoHiddenDispute}
              onChange={(e) => update('confirmNoHiddenDispute', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoHiddenDispute} className="mt-0.5" />
            <span className="leading-relaxed">
              {DOB_CORRECTION_DECLARATION_POINTS.noHiddenDispute}
            </span>
          </label>

          <label className={optionCardClass(value.confirmGiveUpWrongDob, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmGiveUpWrongDob}
              onChange={(e) => update('confirmGiveUpWrongDob', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmGiveUpWrongDob} className="mt-0.5" />
            <span className="leading-relaxed">
              {DOB_CORRECTION_DECLARATION_POINTS.giveUpWrongDob}
            </span>
          </label>

          <label className={optionCardClass(value.confirmTrueAndAgree, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmTrueAndAgree}
              onChange={(e) => update('confirmTrueAndAgree', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmTrueAndAgree} className="mt-0.5" />
            <span className="leading-relaxed">
              {DOB_CORRECTION_DECLARATION_POINTS.trueAndAgree}
            </span>
          </label>
        </div>
      </div>

      {/* 7. Verification City (at the very bottom, auto-populated and editable) */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
          title="Verification City"
          question="In which city or place is the affidavit being verified or executed?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              State / Union Territory <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={value.verificationState}
              onChange={(val) => {
                if (readOnly) return;
                onVerificationStateManualEdit?.();
                update('verificationState', val);
              }}
              options={[
                ...INDIAN_28_STATES.map((s) => ({
                  value: s,
                  label: s,
                  group: '28 Indian States'
                })),
                ...INDIAN_8_UTS.map((ut) => ({
                  value: ut,
                  label: ut,
                  group: '8 Union Territories'
                }))
              ]}
              aria-label="Verification State or Union Territory"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              City / Place <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.verificationCity}
              onChange={(e) => {
                if (readOnly) return;
                onVerificationCityManualEdit?.();
                update('verificationCity', e.target.value);
              }}
              placeholder={getPlaceholder('Enter City / Place')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
