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

export const INCOME_PERIOD_MODE_OPTIONS = [
  'Financial Year (FY / AY)',
  'Custom Start to End Date'
] as const;

export const INCOME_FY_PRESET_OPTIONS = [
  'FY 2026-27 (AY 2027-28)',
  'FY 2025-26 (AY 2026-27)',
  'FY 2024-25 (AY 2025-26)',
  'FY 2023-24 (AY 2024-25)',
  'Other / Write Manually'
] as const;

export const INCOME_BASIS_OPTIONS = [
  'Yearly (Per Annum)',
  'Monthly (Per Month)',
  'For a Specific Period'
] as const;

export const INCOME_TAX_STATUS_OPTIONS = [
  'Tax return / ITR filed or tax record kept for this period',
  'No tax return filed or not needed for this period'
] as const;

export const INCOME_FAMILY_MODE_OPTIONS = [
  'Only my own personal income',
  'Family or household income is also part of this'
] as const;

export const INCOME_DISPUTE_OPTIONS = [
  'No, nothing like this.',
  'Yes, there is a notice, dispute, or case.'
] as const;

export const INCOME_DECLARATION_POINTS = {
  trueAndAllSources:
    'I confirm I have shared my true income and all income sources I know of, and I have not hidden any income, asset, or important fact to cheat or escape tax, loan, or legal duties.',
  noFraudPurpose:
    'I confirm I am not making this affidavit for any fraud, fake claim, or illegal purpose.',
  acceptLegalActionIfFalse:
    'I accept that if any income details, proof, or statement I give turn out false or a hidden fact, I can face strict legal action, case, prosecution, fine, cancellation of benefits, and responsibility for loss or damage under the law.',
  trueAndAgree:
    'I confirm all the details I give are true to my knowledge, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface IncomeAffidavitDetails {
  // 1. Income Year / Period
  periodMode: (typeof INCOME_PERIOD_MODE_OPTIONS)[number];
  financialYearPreset: string;
  financialYearCustom: string;
  periodStartDate: string;
  periodEndDate: string;

  // 2. Sources of Income (Multi-select)
  hasJobSalary: boolean;
  jobSalaryDetails: string;

  hasBusinessWork: boolean;
  businessWorkDetails: string;

  hasRentInvestments: boolean;
  rentInvestmentsDetails: string;

  hasOtherIncome: boolean;
  otherIncomeDetails: string;

  // 3. Total Income Amount
  totalIncomeRupees: string;
  incomeBasis: '' | (typeof INCOME_BASIS_OPTIONS)[number];
  incomeBasisSpecificPeriod: string;

  // 4. Proof and Tax Status
  incomeProofDetails: string;
  taxReturnStatus: '' | (typeof INCOME_TAX_STATUS_OPTIONS)[number];
  itrOrTaxDetails: string;
  noTaxReturnReason: string;

  // 5. Purpose and Department
  purposeAndDepartment: string;

  // 6. Family or Household Income & Dependents Note
  familyIncomeMode: '' | (typeof INCOME_FAMILY_MODE_OPTIONS)[number];
  familyIncomeDetails: string;
  dependentsFamilyNote: string;

  // 7. Tax Notice / Dispute
  taxNoticeDisputeStatus: '' | (typeof INCOME_DISPUTE_OPTIONS)[number];
  taxNoticeDisputeDetails: string;

  // 8. Verification City
  verificationState: string;
  verificationCity: string;

  // 4 Mandatory Checkboxes
  confirmTrueAndAllSources: boolean;
  confirmNoFraudPurpose: boolean;
  confirmAcceptLegalActionIfFalse: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_INCOME_AFFIDAVIT_DETAILS: IncomeAffidavitDetails = {
  periodMode: 'Financial Year (FY / AY)',
  financialYearPreset: 'FY 2025-26 (AY 2026-27)',
  financialYearCustom: '',
  periodStartDate: '',
  periodEndDate: '',
  hasJobSalary: false,
  jobSalaryDetails: '',
  hasBusinessWork: false,
  businessWorkDetails: '',
  hasRentInvestments: false,
  rentInvestmentsDetails: '',
  hasOtherIncome: false,
  otherIncomeDetails: '',
  totalIncomeRupees: '',
  incomeBasis: '',
  incomeBasisSpecificPeriod: '',
  incomeProofDetails: '',
  taxReturnStatus: '',
  itrOrTaxDetails: '',
  noTaxReturnReason: '',
  purposeAndDepartment: '',
  familyIncomeMode: '',
  familyIncomeDetails: '',
  dependentsFamilyNote: '',
  taxNoticeDisputeStatus: '',
  taxNoticeDisputeDetails: '',
  verificationState: 'Uttar Pradesh',
  verificationCity: '',
  confirmTrueAndAllSources: false,
  confirmNoFraudPurpose: false,
  confirmAcceptLegalActionIfFalse: false,
  confirmTrueAndAgree: false
};

export function formatIncomePeriodSummary(details: IncomeAffidavitDetails): string {
  if (details.periodMode === 'Custom Start to End Date') {
    return `${details.periodStartDate} to ${details.periodEndDate}`;
  }
  if (details.financialYearPreset === 'Other / Write Manually') {
    return details.financialYearCustom.trim();
  }
  return details.financialYearPreset;
}

export function formatIncomeBasisSummary(details: IncomeAffidavitDetails): string {
  if (details.incomeBasis === 'For a Specific Period' && details.incomeBasisSpecificPeriod.trim()) {
    return `For a Specific Period (${details.incomeBasisSpecificPeriod.trim()})`;
  }
  return details.incomeBasis;
}

export function validateIncomeAffidavitPage4(details: IncomeAffidavitDetails): string | null {
  if (details.periodMode === 'Financial Year (FY / AY)') {
    if (!details.financialYearPreset) {
      return 'Please select the Financial Year / Assessment Year for this income.';
    }
    if (
      details.financialYearPreset === 'Other / Write Manually' &&
      !details.financialYearCustom.trim()
    ) {
      return 'Please enter the Financial Year, Assessment Year, or period manually.';
    }
  } else {
    if (!isValidDdMmYyyyDate(details.periodStartDate)) {
      return 'Please enter or select a valid Period Start Date (DD/MM/YYYY).';
    }
    if (!isValidDdMmYyyyDate(details.periodEndDate)) {
      return 'Please enter or select a valid Period End Date (DD/MM/YYYY).';
    }
  }

  if (
    !details.hasJobSalary &&
    !details.hasBusinessWork &&
    !details.hasRentInvestments &&
    !details.hasOtherIncome
  ) {
    return 'Please select at least one Source of Income.';
  }
  if (details.hasJobSalary && !details.jobSalaryDetails.trim()) {
    return 'Please enter Employer / Company Name or Details under Job or Salary.';
  }
  if (details.hasBusinessWork && !details.businessWorkDetails.trim()) {
    return 'Please enter Business / Firm / Work Name or Details.';
  }
  if (details.hasRentInvestments && !details.rentInvestmentsDetails.trim()) {
    return 'Please enter Source Details under Rent / Property / Bank Interest or Investments.';
  }
  if (details.hasOtherIncome && !details.otherIncomeDetails.trim()) {
    return 'Please write full details clearly under Other Incomes / No Regular Income.';
  }

  if (!details.totalIncomeRupees.trim()) {
    return 'Please enter Total Income amount in Rupees (enter 0 if Nil).';
  }
  if (!details.incomeBasis) {
    return 'Please select Income Basis (Yearly, Monthly, or Specific Period).';
  }
  if (
    details.incomeBasis === 'For a Specific Period' &&
    !details.incomeBasisSpecificPeriod.trim()
  ) {
    return 'Please mention the specific period (e.g. For 6 months).';
  }

  if (!details.incomeProofDetails.trim()) {
    return 'Please enter your Income Proof Details under Proof and Tax Status.';
  }
  if (!details.taxReturnStatus) {
    return 'Please select your Tax Return / ITR Status.';
  }
  if (
    details.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[0] &&
    !details.itrOrTaxDetails.trim()
  ) {
    return 'Please enter ITR / Acknowledgment / Tax Details.';
  }
  if (
    details.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[1] &&
    !details.noTaxReturnReason.trim()
  ) {
    return 'Please write the reason clearly for no tax return filed.';
  }

  if (!details.purposeAndDepartment.trim()) {
    return 'Please enter the exact purpose and department / bank / college / court name.';
  }

  if (!details.familyIncomeMode) {
    return 'Please select whether this affidavit is for personal or family/household income.';
  }
  if (
    details.familyIncomeMode === INCOME_FAMILY_MODE_OPTIONS[1] &&
    !details.familyIncomeDetails.trim()
  ) {
    return 'Please write family member details and income clearly.';
  }

  if (!details.taxNoticeDisputeStatus) {
    return 'Please select an option under Tax Notice / Dispute.';
  }
  if (
    details.taxNoticeDisputeStatus === INCOME_DISPUTE_OPTIONS[1] &&
    !details.taxNoticeDisputeDetails.trim()
  ) {
    return 'Please write full details clearly under Tax Notice / Dispute.';
  }

  if (!details.verificationState.trim()) {
    return 'Please select State under Verification City.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification City.';
  }

  if (
    !details.confirmTrueAndAllSources ||
    !details.confirmNoFraudPurpose ||
    !details.confirmAcceptLegalActionIfFalse ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 mandatory declaration checkboxes before continuing.';
  }

  return null;
}

interface IncomeAffidavitPage4Props {
  value: IncomeAffidavitDetails;
  onChange: (next: IncomeAffidavitDetails) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const IncomeAffidavitPage4: React.FC<IncomeAffidavitPage4Props> = ({
  value,
  onChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof IncomeAffidavitDetails>(
    key: K,
    val: IncomeAffidavitDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Income Year / Period */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="Income Year / Period"
          question="For which financial year, tax year, or time period are you showing this income?"
          required
        />

        {/* Quick Mode Switcher */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
          {INCOME_PERIOD_MODE_OPTIONS.map((mode) => (
            <button
              key={mode}
              type="button"
              disabled={readOnly}
              onClick={() => update('periodMode', mode)}
              className={`px-3 py-1.5 rounded-lg transition-colors ${readOnly ? 'cursor-default' : 'cursor-pointer'} ${
                value.periodMode === mode
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        {value.periodMode === 'Financial Year (FY / AY)' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Select Financial Year / Assessment Year <span className="text-red-500 font-bold">*</span>
              </label>
              <WhiteSelect
                variant="compact"
                value={value.financialYearPreset}
                onChange={(val) => update('financialYearPreset', val)}
                options={[...INCOME_FY_PRESET_OPTIONS]}
                aria-label="Financial Year / Assessment Year"
              />
            </div>

            {value.financialYearPreset === 'Other / Write Manually' && (
              <div className="animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Write Financial Year / Tax Year <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.financialYearCustom}
                  onChange={(e) => update('financialYearCustom', e.target.value)}
                  placeholder={getPlaceholder('e.g. FY 2022-23 (AY 2023-24)')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
            <SmartDatePicker
              label="Period Start Date"
              value={value.periodStartDate}
              onChange={(val) => update('periodStartDate', val)}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
            <SmartDatePicker
              label="Period End Date"
              value={value.periodEndDate}
              onChange={(val) => update('periodEndDate', val)}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
          </div>
        )}
      </div>

      {/* 2. Sources of Income */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Sources of Income"
          question="Where does your money or income come from? (Tick all that apply)"
          required
        />

        <div className="space-y-2.5">
          {/* Option 1: Job or Salary */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasJobSalary, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasJobSalary}
                onChange={(e) => update('hasJobSalary', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasJobSalary} className="mt-0.5" />
              <span>Job or Salary</span>
            </label>

            {value.hasJobSalary && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Employer / Company Name or Details <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.jobSalaryDetails}
                  onChange={(e) => update('jobSalaryDetails', e.target.value)}
                  placeholder={getPlaceholder('e.g. Private Employee / Software Engineer at ABC Pvt. Ltd.')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* Option 2: Business / Shop / Firm / Work or Freelance */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasBusinessWork, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasBusinessWork}
                onChange={(e) => update('hasBusinessWork', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasBusinessWork} className="mt-0.5" />
              <span>Business / Shop / Firm / Work or Freelance</span>
            </label>

            {value.hasBusinessWork && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Business / Firm / Work Name or Details <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.businessWorkDetails}
                  onChange={(e) => update('businessWorkDetails', e.target.value)}
                  placeholder={getPlaceholder('e.g. Retail Garment Shop (Sharma Traders) / Freelance Designer')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* Option 3: Rent / Property / Bank Interest or Investments */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasRentInvestments, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasRentInvestments}
                onChange={(e) => update('hasRentInvestments', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasRentInvestments} className="mt-0.5" />
              <span>Rent / Property / Bank Interest or Investments</span>
            </label>

            {value.hasRentInvestments && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Source Details <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.rentInvestmentsDetails}
                  onChange={(e) => update('rentInvestmentsDetails', e.target.value)}
                  placeholder={getPlaceholder('e.g. Rental income from residential floor / Bank FD interest')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* Option 4: Other Incomes (Mixed Sources or No Regular Income) */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasOtherIncome, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasOtherIncome}
                onChange={(e) => update('hasOtherIncome', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasOtherIncome} className="mt-0.5" />
              <span>Other Incomes (Mixed Sources / Agriculture / Pension / No Regular Income)</span>
            </label>

            {value.hasOtherIncome && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Write full details clearly <span className="text-red-500 font-bold">*</span>
                </label>
                <AutoExpandTextarea
                  minRows={2}
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.otherIncomeDetails}
                  onChange={(e) => update('otherIncomeDetails', e.target.value)}
                  placeholder={getPlaceholder('Explain clearly other income sources (agriculture, pension, tuition, family support, or nil regular income)...')}
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Total Income Amount */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={3}
          title="Total Income Amount"
          question="How much is your total income for this period and is it yearly, monthly, or for a set time?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Total Income (in ₹ Rupees) <span className="text-red-500 font-bold">*</span>
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-xs sm:text-sm font-bold text-slate-500 pointer-events-none">
                ₹
              </span>
              <input
                type="text"
                inputMode="numeric"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.totalIncomeRupees}
                onChange={(e) =>
                  update('totalIncomeRupees', e.target.value.replace(/[^0-9.,]/g, ''))
                }
                placeholder={getPlaceholder('e.g. 4,50,000')}
                className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Basis (Yearly / Monthly / Period) <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={value.incomeBasis}
              placeholder="Select Yearly, Monthly, or Specific Period"
              onChange={(val) =>
                update('incomeBasis', val as IncomeAffidavitDetails['incomeBasis'])
              }
              options={[...INCOME_BASIS_OPTIONS]}
              aria-label="Income Basis"
            />
          </div>
        </div>

        {value.incomeBasis === 'For a Specific Period' && (
          <div className="animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Mention the specific period <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.incomeBasisSpecificPeriod}
              onChange={(e) => update('incomeBasisSpecificPeriod', e.target.value)}
              placeholder={getPlaceholder('e.g. Total income for 6 months (April 2025 to September 2025)')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 4. Proof and Tax Status */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={4}
          title="Proof and Tax Status"
          question="What proof do you have for this income, and what is your tax return/ITR status?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Proof details <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.incomeProofDetails}
            onChange={(e) => update('incomeProofDetails', e.target.value)}
            placeholder={getPlaceholder('Write details of salary slip, bank statement, Form 16, rent/business record, or certificate available...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="space-y-2.5">
          <div className="text-xs font-bold text-slate-700">
            Tax Return / ITR Status <span className="text-red-500 font-bold">*</span>
          </div>

          {/* ITR Filed */}
          <div className="space-y-2">
            <label
              className={optionCardClass(
                value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[0],
                cardExtra
              )}
            >
              <input
                type="radio"
                name="incomeTaxReturnStatus"
                disabled={readOnly}
                checked={value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[0]}
                onChange={() => update('taxReturnStatus', INCOME_TAX_STATUS_OPTIONS[0])}
                className="sr-only"
              />
              <CircleIndicator checked={value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[0]} />
              <span>{INCOME_TAX_STATUS_OPTIONS[0]}</span>
            </label>

            {value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[0] && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ITR / Acknowledgment / Tax Details <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.itrOrTaxDetails}
                  onChange={(e) => update('itrOrTaxDetails', e.target.value)}
                  placeholder={getPlaceholder('e.g. ITR-1 filed for AY 2025-26, Ack No. 123456789012345')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* No ITR Filed */}
          <div className="space-y-2">
            <label
              className={optionCardClass(
                value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[1],
                cardExtra
              )}
            >
              <input
                type="radio"
                name="incomeTaxReturnStatus"
                disabled={readOnly}
                checked={value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[1]}
                onChange={() => update('taxReturnStatus', INCOME_TAX_STATUS_OPTIONS[1])}
                className="sr-only"
              />
              <CircleIndicator checked={value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[1]} />
              <span>{INCOME_TAX_STATUS_OPTIONS[1]}</span>
            </label>

            {value.taxReturnStatus === INCOME_TAX_STATUS_OPTIONS[1] && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Write reason clearly <span className="text-red-500 font-bold">*</span>
                </label>
                <AutoExpandTextarea
                  minRows={2}
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.noTaxReturnReason}
                  onChange={(e) => update('noTaxReturnReason', e.target.value)}
                  placeholder={getPlaceholder('e.g. Total annual income is below the basic taxable exemption limit...')}
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. Purpose and Department */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="Purpose and Department"
          question="Why are you making this income affidavit, and which office, court, bank, or department will get it?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Purpose, office, or court <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.purposeAndDepartment}
            onChange={(e) => update('purposeAndDepartment', e.target.value)}
            placeholder={getPlaceholder('Write exact reason and name of the department, bank, college, scheme, or court...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 6. Family or Household Income */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={6}
          title="Family or Household Income"
          question="Is this affidavit only for your own income, or is family/household income also involved?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {INCOME_FAMILY_MODE_OPTIONS.map((option) => {
            const isSelected = value.familyIncomeMode === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="incomeFamilyMode"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('familyIncomeMode', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.familyIncomeMode === INCOME_FAMILY_MODE_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write family member details and income clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.familyIncomeDetails}
              onChange={(e) => update('familyIncomeDetails', e.target.value)}
              placeholder={getPlaceholder('Mention each earning family member name, relation, source, and combined annual household income...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {/* Dependents / Family Note (Optional) */}
        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                Dependents / Family Note
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Write if anyone is dependent on you or if another family member earns
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.dependentsFamilyNote}
              onChange={(e) => update('dependentsFamilyNote', e.target.value)}
              placeholder={getPlaceholder('e.g. Supporting parents and two children; spouse is a homemaker...')}
              className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* 7. Tax Notice / Dispute */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
          title="Tax Notice / Dispute"
          question="Do you have any tax notice, audit, income dispute, loan default, or court/police case linked to your income or asset?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {INCOME_DISPUTE_OPTIONS.map((option) => {
            const isSelected = value.taxNoticeDisputeStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="incomeTaxDisputeStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('taxNoticeDisputeStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.taxNoticeDisputeStatus === INCOME_DISPUTE_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.taxNoticeDisputeDetails}
              onChange={(e) => update('taxNoticeDisputeDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any tax notice, assessment, loan dispute, or pending proceeding...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 8. Verification City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={8}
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

      {/* 9. Declarations */}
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
          <label className={optionCardClass(value.confirmTrueAndAllSources, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmTrueAndAllSources}
              onChange={(e) => update('confirmTrueAndAllSources', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmTrueAndAllSources} className="mt-0.5" />
            <span className="leading-relaxed">{INCOME_DECLARATION_POINTS.trueAndAllSources}</span>
          </label>

          <label className={optionCardClass(value.confirmNoFraudPurpose, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoFraudPurpose}
              onChange={(e) => update('confirmNoFraudPurpose', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoFraudPurpose} className="mt-0.5" />
            <span className="leading-relaxed">{INCOME_DECLARATION_POINTS.noFraudPurpose}</span>
          </label>

          <label className={optionCardClass(value.confirmAcceptLegalActionIfFalse, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmAcceptLegalActionIfFalse}
              onChange={(e) => update('confirmAcceptLegalActionIfFalse', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmAcceptLegalActionIfFalse} className="mt-0.5" />
            <span className="leading-relaxed">{INCOME_DECLARATION_POINTS.acceptLegalActionIfFalse}</span>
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
            <span className="leading-relaxed">{INCOME_DECLARATION_POINTS.trueAndAgree}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
