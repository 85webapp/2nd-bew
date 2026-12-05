import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { TopicHeader } from '../TopicHeader';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { WhiteSelect } from '../WhiteSelect';
import { SmartDatePicker } from '../DateOfBirthPicker';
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

export const FOUNDER_SPLIT_ITEMS = [
  'Ownership',
  'Equity',
  'Profit',
  'Shares',
  'Loss'
] as const;

export type FounderSplitItem = (typeof FOUNDER_SPLIT_ITEMS)[number];

export type FounderSplitMode = '' | '50-50' | 'custom' | 'decided_later';

export type FounderNoticeUnit = 'Day' | 'Week' | 'Month' | 'Year';

export interface SplitAllocationValue {
  mode: FounderSplitMode;
  founderPercent: string;
  coFounderPercent: string;
  decisionDate: string;
  decisionCondition: string;
}

export const DEFAULT_SPLIT_ALLOCATION: SplitAllocationValue = {
  mode: '',
  founderPercent: '',
  coFounderPercent: '',
  decisionDate: '',
  decisionCondition: ''
};

export const FOUNDER_NAME_STATUS_OPTIONS = [
  'Yes, name is finalized and registered (GST, Trade License, Domain / Website, etc.)',
  'Yes, name is decided, but not registered anywhere yet',
  'Not finalized yet — will decide the name later'
] as const;

export const FOUNDER_WORK_CATEGORY_OPTIONS = [
  'Physical Product',
  'Digital Product',
  'Service / Consulting',
  'SaaS / Software / App',
  'E-Commerce / Trading',
  'Content / Media / Agency',
  'Manufacturing / Wholesale',
  'Other Category'
] as const;

export const FOUNDER_SELLING_TERRITORY_OPTIONS = [
  'Pan India',
  'Worldwide (Globally)',
  'Limited to Specific State or City'
] as const;

export const FOUNDER_WHO_PUTS_MONEY_OPTIONS = [
  'Founder puts money, Co-Founder puts work / time',
  'Co-Founder puts money, Founder puts work / time'
] as const;

export const FOUNDER_MONEY_TREATMENT_OPTIONS = [
  'Investment',
  'Loan'
] as const;

export const FOUNDER_LOAN_REPAYMENT_OPTIONS = [
  'Return before sharing profit',
  'Interest free loan',
  'Other payment terms'
] as const;

export const FOUNDER_BIG_DECISION_OPTIONS = [
  "Big spending or loans above a set limit need both founders' approval.",
  "Major business changes, partnerships, or selling key assets need both founders' consent."
];

export const FOUNDER_BUSINESS_TYPE_ITEMS = [
  {
    value: 'Pre-Incorporation / Startup Idea (Not Registered Yet)',
    stampDutyDisplay: '₹100',
    stampDutyValue: 100,
    business_structure: 'Pre-Incorporation / Pvt Ltd Internal Agreement',
    applicable_stamp_duty_up: 'Rs. 100',
    agreement_nature:
      'General Founder Agreement (Promise of future equity allocation, no immediate share transfer)'
  },
  {
    value: 'Limited Liability Partnership (LLP)',
    stampDutyDisplay: '₹750',
    stampDutyValue: 750,
    business_structure: 'Limited Liability Partnership (LLP)',
    applicable_stamp_duty_up: 'Rs. 750',
    agreement_nature: 'LLP Founders Agreement'
  },
  {
    value: 'Partnership Firm',
    stampDutyDisplay: '₹750',
    stampDutyValue: 750,
    business_structure: 'Partnership Firm',
    applicable_stamp_duty_up: 'Rs. 750',
    agreement_nature: 'Partnership Deed / Co-Founder Agreement'
  },
  {
    value: 'Private Limited Company (Pvt Ltd)',
    stampDutyDisplay: '₹100',
    stampDutyValue: 100,
    business_structure: 'Pre-Incorporation / Pvt Ltd Internal Agreement',
    applicable_stamp_duty_up: 'Rs. 100',
    agreement_nature:
      'General Founder Agreement (Promise of future equity allocation, no immediate share transfer)'
  }
] as const;

export type FounderBusinessTypeOption =
  (typeof FOUNDER_BUSINESS_TYPE_ITEMS)[number]['value'];

export const FOUNDER_BUSINESS_TYPE_OPTIONS: readonly FounderBusinessTypeOption[] =
  FOUNDER_BUSINESS_TYPE_ITEMS.map((item) => item.value);

export interface FounderBusinessTypeMetadata {
  business_structure: string;
  applicable_stamp_duty_up: string;
  agreement_nature: string;
  stampDutyValue: number;
  stampDutyDisplay: string;
}

export function getFounderBusinessTypeMetadata(
  businessType: string
): FounderBusinessTypeMetadata {
  const matched = FOUNDER_BUSINESS_TYPE_ITEMS.find(
    (item) => item.value === businessType
  );
  if (matched) {
    return {
      business_structure: matched.business_structure,
      applicable_stamp_duty_up: matched.applicable_stamp_duty_up,
      agreement_nature: matched.agreement_nature,
      stampDutyValue: matched.stampDutyValue,
      stampDutyDisplay: matched.stampDutyDisplay
    };
  }
  return {
    business_structure: '',
    applicable_stamp_duty_up: '',
    agreement_nature: '',
    stampDutyValue: 100,
    stampDutyDisplay: '₹100'
  };
}

export interface FounderAgreementDetails {
  businessType: '' | FounderBusinessTypeOption;
  nameRegisteredStatus: '' | (typeof FOUNDER_NAME_STATUS_OPTIONS)[number];
  businessProjectName: string;
  businessProjectDetails: string;
  workCategoryType: string;
  workCategoryCustom: string;
  productServiceDescription: string;
  sellingTerritory: '' | (typeof FOUNDER_SELLING_TERRITORY_OPTIONS)[number];
  sellingTerritorySpecific: string;
  groupedSplitItems: FounderSplitItem[];
  groupedSplit: SplitAllocationValue;
  individualSplits: Record<FounderSplitItem, SplitAllocationValue>;
  founderRoleDetails: string;
  coFounderRoleDetails: string;
  moneyContributionMode:
    | ''
    | 'Both put in agreed money or share'
    | 'One puts money, other puts work / time'
    | 'Expense share as agreed / No money now';
  founderMoneyAmount: string;
  coFounderMoneyAmount: string;
  moneyCountedMethods: string[];
  whoPutsMoney: '' | (typeof FOUNDER_WHO_PUTS_MONEY_OPTIONS)[number];
  oneMoneyOtherWorkDetails: string;
  expenseShareCondition: string;
  addedMoneyTreatment: '' | (typeof FOUNDER_MONEY_TREATMENT_OPTIONS)[number];
  loanRepaymentTerms: '' | (typeof FOUNDER_LOAN_REPAYMENT_OPTIONS)[number];
  loanOtherPaymentTerms: string;
  exitRulesSelected: string[];
  exitAdvanceNoticeNumber: number;
  exitAdvanceNoticeUnit: FounderNoticeUnit;
  exitOtherRuleText: string;
  founderRemovalRule: string;
  timeCommitmentRule: string;
  bigDecisionRulesSelected: string[];
  spendingLimitDecisionDetails: string;
  confidentialityKeepPrivate: boolean;
  confidentialityNoMisuse: boolean;
  hasConfidentialityExtra: boolean;
  confidentialityExtraDetails: string;
  disputeResolutionMethod: string;
  writtenRulesChecks: string[];
  officialNoticeMethod: string;
  agreementValidity: AgreementValidityValue;
}

export const FOUNDER_MONEY_MODES: Array<
  Exclude<FounderAgreementDetails['moneyContributionMode'], ''>
> = [
  'Both put in agreed money or share',
  'One puts money, other puts work / time',
  'Expense share as agreed / No money now'
];

export const FOUNDER_MONEY_COUNTED_OPTIONS = [
  'Online transfer with receipt',
  'Cash with signed receipt',
  'Cheque with cleared'
];

export const FOUNDER_EXIT_RULE_OPTIONS = [
  'Advance notice required before leaving',
  'Settle share, pending work, and handover in writing at exit',
  'Other exit rule'
];

export const FOUNDER_REMOVAL_OPTIONS = [
  'Written warning and time to fix first',
  'Action or exit / removal as agreed in writing',
  'As per law and mutual written agreement'
];

export const FOUNDER_TIME_COMMITMENT_OPTIONS = [
  'Main focus / No competing business allowed',
  'Other non-competing work allowed with written notice / consent',
  'Part-time / flexible as agreed in writing'
];

export const FOUNDER_CONFIDENTIALITY_KEEP_PRIVATE_LABEL =
  'Both founders must keep confidential business information private.';

export const FOUNDER_CONFIDENTIALITY_NO_MISUSE_LABEL =
  'Do not share or misuse business data / secrets during or after working together.';

export const FOUNDER_DISPUTE_OPTIONS = [
  'Talk and try to settle together in writing first',
  'As per courts / rules of the state or city where this agreement is made',
  'As per law'
];

export const FOUNDER_WRITTEN_RULES_OPTIONS = [
  'Only what is written in this agreement counts; old verbal talks do not count.',
  'Any changes later must be in writing, agreed by both founders.'
];

export const FOUNDER_NOTICE_OPTIONS = [
  'By email or address given above',
  'By email and post (speed post / registered post)',
  'By any clear written message'
];

const NUMBERS_1_TO_31 = Array.from({ length: 31 }, (_, i) => String(i + 1));

export const DEFAULT_FOUNDER_AGREEMENT_DETAILS: FounderAgreementDetails = {
  businessType: '',
  nameRegisteredStatus: '',
  businessProjectName: '',
  businessProjectDetails: '',
  workCategoryType: '',
  workCategoryCustom: '',
  productServiceDescription: '',
  sellingTerritory: '',
  sellingTerritorySpecific: '',
  groupedSplitItems: [...FOUNDER_SPLIT_ITEMS],
  groupedSplit: { ...DEFAULT_SPLIT_ALLOCATION },
  individualSplits: {
    Ownership: { ...DEFAULT_SPLIT_ALLOCATION },
    Equity: { ...DEFAULT_SPLIT_ALLOCATION },
    Profit: { ...DEFAULT_SPLIT_ALLOCATION },
    Shares: { ...DEFAULT_SPLIT_ALLOCATION },
    Loss: { ...DEFAULT_SPLIT_ALLOCATION }
  },
  founderRoleDetails: '',
  coFounderRoleDetails: '',
  moneyContributionMode: '',
  founderMoneyAmount: '',
  coFounderMoneyAmount: '',
  moneyCountedMethods: [],
  whoPutsMoney: '',
  oneMoneyOtherWorkDetails: '',
  expenseShareCondition: '',
  addedMoneyTreatment: '',
  loanRepaymentTerms: '',
  loanOtherPaymentTerms: '',
  exitRulesSelected: [],
  exitAdvanceNoticeNumber: 30,
  exitAdvanceNoticeUnit: 'Day',
  exitOtherRuleText: '',
  founderRemovalRule: '',
  timeCommitmentRule: '',
  bigDecisionRulesSelected: [],
  spendingLimitDecisionDetails: '',
  confidentialityKeepPrivate: false,
  confidentialityNoMisuse: false,
  hasConfidentialityExtra: false,
  confidentialityExtraDetails: '',
  disputeResolutionMethod: '',
  writtenRulesChecks: [...FOUNDER_WRITTEN_RULES_OPTIONS],
  officialNoticeMethod: '',
  agreementValidity: DEFAULT_AGREEMENT_VALIDITY
};

export function formatSplitAllocation(split: SplitAllocationValue): string {
  if (!split.mode) return '';
  if (split.mode === '50-50') {
    return '50-50% (Equal Split: Founder 50% / Co-Founder 50%)';
  }
  if (split.mode === 'custom') {
    return `Custom Split: Founder ${split.founderPercent}% / Co-Founder ${split.coFounderPercent}%`;
  }
  const cond = split.decisionCondition.trim()
    ? ` — ${split.decisionCondition.trim()}`
    : '';
  return `Decided later (Target Date: ${split.decisionDate}${cond})`;
}

export function formatFounderSplitSummary(details: FounderAgreementDetails): string {
  const checked = FOUNDER_SPLIT_ITEMS.filter((item) =>
    details.groupedSplitItems.includes(item)
  );
  const unchecked = FOUNDER_SPLIT_ITEMS.filter(
    (item) => !details.groupedSplitItems.includes(item)
  );

  const parts: string[] = [];
  if (checked.length > 0) {
    parts.push(`${checked.join(', ')}: ${formatSplitAllocation(details.groupedSplit)}`);
  }
  for (const item of unchecked) {
    parts.push(`${item}: ${formatSplitAllocation(details.individualSplits[item])}`);
  }
  return parts.join(' | ');
}

export function formatFounderWorkCategory(details: FounderAgreementDetails): string {
  const category =
    details.workCategoryType === 'Other Category'
      ? details.workCategoryCustom.trim()
      : details.workCategoryType.trim();
  if (!category && !details.productServiceDescription.trim()) return '';
  if (!details.productServiceDescription.trim()) return category;
  if (!category) return details.productServiceDescription.trim();
  return `${category} — ${details.productServiceDescription.trim()}`;
}

export function formatFounderSellingTerritory(details: FounderAgreementDetails): string {
  if (!details.sellingTerritory) return '';
  if (details.sellingTerritory === 'Limited to Specific State or City') {
    return details.sellingTerritorySpecific.trim()
      ? `Limited to Specific State or City (${details.sellingTerritorySpecific.trim()})`
      : 'Limited to Specific State or City';
  }
  return details.sellingTerritory;
}

export function formatFounderMoneyTreatment(details: FounderAgreementDetails): string {
  if (
    details.moneyContributionMode !== 'Both put in agreed money or share' &&
    details.moneyContributionMode !== 'One puts money, other puts work / time'
  ) {
    return '';
  }
  if (!details.addedMoneyTreatment) return '';
  if (details.addedMoneyTreatment === 'Investment') {
    return 'Investment';
  }
  if (details.loanRepaymentTerms === 'Other payment terms') {
    return `Loan — ${details.loanOtherPaymentTerms.trim() || 'Other payment terms'}`;
  }
  return details.loanRepaymentTerms
    ? `Loan — ${details.loanRepaymentTerms}`
    : 'Loan';
}

export function formatFounderExitRuleSummary(details: FounderAgreementDetails): string {
  return details.exitRulesSelected
    .map((rule) => {
      if (rule === 'Advance notice required before leaving') {
        return `Advance notice required before leaving (${details.exitAdvanceNoticeNumber} ${details.exitAdvanceNoticeUnit})`;
      }
      if (rule === 'Other exit rule' && details.exitOtherRuleText.trim()) {
        return `Other exit rule: ${details.exitOtherRuleText.trim()}`;
      }
      return rule;
    })
    .join(' | ');
}

function validateSplitAllocation(
  split: SplitAllocationValue,
  label: string
): string | null {
  if (!split.mode) {
    return `Please select a split option (50-50%, Custom, or Decided later) for ${label}.`;
  }
  if (split.mode === 'custom') {
    if (!split.founderPercent.trim() || !split.coFounderPercent.trim()) {
      return `Please enter both Founder % and Co-Founder % for ${label}.`;
    }
  }
  if (split.mode === 'decided_later' && !split.decisionDate.trim()) {
    return `Please select the target decision date for ${label}.`;
  }
  return null;
}

export function validateFounderAgreementPage4(
  details: FounderAgreementDetails
): string | null {
  if (!details.businessType) {
    return 'Please select your Business Type under Business Type & Stamp Duty.';
  }
  if (!details.nameRegisteredStatus) {
    return 'Please select Name & Registered Status under Business Name & Project Details.';
  }
  if (
    details.nameRegisteredStatus !== 'Not finalized yet — will decide the name later' &&
    !details.businessProjectName.trim()
  ) {
    return 'Please enter the Business / Project Name.';
  }
  if (!details.businessProjectDetails.trim()) {
    return 'Please fill in Business / Project Details.';
  }
  if (!details.workCategoryType) {
    return 'Please select a Work / Product / Category.';
  }
  if (
    details.workCategoryType === 'Other Category' &&
    !details.workCategoryCustom.trim()
  ) {
    return 'Please specify the Other Category name.';
  }
  if (!details.productServiceDescription.trim()) {
    return 'Please enter what product or service will be sold or offered.';
  }
  if (!details.sellingTerritory) {
    return 'Please select where you want to sell this product or provide this service.';
  }
  if (
    details.sellingTerritory === 'Limited to Specific State or City' &&
    !details.sellingTerritorySpecific.trim()
  ) {
    return 'Please enter the Name of the Specific City or State.';
  }

  const checked = FOUNDER_SPLIT_ITEMS.filter((item) =>
    details.groupedSplitItems.includes(item)
  );
  const unchecked = FOUNDER_SPLIT_ITEMS.filter(
    (item) => !details.groupedSplitItems.includes(item)
  );

  if (checked.length > 0) {
    const label =
      checked.length === FOUNDER_SPLIT_ITEMS.length
        ? 'Ownership, Equity, Profit, Shares & Loss'
        : checked.join(', ');
    const err = validateSplitAllocation(details.groupedSplit, label);
    if (err) return err;
  }

  for (const item of unchecked) {
    const err = validateSplitAllocation(details.individualSplits[item], item);
    if (err) return err;
  }

  if (!details.founderRoleDetails.trim()) {
    return 'Please enter Founder Role under Roles & Responsibilities.';
  }
  if (!details.coFounderRoleDetails.trim()) {
    return 'Please enter Co-Founder Role under Roles & Responsibilities.';
  }

  if (!details.moneyContributionMode) {
    return 'Please select an option under Money, Investment & Expenses.';
  }
  if (details.moneyContributionMode === 'Both put in agreed money or share') {
    if (!details.founderMoneyAmount.trim() || !details.coFounderMoneyAmount.trim()) {
      return 'Please enter the money / share amount for both Founder and Co-Founder.';
    }
    if (details.moneyCountedMethods.length === 0) {
      return 'Please select at least one method for how money will be counted.';
    }
  }
  if (details.moneyContributionMode === 'One puts money, other puts work / time') {
    if (!details.whoPutsMoney) {
      return 'Please select who is putting in the money.';
    }
    if (!details.oneMoneyOtherWorkDetails.trim()) {
      return 'Please specify the money amount and what work/time the other puts in.';
    }
  }
  if (
    details.moneyContributionMode === 'Expense share as agreed / No money now' &&
    !details.expenseShareCondition.trim()
  ) {
    return 'Please write the expense share / investment condition.';
  }

  if (
    details.moneyContributionMode === 'Both put in agreed money or share' ||
    details.moneyContributionMode === 'One puts money, other puts work / time'
  ) {
    if (!details.addedMoneyTreatment) {
      return 'Please select whether added money is treated as Loan or Investment.';
    }
    if (details.addedMoneyTreatment === 'Loan') {
      if (!details.loanRepaymentTerms) {
        return 'Please select the Loan repayment terms.';
      }
      if (
        details.loanRepaymentTerms === 'Other payment terms' &&
        !details.loanOtherPaymentTerms.trim()
      ) {
        return 'Please specify the Other loan / payment terms.';
      }
    }
  }

  if (details.exitRulesSelected.length === 0) {
    return 'Please select at least one option under Leaving or Exit Rule.';
  }
  if (
    details.exitRulesSelected.includes('Other exit rule') &&
    !details.exitOtherRuleText.trim()
  ) {
    return 'Please specify the Other exit rule.';
  }

  if (!details.founderRemovalRule) {
    return 'Please select an option under Removing a Founder for No Work or Breach.';
  }
  if (!details.timeCommitmentRule) {
    return 'Please select an option under Time Commitment & Competing Work.';
  }
  if (details.bigDecisionRulesSelected.length === 0) {
    return 'Please select at least one option under Big Decisions & Spending Approval.';
  }
  if (!details.confidentialityKeepPrivate || !details.confidentialityNoMisuse) {
    return 'Please tick both confidentiality checkboxes under Confidentiality and Business Secret.';
  }
  if (details.hasConfidentialityExtra && !details.confidentialityExtraDetails.trim()) {
    return 'Please write Extra details under Confidentiality and Business Secret or untick it.';
  }
  if (!details.disputeResolutionMethod) {
    return 'Please select an option under Handling Dispute.';
  }
  if (
    FOUNDER_WRITTEN_RULES_OPTIONS.some(
      (opt) => !details.writtenRulesChecks.includes(opt)
    )
  ) {
    return 'Please tick both written rules checkboxes under Only Written Rules and Official Notice.';
  }
  if (!details.officialNoticeMethod) {
    return 'Please select how official notice should be sent.';
  }
  if (!isAgreementValidityValid(details.agreementValidity)) {
    return 'Please select Agreement Validity.';
  }

  return null;
}

interface SplitAllocationCardProps {
  idPrefix: string;
  heading?: string;
  value: SplitAllocationValue;
  onChange: (next: SplitAllocationValue) => void;
}

const SplitAllocationCard: React.FC<SplitAllocationCardProps> = ({
  idPrefix,
  heading,
  value,
  onChange
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';

  const safeChange = (next: SplitAllocationValue) => {
    if (readOnly) return;
    onChange(next);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5 animate-fadeIn">
      {heading && (
        <div className="text-xs sm:text-sm font-bold text-slate-900 pb-1 border-b border-slate-200/80">
          {heading}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2">
        <label className={optionCardClass(value.mode === '50-50', cardExtra)}>
          <input
            type="radio"
            name={`${idPrefix}-mode`}
            disabled={readOnly}
            checked={value.mode === '50-50'}
            onChange={() => safeChange({ ...value, mode: '50-50' })}
            className="sr-only"
          />
          <CircleIndicator checked={value.mode === '50-50'} />
          <span>50-50% (Equal Split)</span>
        </label>

        <div
          className={`rounded-xl border transition-colors ${
            value.mode === 'custom'
              ? 'bg-blue-50/75 border-slate-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <label
            className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs sm:text-sm select-none ${
              readOnly ? 'cursor-default' : 'cursor-pointer'
            } ${
              value.mode === 'custom'
                ? 'text-slate-900 font-semibold'
                : readOnly
                ? 'text-slate-800 rounded-xl'
                : 'text-slate-800 hover:bg-slate-50/70 rounded-xl'
            }`}
          >
            <input
              type="radio"
              name={`${idPrefix}-mode`}
              disabled={readOnly}
              checked={value.mode === 'custom'}
              onChange={() => safeChange({ ...value, mode: 'custom' })}
              className="sr-only"
            />
            <CircleIndicator checked={value.mode === 'custom'} />
            <span>Custom Share / Percent</span>
          </label>

          {value.mode === 'custom' && (
            <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-2 gap-3 animate-fadeIn">
              <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Founder
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 bg-white">
                  <span className="px-2.5 py-1.5 bg-slate-100 border-r border-slate-300 text-xs font-bold text-slate-600 shrink-0">
                    %
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.founderPercent}
                    onChange={(e) =>
                      safeChange({
                        ...value,
                        mode: 'custom',
                        founderPercent: e.target.value
                      })
                    }
                    placeholder={getPlaceholder('e.g. 60')}
                    className="w-full px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Co-Founder
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 bg-white">
                  <span className="px-2.5 py-1.5 bg-slate-100 border-r border-slate-300 text-xs font-bold text-slate-600 shrink-0">
                    %
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.coFounderPercent}
                    onChange={(e) =>
                      safeChange({
                        ...value,
                        mode: 'custom',
                        coFounderPercent: e.target.value
                      })
                    }
                    placeholder={getPlaceholder('e.g. 40')}
                    className="w-full px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          className={`rounded-xl border transition-colors ${
            value.mode === 'decided_later'
              ? 'bg-blue-50/75 border-slate-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <label
            className={`flex items-center gap-2.5 px-3.5 py-2.5 text-xs sm:text-sm select-none ${
              readOnly ? 'cursor-default' : 'cursor-pointer'
            } ${
              value.mode === 'decided_later'
                ? 'text-slate-900 font-semibold'
                : readOnly
                ? 'text-slate-800 rounded-xl'
                : 'text-slate-800 hover:bg-slate-50/70 rounded-xl'
            }`}
          >
            <input
              type="radio"
              name={`${idPrefix}-mode`}
              disabled={readOnly}
              checked={value.mode === 'decided_later'}
              onChange={() => safeChange({ ...value, mode: 'decided_later' })}
              className="sr-only"
            />
            <CircleIndicator checked={value.mode === 'decided_later'} />
            <span>Decided later</span>
          </label>

          {value.mode === 'decided_later' && (
            <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 animate-fadeIn">
              <div>
                <SmartDatePicker
                  label="By which date do you want to set & decide this?"
                  value={value.decisionDate}
                  onChange={(val) =>
                    safeChange({
                      ...value,
                      mode: 'decided_later',
                      decisionDate: val
                    })
                  }
                  required
                  compact
                  placeholder="DD/MM/YYYY"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Which event / condition to set the split?{' '}
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-medium">
                    (Optional)
                  </span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.decisionCondition}
                  onChange={(e) =>
                    safeChange({
                      ...value,
                      mode: 'decided_later',
                      decisionCondition: e.target.value
                    })
                  }
                  placeholder={getPlaceholder('e.g. Upon seed funding or after 3 months probation')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface FounderAgreementPage4Props {
  value: FounderAgreementDetails;
  onChange: (next: FounderAgreementDetails) => void;
}

export const FounderAgreementPage4: React.FC<FounderAgreementPage4Props> = ({
  value,
  onChange
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';
  const [splitDropdownOpen, setSplitDropdownOpen] = useState(false);

  const update = <K extends keyof FounderAgreementDetails>(
    key: K,
    val: FounderAgreementDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const toggleArrayField = (
    key:
      | 'moneyCountedMethods'
      | 'exitRulesSelected'
      | 'bigDecisionRulesSelected'
      | 'writtenRulesChecks',
    item: string
  ) => {
    if (readOnly) return;
    const cur = value[key];
    const next = cur.includes(item)
      ? cur.filter((x) => x !== item)
      : [...cur, item];
    update(key, next);
  };

  const checkedSplitItems = FOUNDER_SPLIT_ITEMS.filter((item) =>
    value.groupedSplitItems.includes(item)
  );
  const uncheckedSplitItems = FOUNDER_SPLIT_ITEMS.filter(
    (item) => !value.groupedSplitItems.includes(item)
  );
  const allSplitItemsSelected =
    checkedSplitItems.length === FOUNDER_SPLIT_ITEMS.length;

  const toggleSplitCategory = (item: FounderSplitItem) => {
    if (readOnly) return;
    const exists = value.groupedSplitItems.includes(item);
    const next = exists
      ? value.groupedSplitItems.filter((x) => x !== item)
      : FOUNDER_SPLIT_ITEMS.filter(
          (x) => x === item || value.groupedSplitItems.includes(x)
        );
    update('groupedSplitItems', next);
  };

  const toggleAllSplitCategories = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (readOnly) return;
    update(
      'groupedSplitItems',
      allSplitItemsSelected ? [] : [...FOUNDER_SPLIT_ITEMS]
    );
  };

  const dropdownSummaryLabel = allSplitItemsSelected
    ? 'All are selected.'
    : checkedSplitItems.length === 0
    ? 'None grouped (each split separately)'
    : `${checkedSplitItems.join(', ')} (${checkedSplitItems.length}/${FOUNDER_SPLIT_ITEMS.length} selected)`;

  const showMoneyTreatmentQuestion =
    value.moneyContributionMode === 'Both put in agreed money or share' ||
    value.moneyContributionMode === 'One puts money, other puts work / time';

  const isNameNotFinalized =
    value.nameRegisteredStatus === 'Not finalized yet — will decide the name later';

  const selectedBusinessMeta = value.businessType
    ? getFounderBusinessTypeMetadata(value.businessType)
    : null;

  return (
    <div className="space-y-6">
      {/* 1. Business Type & Stamp Duty */}
      <div className="space-y-3">
        <TopicHeader
          number={1}
          title="Business Type & Stamp Duty"
          question="Select your business type (applicable UP Stamp Duty is shown alongside each option):"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_BUSINESS_TYPE_ITEMS.map((item) => {
            const isSelected = value.businessType === item.value;
            return (
              <label
                key={item.value}
                className={`${optionCardClass(isSelected, cardExtra)} justify-between gap-3`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="radio"
                    name="founderBusinessType"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => update('businessType', item.value)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span className="leading-snug">{item.value}</span>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold border ${
                    item.stampDutyValue === 750
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  UP Stamp Duty: {item.stampDutyDisplay}
                </span>
              </label>
            );
          })}
        </div>

        {selectedBusinessMeta && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-slate-800 space-y-1 animate-fadeIn">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-slate-900">
                Structure: {selectedBusinessMeta.business_structure}
              </span>
              <span className="font-extrabold text-blue-700">
                UP Stamp Duty: {selectedBusinessMeta.applicable_stamp_duty_up}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-700">Agreement Nature:</span>{' '}
              {selectedBusinessMeta.agreement_nature}
            </p>
          </div>
        )}
      </div>

      {/* 2. Business Name & Project Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-4`}>
        <TopicHeader
          number={2}
          title="Business Name & Project Details"
          question="What is the business, startup team, or project name and what does it do?"
          required
        />

        <div className="space-y-2">
          <label className="block text-xs sm:text-sm font-bold text-slate-900">
            Name &amp; Registered Status <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-1 gap-2">
            {FOUNDER_NAME_STATUS_OPTIONS.map((option) => {
              const isSelected = value.nameRegisteredStatus === option;
              return (
                <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="founderNameRegisteredStatus"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => update('nameRegisteredStatus', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        </div>

        {!isNameNotFinalized && (
          <div className="animate-fadeIn">
            <label className="block text-xs sm:text-sm font-bold text-slate-900 mb-1.5">
              Business / Project Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.businessProjectName}
              onChange={(e) => update('businessProjectName', e.target.value)}
              placeholder={getPlaceholder('Enter business, startup team, or project name...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <label className="block text-xs sm:text-sm font-bold text-slate-900 mb-1.5">
            Business / Project Details <span className="text-red-500">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.businessProjectDetails}
            onChange={(e) => update('businessProjectDetails', e.target.value)}
            placeholder={getPlaceholder(
              'Describe what the business, startup team, or project does, how it operates, and its main goals...'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2.5`}>
          <label className="block text-xs sm:text-sm font-bold text-slate-900">
            Work / Product / Category <span className="text-red-500">*</span>
          </label>

          <WhiteSelect
            aria-label="Work, Product, or Business Category"
            value={value.workCategoryType}
            placeholder="Select business / work category..."
            options={[...FOUNDER_WORK_CATEGORY_OPTIONS]}
            onChange={(val) => update('workCategoryType', val)}
          />

          {value.workCategoryType === 'Other Category' && (
            <div className="animate-fadeIn">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Specify Category <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.workCategoryCustom}
                onChange={(e) => update('workCategoryCustom', e.target.value)}
                placeholder={getPlaceholder('Write your custom category...')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Product / Service Being Sold or Offered{' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.productServiceDescription}
              onChange={(e) => update('productServiceDescription', e.target.value)}
              placeholder={getPlaceholder('Write the exact product, software, or service you sell or provide...')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2.5`}>
          <label className="block text-xs sm:text-sm font-bold text-slate-900">
            Where do you want to sell this product or provide this service?{' '}
            <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {FOUNDER_SELLING_TERRITORY_OPTIONS.map((option) => {
              const isSelected = value.sellingTerritory === option;
              return (
                <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="founderSellingTerritory"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => update('sellingTerritory', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>

          {value.sellingTerritory === 'Limited to Specific State or City' && (
            <div className="pt-1 animate-fadeIn">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Name of the Specific City or State{' '}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.sellingTerritorySpecific}
                onChange={(e) => update('sellingTerritorySpecific', e.target.value)}
                placeholder={getPlaceholder('e.g. Delhi NCR, Mumbai / Maharashtra')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. Ownership & Share Split */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Ownership & Share Split"
          question="How are ownership, equity, profit, share and loss divided between the founders?"
          required
        />

        <div className="relative">
          <div
            role="button"
            tabIndex={readOnly ? -1 : 0}
            aria-expanded={readOnly ? false : splitDropdownOpen}
            onClick={() => !readOnly && setSplitDropdownOpen((prev) => !prev)}
            onKeyDown={(e) => {
              if (readOnly) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSplitDropdownOpen((prev) => !prev);
              }
            }}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white transition-colors select-none ${
              readOnly ? 'cursor-default' : 'hover:border-blue-400 cursor-pointer'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                disabled={readOnly}
                onClick={toggleAllSplitCategories}
                aria-label="Toggle all split categories"
                className={`flex items-center justify-center shrink-0 ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <CircleIndicator checked={allSplitItemsSelected} />
              </button>
              <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                {dropdownSummaryLabel}
              </span>
            </div>
            {!readOnly && (
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  splitDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            )}
          </div>

          {!readOnly && splitDropdownOpen && (
            <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-md p-2.5 space-y-1.5 animate-fadeIn">
              <div className="flex items-center justify-between px-2 pb-1.5 border-b border-slate-100">
                <span className="text-[11px] font-bold text-slate-600">
                  {allSplitItemsSelected
                    ? 'All are ticked'
                    : 'Untick any item to split its percentage separately'}
                </span>
                {!allSplitItemsSelected && (
                  <button
                    type="button"
                    onClick={() =>
                      update('groupedSplitItems', [...FOUNDER_SPLIT_ITEMS])
                    }
                    className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {FOUNDER_SPLIT_ITEMS.map((item) => {
                  const isTicked = value.groupedSplitItems.includes(item);
                  return (
                    <label key={item} className={optionCardClass(isTicked, cardExtra)}>
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={isTicked}
                        onChange={() => toggleSplitCategory(item)}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isTicked} />
                      <span>{item}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {checkedSplitItems.length > 0 && (
          <SplitAllocationCard
            idPrefix="founder-grouped"
            heading={
              allSplitItemsSelected
                ? undefined
                : `${checkedSplitItems.join(', ')} — Split percent`
            }
            value={value.groupedSplit}
            onChange={(next) => update('groupedSplit', next)}
          />
        )}

        {uncheckedSplitItems.map((item) => (
          <SplitAllocationCard
            key={item}
            idPrefix={`founder-${item.toLowerCase()}`}
            heading={`${item} — Split percent`}
            value={value.individualSplits[item]}
            onChange={(next) =>
              update('individualSplits', {
                ...value.individualSplits,
                [item]: next
              })
            }
          />
        ))}
      </div>

      {/* 4. Roles & Responsibilities */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={4}
          title="Roles & Responsibilities"
          question="What are the main roles and responsibilities of the Founder and Co-Founder?"
          required
        />

        <div>
          <label className="block text-xs sm:text-sm font-bold text-slate-900 mb-1.5">
            Founder Role <span className="text-red-500">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.founderRoleDetails}
            onChange={(e) => update('founderRoleDetails', e.target.value)}
            placeholder={getPlaceholder('Write Founder roles and responsibilities...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>

        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <label className="block text-xs sm:text-sm font-bold text-slate-900 mb-1.5">
            Co-Founder Role <span className="text-red-500">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.coFounderRoleDetails}
            onChange={(e) => update('coFounderRoleDetails', e.target.value)}
            placeholder={getPlaceholder('Write Co-Founder roles and responsibilities...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 5. Money, Investment & Expenses */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="Money, Investment & Expenses"
          question="How will money, investment, or business expenses be put in and counted?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_MONEY_MODES.map((option) => {
            const isSelected = value.moneyContributionMode === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="founderMoneyMode"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('moneyContributionMode', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.moneyContributionMode === 'Both put in agreed money or share' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3.5 animate-fadeIn">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-slate-900 mb-2">
                Whose money is being put in? (Founder vs Co-Founder){' '}
                <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Founder Money / Share (₹) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 bg-white">
                    <span className="px-2.5 py-1.5 bg-slate-100 border-r border-slate-300 text-xs font-bold text-slate-600 shrink-0">
                      ₹
                    </span>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.founderMoneyAmount}
                      onChange={(e) => update('founderMoneyAmount', e.target.value)}
                      placeholder={getPlaceholder('e.g. 1,00,000 or 50%')}
                      className="w-full px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Co-Founder Money / Share (₹){' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 bg-white">
                    <span className="px-2.5 py-1.5 bg-slate-100 border-r border-slate-300 text-xs font-bold text-slate-600 shrink-0">
                      ₹
                    </span>
                    <input
                      type="text"
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.coFounderMoneyAmount}
                      onChange={(e) => update('coFounderMoneyAmount', e.target.value)}
                      placeholder={getPlaceholder('e.g. 1,00,000 or 50%')}
                      className="w-full px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <label className="text-xs sm:text-sm font-bold text-slate-900">
                  How will money be counted? <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] text-slate-500 font-medium shrink-0">
                  Multiple selections allowed
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {FOUNDER_MONEY_COUNTED_OPTIONS.map((method) => {
                  const isChecked = value.moneyCountedMethods.includes(method);
                  return (
                    <label key={method} className={optionCardClass(isChecked, cardExtra)}>
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={isChecked}
                        onChange={() => toggleArrayField('moneyCountedMethods', method)}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isChecked} />
                      <span>{method}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {value.moneyContributionMode === 'One puts money, other puts work / time' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 animate-fadeIn">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Who is putting in the money? <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-1 gap-2">
                {FOUNDER_WHO_PUTS_MONEY_OPTIONS.map((option) => {
                  const isSelected = value.whoPutsMoney === option;
                  return (
                    <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                      <input
                        type="radio"
                        name="founderWhoPutsMoney"
                        disabled={readOnly}
                        checked={isSelected}
                        onChange={() => update('whoPutsMoney', option)}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isSelected} />
                      <span>{option}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Amount (₹) &amp; Work / Time Details{' '}
                <span className="text-red-500">*</span>
              </label>
              <AutoExpandTextarea
                minRows={2}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.oneMoneyOtherWorkDetails}
                onChange={(e) => update('oneMoneyOtherWorkDetails', e.target.value)}
                placeholder={getPlaceholder(
                  'Write the rupee amount put in and what work / time the other founder contributes...'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        )}

        {value.moneyContributionMode ===
          'Expense share as agreed / No money now' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Expense Share / Investment Condition{' '}
              <span className="text-red-500">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.expenseShareCondition}
              onChange={(e) => update('expenseShareCondition', e.target.value)}
              placeholder={getPlaceholder(
                'Write how ongoing business expenses or future investments will be shared...'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {showMoneyTreatmentQuestion && (
          <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2.5 animate-fadeIn`}>
            <label className="block text-xs sm:text-sm font-bold text-slate-900">
              Added money is treated as loan or investment?{' '}
              <span className="text-red-500">*</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FOUNDER_MONEY_TREATMENT_OPTIONS.map((option) => {
                const isSelected = value.addedMoneyTreatment === option;
                return (
                  <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                    <input
                      type="radio"
                      name="founderAddedMoneyTreatment"
                      disabled={readOnly}
                      checked={isSelected}
                      onChange={() => update('addedMoneyTreatment', option)}
                      className="sr-only"
                    />
                    <CircleIndicator checked={isSelected} />
                    <span>{option}</span>
                  </label>
                );
              })}
            </div>

            {value.addedMoneyTreatment === 'Loan' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700">
                  Loan Repayment Terms <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {FOUNDER_LOAN_REPAYMENT_OPTIONS.map((termOption) => {
                    const isSelected = value.loanRepaymentTerms === termOption;
                    return (
                      <label key={termOption} className={optionCardClass(isSelected, cardExtra)}>
                        <input
                          type="radio"
                          name="founderLoanRepaymentTerms"
                          disabled={readOnly}
                          checked={isSelected}
                          onChange={() => update('loanRepaymentTerms', termOption)}
                          className="sr-only"
                        />
                        <CircleIndicator checked={isSelected} />
                        <span>{termOption}</span>
                      </label>
                    );
                  })}
                </div>

                {value.loanRepaymentTerms === 'Other payment terms' && (
                  <div className="pt-1 animate-fadeIn">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Specify Other Loan / Payment Terms{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <AutoExpandTextarea
                      minRows={2}
                      readOnly={readOnly}
                      tabIndex={readOnly ? -1 : undefined}
                      value={value.loanOtherPaymentTerms}
                      onChange={(e) => update('loanOtherPaymentTerms', e.target.value)}
                      placeholder={getPlaceholder('Write repayment schedule, interest rate, or other loan terms...')}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 6. Leaving or Exit Rule */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <TopicHeader
            number={6}
            title="Leaving or Exit Rule"
            question="What rules apply if a founder wants to leave, quit, or step back?"
            required
          />
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            Multiple selections allowed
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_EXIT_RULE_OPTIONS.map((option) => {
            const isChecked = value.exitRulesSelected.includes(option);
            return (
              <label key={option} className={optionCardClass(isChecked, cardExtra)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isChecked}
                  onChange={() => toggleArrayField('exitRulesSelected', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isChecked} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.exitRulesSelected.includes(
          'Advance notice required before leaving'
        ) && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700">
              Advance Notice Period <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              <WhiteSelect
                variant="compact"
                aria-label="Advance notice number"
                value={String(value.exitAdvanceNoticeNumber)}
                options={NUMBERS_1_TO_31}
                onChange={(val) => update('exitAdvanceNoticeNumber', Number(val))}
              />
              <WhiteSelect
                variant="compact"
                aria-label="Advance notice unit"
                value={value.exitAdvanceNoticeUnit}
                options={['Day', 'Week', 'Month', 'Year']}
                onChange={(val) =>
                  update('exitAdvanceNoticeUnit', val as FounderNoticeUnit)
                }
              />
            </div>
          </div>
        )}

        {value.exitRulesSelected.includes('Other exit rule') && (
          <div className="animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Specify Other Exit Rule <span className="text-red-500">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.exitOtherRuleText}
              onChange={(e) => update('exitOtherRuleText', e.target.value)}
              placeholder={getPlaceholder('Write other exit / handover rules...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 7. Removing a Founder (No Work or Breach) */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={7}
          title="Removing a Founder for No Work or Breach"
          question="What rule applies when removing a founder for no work or breach?"
          required
        />
        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_REMOVAL_OPTIONS.map((option) => {
            const isSelected = value.founderRemovalRule === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="founderRemovalRule"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('founderRemovalRule', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* 8. Time Commitment & Competing Work */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={8}
          title="Time Commitment & Competing Work"
          question="What is agreed for founder time commitment and competing work?"
          required
        />
        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_TIME_COMMITMENT_OPTIONS.map((option) => {
            const isSelected = value.timeCommitmentRule === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="founderTimeCommitment"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('timeCommitmentRule', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* 9. Big Decisions & Spending Approval */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <div className="flex items-start justify-between gap-2">
          <TopicHeader
            number={9}
            title="Big Decisions & Spending Approval"
            question="Which big decisions, loans, or spending need agreement from both founders?"
            required
          />
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            Multiple selections allowed
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_BIG_DECISION_OPTIONS.map((option) => {
            const isChecked = value.bigDecisionRulesSelected.includes(option);
            return (
              <label key={option} className={optionCardClass(isChecked, cardExtra)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isChecked}
                  onChange={() =>
                    toggleArrayField('bigDecisionRulesSelected', option)
                  }
                  className="sr-only"
                />
                <CircleIndicator checked={isChecked} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-900">
              Amount / Decision Limit
            </label>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium">
              (Optional)
            </span>
          </div>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.spendingLimitDecisionDetails}
            onChange={(e) => update('spendingLimitDecisionDetails', e.target.value)}
            placeholder={getPlaceholder(
              "e.g. Any single expense above ₹25,000, new loan, or hiring requires both founders' written approval..."
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 10. Confidentiality and Business Secret */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={10}
          title="Confidentiality and Business Secret"
          question="Must both founders keep business plans, data, client list, and secrets private?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confidentialityKeepPrivate, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confidentialityKeepPrivate}
              onChange={(e) =>
                update('confidentialityKeepPrivate', e.target.checked)
              }
              className="sr-only"
            />
            <CircleIndicator checked={value.confidentialityKeepPrivate} />
            <span>{FOUNDER_CONFIDENTIALITY_KEEP_PRIVATE_LABEL}</span>
          </label>

          <label className={optionCardClass(value.confidentialityNoMisuse, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confidentialityNoMisuse}
              onChange={(e) => update('confidentialityNoMisuse', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confidentialityNoMisuse} />
            <span>{FOUNDER_CONFIDENTIALITY_NO_MISUSE_LABEL}</span>
          </label>

          <label className={optionCardClass(value.hasConfidentialityExtra, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.hasConfidentialityExtra}
              onChange={(e) => update('hasConfidentialityExtra', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.hasConfidentialityExtra} />
            <span className="flex items-center gap-2 flex-wrap">
              <span>Extra details</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium">
                (Optional)
              </span>
            </span>
          </label>
        </div>

        {value.hasConfidentialityExtra && (
          <div className="pt-1 animate-fadeIn">
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.confidentialityExtraDetails}
              onChange={(e) =>
                update('confidentialityExtraDetails', e.target.value)
              }
              placeholder={getPlaceholder('Write any extra confidentiality or secrecy terms...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 11. Handling Dispute */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={11}
          title="Handling Dispute"
          question="If a dispute happens between the founders, how should it be handled?"
          required
        />
        <div className="grid grid-cols-1 gap-2">
          {FOUNDER_DISPUTE_OPTIONS.map((option) => {
            const isSelected = value.disputeResolutionMethod === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="founderDisputeResolution"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('disputeResolutionMethod', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* 12. Only Written Rules and Official Notice */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={12}
          title="Only Written Rules and Official Notice"
          question="Will only written rules here count, how are changes made, and how should notice be sent?"
          required
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs sm:text-sm font-bold text-slate-900">
              Written Terms &amp; Amendments <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-slate-500 font-medium shrink-0">
              Both required
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {FOUNDER_WRITTEN_RULES_OPTIONS.map((option) => {
              const isChecked = value.writtenRulesChecks.includes(option);
              return (
                <label key={option} className={optionCardClass(isChecked, cardExtra)}>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={isChecked}
                    onChange={() => toggleArrayField('writtenRulesChecks', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isChecked} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
          <label className="block text-xs sm:text-sm font-bold text-slate-900">
            How to send official notice <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-1 gap-2">
            {FOUNDER_NOTICE_OPTIONS.map((option) => {
              const isSelected = value.officialNoticeMethod === option;
              return (
                <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="founderOfficialNotice"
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
      </div>

      {/* 13. Agreement Validity */}
      <div className={TOPIC_DIVIDER_CLASS}>
        <AgreementValiditySection
          topicNumber={13}
          value={value.agreementValidity}
          onChange={(next) => update('agreementValidity', next)}
        />
      </div>
    </div>
  );
};
