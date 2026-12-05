import React from 'react';
import { WhiteSelect } from '../WhiteSelect';
import { TopicHeader } from '../TopicHeader';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import {
  AgreementValiditySection,
  AgreementValidityValue,
  DEFAULT_AGREEMENT_VALIDITY,
  isAgreementValidityValid
} from '../AgreementValiditySection';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export type ProprietorshipFeeType =
  | ''
  | 'Fixed amount / fees'
  | 'Percentage or Share'
  | 'Other Financial Condition'
  | 'No Fees / Not Applicable';

export type ProprietorshipCancelNoticeType = '' | '1_year' | 'immediate' | 'custom';
export type ProprietorshipCancelNoticeUnit = 'Day' | 'Week' | 'Month' | 'Year';

export interface ProprietorshipDeedDetails {
  declarationFacts: string;
  businessName: string;
  financialConditionType: ProprietorshipFeeType;
  fixedAmountRupees: string;
  paymentCompletionProofs: string[];
  percentageShare: string;
  otherFinancialTerms: string;
  territory: '' | 'India Only' | 'Worldwide' | 'Specific State / City';
  territorySpecific: string;
  applicablePlatform:
    | ''
    | 'All platforms/general use'
    | 'Specific website, app, or online'
    | 'Offline/physical business only'
    | 'Other platform or medium';
  platformWebsiteOrApp: string;
  platformOtherDetail: string;
  cancelNoticeType: ProprietorshipCancelNoticeType;
  cancelNoticeNumber: number;
  cancelNoticeUnit: ProprietorshipCancelNoticeUnit;
  officialNoticeMethod: string;
  writtenRulesChecks: string[];
  truthConfirmed: boolean;
  responsibilityAccepted: boolean;
  hasExtraNote: boolean;
  extraNoteText: string;
  declarationValidity: AgreementValidityValue;
  soleOwnershipDeclared: boolean;
}

export const PROPRIETORSHIP_FEE_OPTIONS: Exclude<ProprietorshipFeeType, ''>[] = [
  'Fixed amount / fees',
  'Percentage or Share',
  'Other Financial Condition',
  'No Fees / Not Applicable'
];

export const PROPRIETORSHIP_PAYMENT_PROOF_OPTIONS = [
  'Online transfer',
  'Bank received',
  'Cash with received',
  'Check with cleared'
];

export const PROPRIETORSHIP_TERRITORY_OPTIONS: Array<
  'India Only' | 'Worldwide' | 'Specific State / City'
> = ['India Only', 'Worldwide', 'Specific State / City'];

export const PROPRIETORSHIP_PLATFORM_OPTIONS: Array<
  | 'All platforms/general use'
  | 'Specific website, app, or online'
  | 'Offline/physical business only'
  | 'Other platform or medium'
> = [
  'All platforms/general use',
  'Specific website, app, or online',
  'Offline/physical business only',
  'Other platform or medium'
];

export const PROPRIETORSHIP_NOTICE_METHOD_OPTIONS = [
  'By email or address given',
  'By email and post (speed post/registered post)',
  'By any clear written message'
];

export const PROPRIETORSHIP_WRITTEN_RULES_OPTIONS = [
  'Only what is written in this deed counts (old verbal talks do not count).',
  'Any changes later must be in writing agreed by both sides.'
];

export const PROPRIETORSHIP_TRUTH_CONFIRM_LABEL =
  'I confirm the facts and details declared above are true and correct to my knowledge.';

export const PROPRIETORSHIP_RESPONSIBILITY_LABEL =
  'I take responsibility if any part of this declaration is wrong, false, or causes loss.';

export const PROPRIETORSHIP_SOLE_OWNERSHIP_LABEL =
  'I declare I am the sole proprietor of this business and there is no undisclosed partner claiming ownership.';

export const DEFAULT_PROPRIETORSHIP_DEED_DETAILS: ProprietorshipDeedDetails = {
  declarationFacts: '',
  businessName: '',
  financialConditionType: '',
  fixedAmountRupees: '',
  paymentCompletionProofs: [],
  percentageShare: '',
  otherFinancialTerms: '',
  territory: '',
  territorySpecific: '',
  applicablePlatform: '',
  platformWebsiteOrApp: '',
  platformOtherDetail: '',
  cancelNoticeType: '',
  cancelNoticeNumber: 15,
  cancelNoticeUnit: 'Day',
  officialNoticeMethod: '',
  writtenRulesChecks: [...PROPRIETORSHIP_WRITTEN_RULES_OPTIONS],
  truthConfirmed: false,
  responsibilityAccepted: false,
  hasExtraNote: false,
  extraNoteText: '',
  declarationValidity: DEFAULT_AGREEMENT_VALIDITY,
  soleOwnershipDeclared: false
};

const NUMBERS_1_TO_31 = Array.from({ length: 31 }, (_, i) => String(i + 1));

export function formatProprietorshipCancelNotice(details: ProprietorshipDeedDetails): string {
  if (details.cancelNoticeType === '1_year') return '1 Year Notice';
  if (details.cancelNoticeType === 'immediate') return 'Immediate (No Notice)';
  if (details.cancelNoticeType === 'custom') {
    return `${details.cancelNoticeNumber} ${details.cancelNoticeUnit} Notice`;
  }
  return '';
}

export function formatProprietorshipFinancialSummary(details: ProprietorshipDeedDetails): string {
  if (!details.financialConditionType) return '';
  if (details.financialConditionType === 'Fixed amount / fees') {
    const proofs = details.paymentCompletionProofs.length
      ? ` (Payment complete via: ${details.paymentCompletionProofs.join(', ')})`
      : '';
    return `Fixed amount / fees: ₹${details.fixedAmountRupees}${proofs}`;
  }
  if (details.financialConditionType === 'Percentage or Share') {
    return `Percentage or Share: ${details.percentageShare}%`;
  }
  if (details.financialConditionType === 'Other Financial Condition') {
    return `Other Financial Condition: ${details.otherFinancialTerms}`;
  }
  return 'No Fees / Not Applicable';
}

export function validateProprietorshipDeedPage4(
  details: ProprietorshipDeedDetails
): string | null {
  if (!details.declarationFacts.trim()) {
    return 'Please fill in Deliverables & Scope of Work.';
  }
  if (!details.financialConditionType) {
    return 'Please select an option under Financial Condition & Fees.';
  }
  if (details.financialConditionType === 'Fixed amount / fees') {
    if (!details.fixedAmountRupees.trim()) {
      return 'Please enter the Rupees amount under Fixed amount / fees.';
    }
    if (details.paymentCompletionProofs.length === 0) {
      return 'Please select at least one option for how payment will be considered complete.';
    }
  }
  if (
    details.financialConditionType === 'Percentage or Share' &&
    !details.percentageShare.trim()
  ) {
    return 'Please enter the Percentage or Share.';
  }
  if (
    details.financialConditionType === 'Other Financial Condition' &&
    !details.otherFinancialTerms.trim()
  ) {
    return 'Please write the economic / financial terms under Other Financial Condition.';
  }
  if (!details.territory) {
    return 'Please select Territory.';
  }
  if (details.territory === 'Specific State / City' && !details.territorySpecific.trim()) {
    return 'Please enter the Name of State or City under Territory.';
  }
  if (!details.applicablePlatform) {
    return 'Please select an option under Applicable Platform.';
  }
  if (
    details.applicablePlatform === 'Specific website, app, or online' &&
    !details.platformWebsiteOrApp.trim()
  ) {
    return 'Please specify the website, app, or online platform.';
  }
  if (
    details.applicablePlatform === 'Other platform or medium' &&
    !details.platformOtherDetail.trim()
  ) {
    return 'Please specify the other platform or medium.';
  }
  if (!details.cancelNoticeType) {
    return 'Please select an option under Cancel and Notice Period.';
  }
  if (!details.officialNoticeMethod) {
    return 'Please select how official notice should be sent.';
  }
  if (
    PROPRIETORSHIP_WRITTEN_RULES_OPTIONS.some(
      (opt) => !details.writtenRulesChecks.includes(opt)
    )
  ) {
    return 'Please tick both checkboxes under Only Written Rules & Changes.';
  }
  if (!details.truthConfirmed || !details.responsibilityAccepted) {
    return 'Please tick both confirmation boxes under Truth and Responsibility of Declaration.';
  }
  if (details.hasExtraNote && !details.extraNoteText.trim()) {
    return 'Please write your Extra Note or untick Extra Note.';
  }
  if (!isAgreementValidityValid(details.declarationValidity)) {
    return 'Please select Declaration Validity.';
  }
  return null;
}

interface ProprietorshipDeedPage4Props {
  value: ProprietorshipDeedDetails;
  onChange: (next: ProprietorshipDeedDetails) => void;
}

export const ProprietorshipDeedPage4: React.FC<ProprietorshipDeedPage4Props> = ({
  value,
  onChange
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';

  const update = <K extends keyof ProprietorshipDeedDetails>(
    key: K,
    val: ProprietorshipDeedDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const toggleArrayItem = (
    key: 'paymentCompletionProofs' | 'writtenRulesChecks',
    item: string
  ) => {
    if (readOnly) return;
    const current = value[key];
    const next = current.includes(item)
      ? current.filter((x) => x !== item)
      : [...current, item];
    update(key, next);
  };

  return (
    <div className="space-y-6">
      {/* 1. Deliverables & Scope of Work */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="Deliverables & Scope of Work"
          question="What are the exact commitments, deliverables, or declaration facts?"
          required
        />
        <AutoExpandTextarea
          minRows={3}
          readOnly={readOnly}
          tabIndex={readOnly ? -1 : undefined}
          value={value.declarationFacts}
          onChange={(e) => update('declarationFacts', e.target.value)}
          placeholder={getPlaceholder('Write here...')}
          className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
        />

        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-900">
              Business / Proprietorship Name
            </label>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium">
              (Optional)
            </span>
          </div>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.businessName}
            onChange={(e) => update('businessName', e.target.value)}
            placeholder={getPlaceholder('Enter business / proprietorship trade name...')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 2. Financial Condition & Fees */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Financial Condition & Fees"
          question="What is the agreed fees for financial condition?"
          required
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PROPRIETORSHIP_FEE_OPTIONS.map((option) => {
            const isSelected = value.financialConditionType === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="propFinancialCondition"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('financialConditionType', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.financialConditionType === 'Fixed amount / fees' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3.5 animate-fadeIn">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Enter Amount in Rupees (₹) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-bold text-slate-500">
                  ₹
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.fixedAmountRupees}
                  onChange={(e) => update('fixedAmountRupees', e.target.value)}
                  placeholder={getPlaceholder('Enter amount in rupees (e.g. 25,000)')}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <label className="text-xs sm:text-sm font-bold text-slate-900">
                  How will this payment be considered complete?{' '}
                  <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] text-slate-500 font-medium shrink-0">
                  Multiple selections allowed
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PROPRIETORSHIP_PAYMENT_PROOF_OPTIONS.map((proof) => {
                  const isChecked = value.paymentCompletionProofs.includes(proof);
                  return (
                    <label key={proof} className={optionCardClass(isChecked, cardExtra)}>
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={isChecked}
                        onChange={() => toggleArrayItem('paymentCompletionProofs', proof)}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isChecked} />
                      <span>{proof}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {value.financialConditionType === 'Percentage or Share' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Enter Percentage Share (%) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.percentageShare}
                onChange={(e) => update('percentageShare', e.target.value)}
                placeholder={getPlaceholder('Enter percentage share (e.g. 15% of net profit)')}
                className="w-full bg-white border border-slate-300 rounded-xl pl-3.5 pr-8 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-bold text-slate-500">
                %
              </span>
            </div>
          </div>
        )}

        {value.financialConditionType === 'Other Financial Condition' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write Economic / Financial Terms <span className="text-red-500">*</span>
            </label>
            <AutoExpandTextarea
              minRows={3}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.otherFinancialTerms}
              onChange={(e) => update('otherFinancialTerms', e.target.value)}
              placeholder={getPlaceholder('Write the agreed financial or economic terms here...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* 3. Territory */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={3}
          title="Territory"
          question="Where will the agreement or deed apply?"
          required
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PROPRIETORSHIP_TERRITORY_OPTIONS.map((option) => {
            const isSelected = value.territory === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="propTerritory"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('territory', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.territory === 'Specific State / City' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Name of State or City <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.territorySpecific}
              onChange={(e) => update('territorySpecific', e.target.value)}
              placeholder={getPlaceholder('Enter state or city name (e.g. Maharashtra / Mumbai)')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 4. Applicable Platform */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={4}
          title="Applicable Platform"
          question="Which platform or medium will this declaration apply to?"
          required
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PROPRIETORSHIP_PLATFORM_OPTIONS.map((option) => {
            const isSelected = value.applicablePlatform === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="propApplicablePlatform"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('applicablePlatform', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.applicablePlatform === 'Specific website, app, or online' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Specify Website, App, or Online Platform{' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.platformWebsiteOrApp}
              onChange={(e) => update('platformWebsiteOrApp', e.target.value)}
              placeholder={getPlaceholder('Enter website URL, app name, or marketplace...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {value.applicablePlatform === 'Other platform or medium' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Specify Other Platform or Medium <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.platformOtherDetail}
              onChange={(e) => update('platformOtherDetail', e.target.value)}
              placeholder={getPlaceholder('Specify the platform or business medium...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 5. Cancel and Notice Period */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="Cancel and Notice Period"
          question="How much notice is required to terminate or cancel early?"
          required
        />
        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.cancelNoticeType === '1_year', cardExtra)}>
            <input
              type="radio"
              name="propCancelNoticeType"
              disabled={readOnly}
              checked={value.cancelNoticeType === '1_year'}
              onChange={() => update('cancelNoticeType', '1_year')}
              className="sr-only"
            />
            <CircleIndicator checked={value.cancelNoticeType === '1_year'} />
            <span>1 Year Notice</span>
          </label>

          <label className={optionCardClass(value.cancelNoticeType === 'immediate', cardExtra)}>
            <input
              type="radio"
              name="propCancelNoticeType"
              disabled={readOnly}
              checked={value.cancelNoticeType === 'immediate'}
              onChange={() => update('cancelNoticeType', 'immediate')}
              className="sr-only"
            />
            <CircleIndicator checked={value.cancelNoticeType === 'immediate'} />
            <span>Immediate (No Notice)</span>
          </label>

          <div
            role="radio"
            aria-checked={value.cancelNoticeType === 'custom'}
            tabIndex={readOnly ? -1 : 0}
            onClick={() => update('cancelNoticeType', 'custom')}
            onKeyDown={(e) => {
              if (readOnly) return;
              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                update('cancelNoticeType', 'custom');
              }
            }}
            className={optionCardClass(value.cancelNoticeType === 'custom', cardExtra, true)}
          >
            <CircleIndicator checked={value.cancelNoticeType === 'custom'} className="mt-0.5" />
            <span className="flex flex-wrap items-center gap-y-1">
              <WhiteSelect
                variant="inline"
                aria-label="Cancel notice duration number"
                value={String(value.cancelNoticeNumber)}
                options={NUMBERS_1_TO_31}
                onTriggerClick={() => update('cancelNoticeType', 'custom')}
                onChange={(val) =>
                  !readOnly &&
                  onChange({
                    ...value,
                    cancelNoticeType: 'custom',
                    cancelNoticeNumber: Number(val)
                  })
                }
              />
              <WhiteSelect
                variant="inline"
                aria-label="Cancel notice duration unit"
                value={value.cancelNoticeUnit}
                options={['Day', 'Week', 'Month', 'Year']}
                onTriggerClick={() => update('cancelNoticeType', 'custom')}
                onChange={(val) =>
                  !readOnly &&
                  onChange({
                    ...value,
                    cancelNoticeType: 'custom',
                    cancelNoticeUnit: val as ProprietorshipCancelNoticeUnit
                  })
                }
              />
              <span>Notice</span>
            </span>
          </div>
        </div>
      </div>

      {/* 6. Official Notice and Written Rules Only */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={6}
          title="Official Notice and Written Rules Only"
          question="How should official notice be sent and will only written terms count?"
          required
        />

        <div className="space-y-2">
          <label className="block text-xs sm:text-sm font-bold text-slate-900">
            How to send official notice <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-1 gap-2">
            {PROPRIETORSHIP_NOTICE_METHOD_OPTIONS.map((option) => {
              const isSelected = value.officialNoticeMethod === option;
              return (
                <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="propOfficialNoticeMethod"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => update('officialNoticeMethod', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs sm:text-sm font-bold text-slate-900">
              Only Written Terms &amp; Changes <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-slate-500 font-medium shrink-0">
              Both required
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {PROPRIETORSHIP_WRITTEN_RULES_OPTIONS.map((option) => {
              const isChecked = value.writtenRulesChecks.includes(option);
              return (
                <label key={option} className={optionCardClass(isChecked, cardExtra)}>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={isChecked}
                    onChange={() => toggleArrayItem('writtenRulesChecks', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isChecked} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* 7. Truth and Responsibility of Declaration */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={7}
          title="Truth and Responsibility of Declaration"
          question="Do you confirm this declaration is true and who takes responsibility if it turns out false or causes dispute?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.truthConfirmed, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.truthConfirmed}
              onChange={(e) => update('truthConfirmed', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.truthConfirmed} />
            <span>{PROPRIETORSHIP_TRUTH_CONFIRM_LABEL}</span>
          </label>

          <label className={optionCardClass(value.responsibilityAccepted, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.responsibilityAccepted}
              onChange={(e) => update('responsibilityAccepted', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.responsibilityAccepted} />
            <span>{PROPRIETORSHIP_RESPONSIBILITY_LABEL}</span>
          </label>

          <label className={optionCardClass(value.hasExtraNote, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.hasExtraNote}
              onChange={(e) => update('hasExtraNote', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.hasExtraNote} />
            <span className="flex items-center gap-2 flex-wrap">
              <span>Extra Note</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium">
                (Optional)
              </span>
            </span>
          </label>
        </div>

        {value.hasExtraNote && (
          <div className="pt-1 animate-fadeIn">
            <AutoExpandTextarea
              minRows={3}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.extraNoteText}
              onChange={(e) => update('extraNoteText', e.target.value)}
              placeholder={getPlaceholder('Write your extra note here (press Enter to add lines)...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* 8. Declaration Validity */}
      <div className={TOPIC_DIVIDER_CLASS}>
        <AgreementValiditySection
          topicNumber={8}
          title="Declaration Validity"
          question="How long will the declaration deed stay valid?"
          value={value.declarationValidity}
          onChange={(next) => update('declarationValidity', next)}
        />
      </div>
    </div>
  );
};

interface ProprietorshipSoleOwnershipSectionProps {
  topicNumber?: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
  showError?: boolean;
}

export const ProprietorshipSoleOwnershipSection: React.FC<
  ProprietorshipSoleOwnershipSectionProps
> = ({ topicNumber = 10, checked, onChange, showError = false }) => {
  const { readOnly } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
      <div
        className={`p-4 rounded-2xl border space-y-2.5 transition-colors ${
          showError && !checked
            ? 'bg-rose-50/70 border-rose-400'
            : 'bg-slate-50/80 border-slate-200'
        }`}
      >
        <TopicHeader
          number={topicNumber}
          title="Sole Ownership / No Partners"
          required
        />

        <label
          className={optionCardClass(
            checked,
            `${cardExtra} ${showError && !checked ? 'border-rose-400' : ''}`.trim()
          )}
        >
          <input
            type="checkbox"
            disabled={readOnly}
            checked={checked}
            onChange={(e) => !readOnly && onChange(e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={checked} />
          <span>{PROPRIETORSHIP_SOLE_OWNERSHIP_LABEL}</span>
        </label>

        {showError && !checked && (
          <p className="text-xs font-bold text-rose-600">
            Please tick the Sole Ownership / No Partners declaration before continuing.
          </p>
        )}
      </div>
    </div>
  );
};
