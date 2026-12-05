import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import { isValidDdMmYyyyDate } from './DobCorrectionAffidavitPage4';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export const UNEMPLOYMENT_WORK_STATUS_OPTIONS = [
  'Yes, I have no job and no regular salary or work income right now.',
  'Other situation like part-time, freelancer, content, or own work.'
] as const;

export const UNEMPLOYMENT_REASON_OPTIONS = [
  'Never worked before and looking for first job.',
  'Left job on my own or finished study/training.',
  'Contract ended, lay off, team cut, or business closed.',
  'Other reason.'
] as const;

export const UNEMPLOYMENT_SIDE_INCOME_OPTIONS = [
  'No active business, firm, or regular earning right now.',
  'Yes, there is some business, firm, or earning detail.'
] as const;

export const UNEMPLOYMENT_BOND_DISPUTE_OPTIONS = [
  'No, nothing like this.',
  'Yes.'
] as const;

export const UNEMPLOYMENT_DECLARATION_POINTS = {
  noActivePayrollOrRestriction:
    'I confirm I am not working on the payroll or active job of any other company right now, and I have no job rule, notice rule, or non-compete rule that stops me from taking a new job or making this statement.',
  trueWorkStatusShared:
    'I confirm I have shared my true work status and past job facts without hiding any active job, business, or important details.',
  honestStatementConsequences:
    'I confirm I am making this affidavit honestly, not to cheat anyone, get any false benefit/allowance, or hide anything, and I accept that if any detail I give is false, my offer/job/benefit can be cancelled and legal action or loss responsibility can fall on me under the law.',
  trueAndAgree:
    'I confirm all the details I give are true to my knowledge, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface UnemploymentAffidavitDetails {
  // 1. Current Work Status
  currentWorkStatus: '' | (typeof UNEMPLOYMENT_WORK_STATUS_OPTIONS)[number];
  currentSituationDetail: string;

  // 2. Unemployment Since & Last Job
  unemployedSinceDate: string;
  lastCompanyName: string;
  lastRoleDesignation: string;
  lastWorkingDate: string;

  // 3. Reason for Unemployment
  reasonForUnemployment: '' | (typeof UNEMPLOYMENT_REASON_OPTIONS)[number];
  otherReasonDetail: string;

  // 4. Purpose & Company / Office (Name FIRST, Reason LAST)
  recipientEntityName: string;
  exactPurposeReason: string;

  // 5. Side Income or Business Check
  sideIncomeStatus: '' | (typeof UNEMPLOYMENT_SIDE_INCOME_OPTIONS)[number];
  sideIncomeDetails: string;

  // 6. Job Bond, Notice & Exit Check
  bondOrDisputeStatus: '' | (typeof UNEMPLOYMENT_BOND_DISPUTE_OPTIONS)[number];
  bondOrDisputeDetails: string;

  // 7. Verification City
  verificationState: string;
  verificationCity: string;

  // 4 Mandatory Checkboxes
  confirmNoActivePayrollOrRestriction: boolean;
  confirmTrueWorkStatusShared: boolean;
  confirmHonestStatementConsequences: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_UNEMPLOYMENT_DETAILS: UnemploymentAffidavitDetails = {
  currentWorkStatus: '',
  currentSituationDetail: '',
  unemployedSinceDate: '',
  lastCompanyName: '',
  lastRoleDesignation: '',
  lastWorkingDate: '',
  reasonForUnemployment: '',
  otherReasonDetail: '',
  recipientEntityName: '',
  exactPurposeReason: '',
  sideIncomeStatus: '',
  sideIncomeDetails: '',
  bondOrDisputeStatus: '',
  bondOrDisputeDetails: '',
  verificationState: 'Uttar Pradesh',
  verificationCity: '',
  confirmNoActivePayrollOrRestriction: false,
  confirmTrueWorkStatusShared: false,
  confirmHonestStatementConsequences: false,
  confirmTrueAndAgree: false
};

export function validateUnemploymentPage4(
  details: UnemploymentAffidavitDetails
): string | null {
  if (!details.currentWorkStatus) {
    return 'Please select an option under Current Work Status.';
  }
  if (
    details.currentWorkStatus === UNEMPLOYMENT_WORK_STATUS_OPTIONS[1] &&
    !details.currentSituationDetail.trim()
  ) {
    return 'Please write your exact current situation clearly under Current Work Status.';
  }

  if (!isValidDdMmYyyyDate(details.unemployedSinceDate)) {
    return 'Please enter or select a valid "Unemployed since" date (DD/MM/YYYY).';
  }
  if (
    details.lastWorkingDate.trim() &&
    !isValidDdMmYyyyDate(details.lastWorkingDate)
  ) {
    return 'Please enter or select a valid Last working date (DD/MM/YYYY), or leave it blank.';
  }

  if (!details.reasonForUnemployment) {
    return 'Please select a reason under Reason for Unemployment.';
  }
  if (
    details.reasonForUnemployment === UNEMPLOYMENT_REASON_OPTIONS[3] &&
    !details.otherReasonDetail.trim()
  ) {
    return 'Please write the exact reason under Reason for Unemployment.';
  }

  if (!details.recipientEntityName.trim()) {
    return 'Please enter the Company, Department, Bank, Court, or Scheme Name.';
  }
  if (!details.exactPurposeReason.trim()) {
    return 'Please write the exact reason / purpose for submitting this affidavit.';
  }

  if (!details.sideIncomeStatus) {
    return 'Please select an option under Side Income or Business Check.';
  }
  if (
    details.sideIncomeStatus === UNEMPLOYMENT_SIDE_INCOME_OPTIONS[1] &&
    !details.sideIncomeDetails.trim()
  ) {
    return 'Please write full details clearly under Side Income or Business Check.';
  }

  if (!details.bondOrDisputeStatus) {
    return 'Please select an option under Job Bond, Notice & Exit Check.';
  }
  if (
    details.bondOrDisputeStatus === UNEMPLOYMENT_BOND_DISPUTE_OPTIONS[1] &&
    !details.bondOrDisputeDetails.trim()
  ) {
    return 'Please write full details clearly under Job Bond, Notice & Exit Check.';
  }

  if (!details.verificationState.trim()) {
    return 'Please select State under Verification City.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification City.';
  }

  if (
    !details.confirmNoActivePayrollOrRestriction ||
    !details.confirmTrueWorkStatusShared ||
    !details.confirmHonestStatementConsequences ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 mandatory declaration checkboxes before continuing.';
  }

  return null;
}

interface UnemploymentAffidavitPage4Props {
  value: UnemploymentAffidavitDetails;
  onChange: (next: UnemploymentAffidavitDetails) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const UnemploymentAffidavitPage4: React.FC<UnemploymentAffidavitPage4Props> = ({
  value,
  onChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof UnemploymentAffidavitDetails>(
    key: K,
    val: UnemploymentAffidavitDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Current Work Status */}
      <div className="space-y-3">
        <TopicHeader
          number={1}
          title="Current Work Status"
          question="Right now are you without a job and not getting salary, wages, or regular work income?"
          required
        />

        <div className="grid grid-cols-1 gap-2.5">
          {UNEMPLOYMENT_WORK_STATUS_OPTIONS.map((option) => {
            const isSelected = value.currentWorkStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="unemploymentCurrentWorkStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('currentWorkStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.currentWorkStatus === UNEMPLOYMENT_WORK_STATUS_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write your exact current situation clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.currentSituationDetail}
              onChange={(e) => update('currentSituationDetail', e.target.value)}
              placeholder={getPlaceholder('Explain clearly your current part-time, freelance, content, or independent work status and irregular/nil salary position...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 2. Unemployment Since & Last Job */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={2}
          title="Unemployment Since & Last Job"
          question="Since when have you been without a job and what were your last job details? (If you worked before)"
          required
        />

        <div className="max-w-md space-y-1">
          <div className="text-xs font-bold text-slate-800">
            Unemployed since <span className="text-red-500 font-bold">*</span>
          </div>
          <SmartDatePicker
            label="Write a date"
            value={value.unemployedSinceDate}
            onChange={(val) => update('unemployedSinceDate', val)}
            required
            compact
            placeholder="DD/MM/YYYY"
          />
          <p className="text-[11px] font-medium text-slate-500">
            Date you became unemployed
          </p>
        </div>

        {/* Optional Last Job Details */}
        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                Last company / role and end date
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional (If worked before)
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Company / office name
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.lastCompanyName}
                  onChange={(e) => update('lastCompanyName', e.target.value)}
                  placeholder={getPlaceholder('e.g. ABC Infotech Pvt. Ltd., Noida')}
                  className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Role / Designation
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.lastRoleDesignation}
                    onChange={(e) => update('lastRoleDesignation', e.target.value)}
                    placeholder={getPlaceholder('e.g. Operations Executive / Trainee')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <SmartDatePicker
                    label="Last working date"
                    value={value.lastWorkingDate}
                    onChange={(val) => update('lastWorkingDate', val)}
                    compact
                    placeholder="DD/MM/YYYY"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Reason for Unemployment */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Reason for Unemployment"
          question="Why are you without a job right now or why did your last job end?"
          required
        />

        <div className="grid grid-cols-1 gap-2.5">
          {UNEMPLOYMENT_REASON_OPTIONS.map((option) => {
            const isSelected = value.reasonForUnemployment === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="unemploymentReason"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('reasonForUnemployment', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.reasonForUnemployment === UNEMPLOYMENT_REASON_OPTIONS[3] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write the exact reason <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.otherReasonDetail}
              onChange={(e) => update('otherReasonDetail', e.target.value)}
              placeholder={getPlaceholder('Write clearly why you are currently unemployed or why your previous employment ended...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 4. Purpose & Company / Office (Name FIRST, Reason LAST) */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={4}
          title="Purpose & Company / Office"
          question="Why are you making this affidavit and which company, office, court, or scheme will get it?"
          required
        />

        <div className="space-y-3">
          <div>
            <div className="text-xs font-bold text-slate-800 mb-0.5">
              Company, Department, Bank, Court, or Scheme Name <span className="text-red-500 font-bold">*</span>
            </div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Write name of the company, department, bank, court, or scheme
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.recipientEntityName}
              onChange={(e) => update('recipientEntityName', e.target.value)}
              placeholder={getPlaceholder('e.g. Infosys Limited / State Bank of India / District Employment Office / Hon\'ble Family Court')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-800 mb-0.5">
              Exact Reason / Purpose <span className="text-red-500 font-bold">*</span>
            </div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Write exact reason why you are submitting this affidavit
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.exactPurposeReason}
              onChange={(e) => update('exactPurposeReason', e.target.value)}
              placeholder={getPlaceholder('e.g. Submitting for pre-joining background verification to confirm current non-employment / Applying for education loan moratorium / Scheme eligibility...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 5. Side Income or Business Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="Side Income or Business Check"
          question="Do you have any active business, firm, partnership, director role, freelance work, or regular money coming in right now?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {UNEMPLOYMENT_SIDE_INCOME_OPTIONS.map((option) => {
            const isSelected = value.sideIncomeStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="unemploymentSideIncomeStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('sideIncomeStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.sideIncomeStatus === UNEMPLOYMENT_SIDE_INCOME_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.sideIncomeDetails}
              onChange={(e) => update('sideIncomeDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any active business, firm, partnership, directorship, freelance engagement, or regular earnings...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 6. Job Bond, Notice & Exit Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Job Bond, Notice & Exit Check"
          question="Do you have any pending notice period, training bond, money due to a past employer, or any dispute/case from a past job?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {UNEMPLOYMENT_BOND_DISPUTE_OPTIONS.map((option) => {
            const isSelected = value.bondOrDisputeStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="unemploymentBondDisputeStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('bondOrDisputeStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.bondOrDisputeStatus === UNEMPLOYMENT_BOND_DISPUTE_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.bondOrDisputeDetails}
              onChange={(e) => update('bondOrDisputeDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any pending notice period, bond amount, employer dues, or employment dispute/case...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 7. Verification City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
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

      {/* 8. Declarations */}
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
          <label className={optionCardClass(value.confirmNoActivePayrollOrRestriction, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoActivePayrollOrRestriction}
              onChange={(e) => update('confirmNoActivePayrollOrRestriction', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoActivePayrollOrRestriction} className="mt-0.5" />
            <span className="leading-relaxed">
              {UNEMPLOYMENT_DECLARATION_POINTS.noActivePayrollOrRestriction}
            </span>
          </label>

          <label className={optionCardClass(value.confirmTrueWorkStatusShared, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmTrueWorkStatusShared}
              onChange={(e) => update('confirmTrueWorkStatusShared', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmTrueWorkStatusShared} className="mt-0.5" />
            <span className="leading-relaxed">
              {UNEMPLOYMENT_DECLARATION_POINTS.trueWorkStatusShared}
            </span>
          </label>

          <label className={optionCardClass(value.confirmHonestStatementConsequences, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmHonestStatementConsequences}
              onChange={(e) => update('confirmHonestStatementConsequences', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmHonestStatementConsequences} className="mt-0.5" />
            <span className="leading-relaxed">
              {UNEMPLOYMENT_DECLARATION_POINTS.honestStatementConsequences}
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
              {UNEMPLOYMENT_DECLARATION_POINTS.trueAndAgree}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};
