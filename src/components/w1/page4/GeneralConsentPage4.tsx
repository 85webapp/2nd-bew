import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { WhiteSelect } from '../WhiteSelect';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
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

export const CONSENT_STOP_OPTIONS = [
  'Yes, can be stopped or taken back with written notice',
  'No, cannot be stopped or taken back early'
] as const;

export const CONSENT_PRIVACY_OPTIONS = [
  'No personal records, IDs, or private files involved',
  'Yes, specific details, records, or access are involved'
] as const;

export const CONSENT_MONEY_OPTIONS = [
  'No money or payment involved',
  'Yes, payment or cost is involved'
] as const;

export const CONSENT_WHO_PAYS_OPTIONS = [
  'First Party',
  'Second Party',
  'Shared (50-50%)',
  'Other'
] as const;

export const CONSENT_WHEN_PAID_OPTIONS = [
  'Before / at signing',
  'On completion of work',
  'Within 7 days',
  'Within 15 days',
  'Within 30 days',
  'Custom / as agreed'
] as const;

export const CONSENT_PAYMENT_COUNTED_OPTIONS = [
  'Online transfer / Bank receipt (UPI / NEFT / IMPS)',
  'Cash with signed receipt',
  'Cheque cleared in bank',
  'Other written payment proof'
] as const;

export const CONSENT_TAX_OPTIONS = [
  'All taxes included',
  'Taxes extra (GST / Govt. levies)',
  'No tax applicable'
] as const;

export const CONSENT_DECLARATION_CHECKBOXES = {
  freeWill:
    'I confirm I am giving this consent of my own free will without any pressure, force, trick, or cheating, and I have full legal rights to give it.',
  lawfulUse:
    'I confirm both sides will follow the law and will not use this consent for any illegal, cheating, or harmful work.',
  breachLiability:
    'I agree that if I or the other side breaks these consent terms or goes beyond what is allowed, the person at fault will face legal action and pay for any loss or claim caused.',
  finalAgree:
    'I confirm I have read and understood these terms, all details I gave are true and nothing important is hidden, and I sign and agree to this General Consent Agreement.'
} as const;

export interface GeneralConsentDetails {
  consentScope: string;
  excludedLimits: string;
  startDate: string;
  stopTakingBackChoice: '' | (typeof CONSENT_STOP_OPTIONS)[number];
  stopNoticeHowWorks: string;
  keyConditions: string;
  privacyChoice: '' | (typeof CONSENT_PRIVACY_OPTIONS)[number];
  privacySharedDetails: string;
  moneyChoice: '' | (typeof CONSENT_MONEY_OPTIONS)[number];
  paymentAmount: string;
  whoPays: '' | (typeof CONSENT_WHO_PAYS_OPTIONS)[number];
  whoPaysOther: string;
  whenPaid: string;
  whenPaidCustom: string;
  paymentCountedHow: string;
  taxesOption: '' | (typeof CONSENT_TAX_OPTIONS)[number];
  agreementValidity: AgreementValidityValue;
  executionState: string;
  executionCity: string;
  confirmFreeWill: boolean;
  confirmLawfulUse: boolean;
  confirmBreachLiability: boolean;
  confirmFinalAgree: boolean;
}

export const DEFAULT_GENERAL_CONSENT_DETAILS: GeneralConsentDetails = {
  consentScope: '',
  excludedLimits: '',
  startDate: '',
  stopTakingBackChoice: '',
  stopNoticeHowWorks: '',
  keyConditions: '',
  privacyChoice: '',
  privacySharedDetails: '',
  moneyChoice: '',
  paymentAmount: '',
  whoPays: '',
  whoPaysOther: '',
  whenPaid: '',
  whenPaidCustom: '',
  paymentCountedHow: '',
  taxesOption: '',
  agreementValidity: DEFAULT_AGREEMENT_VALIDITY,
  executionState: 'Uttar Pradesh',
  executionCity: '',
  confirmFreeWill: false,
  confirmLawfulUse: false,
  confirmBreachLiability: false,
  confirmFinalAgree: false
};

export function formatGeneralConsentMoneySummary(d: GeneralConsentDetails): string {
  if (d.moneyChoice !== 'Yes, payment or cost is involved') {
    return 'No money or payment involved';
  }
  const payer = d.whoPays === 'Other' ? d.whoPaysOther.trim() || 'Other' : d.whoPays;
  const timing =
    d.whenPaid === 'Custom / as agreed' ? d.whenPaidCustom.trim() || 'Custom / as agreed' : d.whenPaid;
  return `₹${d.paymentAmount} | Paid by: ${payer} | When: ${timing} | Proof: ${d.paymentCountedHow} | Tax: ${d.taxesOption}`;
}

export function validateGeneralConsentDeclarations(d: GeneralConsentDetails): string | null {
  if (!d.confirmFreeWill || !d.confirmLawfulUse || !d.confirmBreachLiability || !d.confirmFinalAgree) {
    return 'Please tick all 4 declaration checkboxes at the bottom to proceed.';
  }
  return null;
}

export function validateGeneralConsentPage4(
  d: GeneralConsentDetails,
  options?: { skipDeclarations?: boolean }
): string | null {
  if (!d.consentScope.trim()) {
    return 'Please fill in "Clear scope of consent" under Topic 1 (What this consent is for?).';
  }
  if (!d.startDate.trim() || d.startDate.replace(/\D/g, '').length < 8) {
    return 'Please select or enter a valid Start Date (DD/MM/YYYY) under Topic 3.';
  }
  if (!d.stopTakingBackChoice) {
    return 'Please choose whether this consent can be stopped or taken back with written notice.';
  }
  if (
    d.stopTakingBackChoice === 'Yes, can be stopped or taken back with written notice' &&
    !d.stopNoticeHowWorks.trim()
  ) {
    return 'Please write how many days notice is required or how withdraw works.';
  }
  if (!d.keyConditions.trim()) {
    return 'Please enter Key Conditions under Topic 4 (Conditions and Rules).';
  }
  if (!d.privacyChoice) {
    return 'Please select an option under Topic 5 (Record, Data, and Privacy).';
  }
  if (
    d.privacyChoice === 'Yes, specific details, records, or access are involved' &&
    !d.privacySharedDetails.trim()
  ) {
    return 'Please write what is shared and who can see or use it under Topic 5.';
  }
  if (!d.moneyChoice) {
    return 'Please select an option under Topic 6 (Money or Payment Check).';
  }
  if (d.moneyChoice === 'Yes, payment or cost is involved') {
    if (!d.paymentAmount.trim()) {
      return 'Please write the amount (₹) under Topic 6 (Money or Payment Check).';
    }
    if (!d.whoPays) return 'Please select who pays under Topic 6.';
    if (d.whoPays === 'Other' && !d.whoPaysOther.trim()) return 'Please specify who pays under Topic 6.';
    if (!d.whenPaid) return 'Please select when payment is made under Topic 6.';
    if (d.whenPaid === 'Custom / as agreed' && !d.whenPaidCustom.trim()) {
      return 'Please describe when payment will be made under Topic 6.';
    }
    if (!d.paymentCountedHow) return 'Please select how payment will be counted as paid under Topic 6.';
    if (!d.taxesOption) return 'Please select tax status under Topic 6.';
  }
  if (!isAgreementValidityValid(d.agreementValidity)) {
    return 'Please select Agreement Validity under Topic 7.';
  }
  if (!d.executionState.trim() || !d.executionCity.trim()) {
    return 'Please confirm Execution State and City under Topic 8 (Execution City).';
  }
  if (!options?.skipDeclarations) {
    return validateGeneralConsentDeclarations(d);
  }
  return null;
}

interface GeneralConsentPage4Props {
  value: GeneralConsentDetails;
  onChange: (next: GeneralConsentDetails) => void;
  onExecutionStateManualEdit?: () => void;
  onExecutionCityManualEdit?: () => void;
  signatorySection?: React.ReactNode;
}

export const GeneralConsentPage4: React.FC<GeneralConsentPage4Props> = ({
  value,
  onChange,
  onExecutionStateManualEdit,
  onExecutionCityManualEdit,
  signatorySection
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';

  const update = <K extends keyof GeneralConsentDetails>(
    key: K,
    val: GeneralConsentDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  return (
    <div className="space-y-6">
      {/* 1. What this consent is for? */}
      <div className="space-y-2.5">
        <TopicHeader
          number={1}
          title="What this consent is for?"
          question="For what exact work, activity, record, or agreement are you giving consent?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Clear scope of consent <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.consentScope}
            onChange={(e) => update('consentScope', e.target.value)}
            placeholder={getPlaceholder(
              'Write clearly what permission is being given and for what work or purpose.'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Write clearly what permission is being given and for what work or purpose.
          </p>
        </div>
      </div>

      {/* 2. What is not included? */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={2}
          title="What is not included?"
          question="Are there any limits or rules that are not allowed or not covered under this consent?"
          required={false}
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Limits or excluded things{' '}
            <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.excludedLimits}
            onChange={(e) => update('excludedLimits', e.target.value)}
            placeholder={getPlaceholder('Write what is outside this consent or not allowed.')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 3. Start date & Stop or taking back */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-4`}>
        <TopicHeader
          number={3}
          title="Start date"
          question="When does this consent start?"
          required
        />

        <div className="max-w-sm">
          <SmartDatePicker
            label="Start Date"
            required
            value={value.startDate}
            onChange={(val) => update('startDate', val)}
            placeholder="Write start date (DD/MM/YYYY)"
            helperText="Write or select start date (DD/MM/YYYY)"
          />
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2.5`}>
          <div>
            <span className="block text-xs font-bold text-slate-800">
              Stop or taking back <span className="text-red-500 font-bold">*</span>
            </span>
            <p className="text-xs text-slate-600 mt-0.5">
              Can this consent be stopped or taken back with written notice?
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {CONSENT_STOP_OPTIONS.map((option) => {
              const isSelected = value.stopTakingBackChoice === option;
              return (
                <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="consentStopChoice"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => update('stopTakingBackChoice', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>

          {value.stopTakingBackChoice ===
            'Yes, can be stopped or taken back with written notice' && (
            <div className="pt-1 animate-fadeIn">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Write how many days notice or how withdraw works{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <AutoExpandTextarea
                minRows={2}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.stopNoticeHowWorks}
                onChange={(e) => update('stopNoticeHowWorks', e.target.value)}
                placeholder={getPlaceholder(
                  'e.g. Either party can stop this consent by giving 15 days written notice via email or letter.'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
              />
            </div>
          )}
        </div>
      </div>

      {/* 4. Conditions and Rules */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={4}
          title="Conditions and Rules"
          question="What conditions must be followed for this consent to stay valid?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Key Conditions <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.keyConditions}
            onChange={(e) => update('keyConditions', e.target.value)}
            placeholder={getPlaceholder(
              'Write the main conditions on which this consent depends.'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Write the main conditions on which this consent depends.
          </p>
        </div>
      </div>

      {/* 5. Record, Data, and Privacy */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="Record, Data, and Privacy"
          question="Does this consent involve sharing any personal details, IDs, records, files, or property/account access?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {CONSENT_PRIVACY_OPTIONS.map((option) => {
            const isSelected = value.privacyChoice === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="consentPrivacyChoice"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('privacyChoice', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.privacyChoice ===
          'Yes, specific details, records, or access are involved' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Write what is shared and who can see or use it{' '}
              <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.privacySharedDetails}
              onChange={(e) => update('privacySharedDetails', e.target.value)}
              placeholder={getPlaceholder(
                'e.g. Only property documents and ID copies shared for verification; only the authorized officer/team may view them.'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* 6. Money or Payment Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Money or Payment Check"
          question="Is any money, fees, payment, or cost linked to this consent?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CONSENT_MONEY_OPTIONS.map((option) => {
            const isSelected = value.moneyChoice === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="consentMoneyChoice"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('moneyChoice', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.moneyChoice === 'Yes, payment or cost is involved' && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4 animate-fadeIn">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Write amount (₹) <span className="text-red-500 font-bold">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-bold text-slate-500">
                  ₹
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.paymentAmount}
                  onChange={(e) => update('paymentAmount', e.target.value)}
                  placeholder={getPlaceholder('Enter amount (e.g. 10,000)')}
                  className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
              <label className="block text-xs font-bold text-slate-800">
                Who pays? <span className="text-red-500 font-bold">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CONSENT_WHO_PAYS_OPTIONS.map((opt) => {
                  const isSelected = value.whoPays === opt;
                  return (
                    <label key={opt} className={optionCardClass(isSelected, cardExtra)}>
                      <input
                        type="radio"
                        name="consentWhoPays"
                        disabled={readOnly}
                        checked={isSelected}
                        onChange={() => update('whoPays', opt)}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isSelected} />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
              {value.whoPays === 'Other' && (
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.whoPaysOther}
                  onChange={(e) => update('whoPaysOther', e.target.value)}
                  placeholder={getPlaceholder('Write who will pay...')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              )}
            </div>

            <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
              <label className="block text-xs font-bold text-slate-800">
                When it is paid <span className="text-red-500 font-bold">*</span>
              </label>
              <WhiteSelect
                variant="compact"
                value={value.whenPaid}
                placeholder="Select when payment is made"
                options={[...CONSENT_WHEN_PAID_OPTIONS]}
                onChange={(val) => update('whenPaid', val)}
                aria-label="When payment is made"
              />
              {value.whenPaid === 'Custom / as agreed' && (
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={value.whenPaidCustom}
                  onChange={(e) => update('whenPaidCustom', e.target.value)}
                  placeholder={getPlaceholder('Write custom payment timing...')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              )}
            </div>

            <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
              <label className="block text-xs font-bold text-slate-800">
                How it is paid &amp; counted as complete{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <WhiteSelect
                variant="compact"
                value={value.paymentCountedHow}
                placeholder="Select payment method / clearance rule"
                options={[...CONSENT_PAYMENT_COUNTED_OPTIONS]}
                onChange={(val) => update('paymentCountedHow', val)}
                aria-label="How payment is paid and counted"
              />
            </div>

            <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-2`}>
              <label className="block text-xs font-bold text-slate-800">
                Are taxes included or extra?{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {CONSENT_TAX_OPTIONS.map((opt) => {
                  const isSelected = value.taxesOption === opt;
                  return (
                    <label key={opt} className={optionCardClass(isSelected, cardExtra)}>
                      <input
                        type="radio"
                        name="consentTaxesOption"
                        disabled={readOnly}
                        checked={isSelected}
                        onChange={() => update('taxesOption', opt)}
                        className="sr-only"
                      />
                      <CircleIndicator checked={isSelected} />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 7. Agreement Validity */}
      <div className={TOPIC_DIVIDER_CLASS}>
        <AgreementValiditySection
          topicNumber={7}
          value={value.agreementValidity}
          onChange={(next) => update('agreementValidity', next)}
        />
      </div>

      {/* 8. Execution City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={8}
          title="Execution City"
          question="In which city is this agreement being signed or completed?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              State / Union Territory <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={value.executionState}
              onChange={(val) => {
                if (readOnly) return;
                onExecutionStateManualEdit?.();
                update('executionState', val);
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
              aria-label="Execution State or Union Territory"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              City <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.executionCity}
              onChange={(e) => {
                if (readOnly) return;
                onExecutionCityManualEdit?.();
                update('executionCity', e.target.value);
              }}
              placeholder={getPlaceholder('Enter City')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 9. Signatory Authority Confirmation */}
      {signatorySection && <div className={TOPIC_DIVIDER_CLASS}>{signatorySection}</div>}

      {/* Mandatory Consent Checkboxes (4 Checkboxes) */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Consent Declarations &amp; Agreement Sign-Off{' '}
            <span className="text-red-500 font-bold">*</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            All 4 required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confirmFreeWill, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmFreeWill}
              onChange={(e) => update('confirmFreeWill', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmFreeWill} className="mt-0.5" />
            <span className="leading-relaxed">{CONSENT_DECLARATION_CHECKBOXES.freeWill}</span>
          </label>

          <label className={optionCardClass(value.confirmLawfulUse, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmLawfulUse}
              onChange={(e) => update('confirmLawfulUse', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmLawfulUse} className="mt-0.5" />
            <span className="leading-relaxed">{CONSENT_DECLARATION_CHECKBOXES.lawfulUse}</span>
          </label>

          <label className={optionCardClass(value.confirmBreachLiability, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmBreachLiability}
              onChange={(e) => update('confirmBreachLiability', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmBreachLiability} className="mt-0.5" />
            <span className="leading-relaxed">
              {CONSENT_DECLARATION_CHECKBOXES.breachLiability}
            </span>
          </label>

          <label className={optionCardClass(value.confirmFinalAgree, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmFinalAgree}
              onChange={(e) => update('confirmFinalAgree', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmFinalAgree} className="mt-0.5" />
            <span className="leading-relaxed">{CONSENT_DECLARATION_CHECKBOXES.finalAgree}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
