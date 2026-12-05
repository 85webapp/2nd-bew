import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';
import { isValidDdMmYyyyDate } from './DobCorrectionAffidavitPage4';

export const LOSS_POLICE_REPORT_OPTIONS = [
  'Yes, searched thoroughly and filed a police complaint / lost report',
  'Yes, searched thoroughly but no police complaint yet'
] as const;

export const LOSS_PURPOSE_OPTIONS = [
  'To get a duplicate copy',
  'To re-issue / reuse for official work',
  'To update an official record',
  'Other purpose'
] as const;

export const LOSS_DECLARATION_POINTS = {
  notSecurityOrHeld:
    'I confirm the lost document is not given as security, kept on loan/pledge, or held by anyone else to my knowledge.',
  ifFoundLater:
    'If I find the lost document later, I will inform the office/authority or handle it as required, and I will not misuse it.',
  honestIntent:
    'I confirm I am making the affidavit honestly to get my work done, not to cheat anyone, hide debts/money, or escape any legal or police case.',
  trueAndAgree:
    'I confirm all the details I gave are true, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface LossOfDocumentDetails {
  // 1. Loss of Document Details
  lostDocumentName: string;
  lostDocumentNumber: string;
  lostDocumentDetails: string;

  // 2. When, Where, and How Lost
  dateOfLoss: string;
  lostPlace: string;
  howLostDescription: string;

  // 3. Search and Police Report
  searchAndPoliceStatus: '' | (typeof LOSS_POLICE_REPORT_OPTIONS)[number];
  policeReportReference: string;
  searchReasonOrNote: string;

  // 4. Purpose of Affidavit
  purposes: string[];
  officeBankSchoolDeptName: string;
  exactPurposeText: string;

  // 5. Verification City
  verificationState: string;
  verificationCity: string;

  // 6. Declarations (4 mandatory checkboxes)
  confirmNotSecurityOrHeld: boolean;
  confirmIfFoundLater: boolean;
  confirmHonestIntent: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_LOSS_OF_DOCUMENT_DETAILS: LossOfDocumentDetails = {
  lostDocumentName: '',
  lostDocumentNumber: '',
  lostDocumentDetails: '',
  dateOfLoss: '',
  lostPlace: '',
  howLostDescription: '',
  searchAndPoliceStatus: '',
  policeReportReference: '',
  searchReasonOrNote: '',
  purposes: [],
  officeBankSchoolDeptName: '',
  exactPurposeText: '',
  verificationState: 'Uttar Pradesh',
  verificationCity: '',
  confirmNotSecurityOrHeld: false,
  confirmIfFoundLater: false,
  confirmHonestIntent: false,
  confirmTrueAndAgree: false
};

export function validateLossOfDocumentPage4(details: LossOfDocumentDetails): string | null {
  if (!details.lostDocumentName.trim()) {
    return 'Please enter Lost Document Name.';
  }
  if (!details.lostDocumentNumber.trim()) {
    return 'Please enter Lost Document Number.';
  }
  if (!details.lostDocumentDetails.trim()) {
    return 'Please enter Lost Document Details.';
  }
  if (!isValidDdMmYyyyDate(details.dateOfLoss)) {
    return 'Please enter or select a valid Date of Loss (DD/MM/YYYY).';
  }
  if (!details.lostPlace.trim()) {
    return 'Please enter Lost Document Place.';
  }
  if (!details.howLostDescription.trim()) {
    return 'Please explain how the document was lost.';
  }
  if (!details.searchAndPoliceStatus) {
    return 'Please select an option under Search and Police Report.';
  }
  if (details.purposes.length === 0) {
    return 'Please select at least one option under Purpose of Affidavit.';
  }
  if (!details.officeBankSchoolDeptName.trim()) {
    return 'Please enter Office, bank, school, or department name.';
  }
  if (!details.exactPurposeText.trim()) {
    return 'Please write the exact purpose under Purpose of Affidavit.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select State under Verification City.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification City.';
  }
  if (
    !details.confirmNotSecurityOrHeld ||
    !details.confirmIfFoundLater ||
    !details.confirmHonestIntent ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 declaration checkboxes before continuing.';
  }
  return null;
}

interface LossOfDocumentAffidavitPage4Props {
  value: LossOfDocumentDetails;
  onChange: (next: LossOfDocumentDetails) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const LossOfDocumentAffidavitPage4: React.FC<LossOfDocumentAffidavitPage4Props> = ({
  value,
  onChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof LossOfDocumentDetails>(
    key: K,
    val: LossOfDocumentDetails[K]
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
      {/* 1. Loss of Document Details */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="Loss of Document Details"
          question="Which document is lost and what are its details or number?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Lost Document Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.lostDocumentName}
              onChange={(e) => update('lostDocumentName', e.target.value)}
              placeholder={getPlaceholder('e.g. Class 10 Marksheet / Original Sale Deed / Vehicle RC')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Lost Document Number <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.lostDocumentNumber}
              onChange={(e) => update('lostDocumentNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. Certificate No. / Roll No. / Reg. No.')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Lost Document Details <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.lostDocumentDetails}
            onChange={(e) => update('lostDocumentDetails', e.target.value)}
            placeholder={getPlaceholder('Mention issuing board/authority, issue year, property/vehicle details, or holder particulars...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 2. When, Where, and How Lost */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={2}
          title="When, Where, and How Lost"
          question="When, where, and how did you lose the document?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <SmartDatePicker
              label="Date of Loss"
              value={value.dateOfLoss}
              onChange={(val) => update('dateOfLoss', val)}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Lost Document Place <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.lostPlace}
              onChange={(e) => update('lostPlace', e.target.value)}
              placeholder={getPlaceholder('e.g. Sector 18 Metro Station, Noida / Transit to Delhi')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            How the Document Was Lost <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.howLostDescription}
            onChange={(e) => update('howLostDescription', e.target.value)}
            placeholder={getPlaceholder('e.g. Misplaced my document folder while commuting / lost during house shifting...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 3. Search and Police Report */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Search and Police Report"
          question="Did you look for the document and did you file a police complaint or lost report?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {LOSS_POLICE_REPORT_OPTIONS.map((option) => {
            const isSelected = value.searchAndPoliceStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="lossPoliceStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('searchAndPoliceStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.searchAndPoliceStatus === LOSS_POLICE_REPORT_OPTIONS[0] && (
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3 space-y-1.5 animate-fadeIn">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700">
                Police Station / NCR / Lost Report Number &amp; Date
              </label>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                Optional
              </span>
            </div>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.policeReportReference}
              onChange={(e) => update('policeReportReference', e.target.value)}
              placeholder={getPlaceholder('e.g. Lost Report / NCR No. 1245/2026, Sector 20 Police Station')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        )}

        {value.searchAndPoliceStatus === LOSS_POLICE_REPORT_OPTIONS[1] && (
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-2 animate-fadeIn">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                Reason or note if needed
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </div>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.searchReasonOrNote}
              onChange={(e) => update('searchReasonOrNote', e.target.value)}
              placeholder={getPlaceholder('Add any search efforts or reason why a police complaint has not been filed yet...')}
              className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        )}
      </div>

      {/* 4. Purpose of Affidavit */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={4}
          title="Purpose of Affidavit"
          question="Why do you need this lost document affidavit and where will you use it?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {LOSS_PURPOSE_OPTIONS.map((option) => {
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

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Office, bank, school, or department name <span className="text-red-500 font-bold">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.officeBankSchoolDeptName}
            onChange={(e) => update('officeBankSchoolDeptName', e.target.value)}
            placeholder={getPlaceholder('e.g. CBSE Regional Office / State Bank of India / RTO Office')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Write the exact purpose <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.exactPurposeText}
            onChange={(e) => update('exactPurposeText', e.target.value)}
            placeholder={getPlaceholder('e.g. To apply for duplicate Class 10 marksheet from CBSE board / duplicate RC from RTO...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 5. Verification City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="Verification City"
          question="In which city are you signing or getting this affidavit verified?"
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

      {/* 6. Declarations */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Declarations <span className="text-red-500 font-bold">*</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            All 4 required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confirmNotSecurityOrHeld, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNotSecurityOrHeld}
              onChange={(e) => update('confirmNotSecurityOrHeld', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNotSecurityOrHeld} className="mt-0.5" />
            <span className="leading-relaxed">{LOSS_DECLARATION_POINTS.notSecurityOrHeld}</span>
          </label>

          <label className={optionCardClass(value.confirmIfFoundLater, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmIfFoundLater}
              onChange={(e) => update('confirmIfFoundLater', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmIfFoundLater} className="mt-0.5" />
            <span className="leading-relaxed">{LOSS_DECLARATION_POINTS.ifFoundLater}</span>
          </label>

          <label className={optionCardClass(value.confirmHonestIntent, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmHonestIntent}
              onChange={(e) => update('confirmHonestIntent', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmHonestIntent} className="mt-0.5" />
            <span className="leading-relaxed">{LOSS_DECLARATION_POINTS.honestIntent}</span>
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
            <span className="leading-relaxed">{LOSS_DECLARATION_POINTS.trueAndAgree}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
