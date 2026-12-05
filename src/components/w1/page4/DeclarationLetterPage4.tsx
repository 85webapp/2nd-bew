import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { WhiteSelect } from '../WhiteSelect';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export const DECLARATION_TYPE_OPTIONS = [
  'Identity, Address, KYC, or Person Details',
  'Tax, GST, Bank, Account, or Business Details',
  'No Objection (NOC) / Confirmation of Specific Fact',
  'Other Declaration'
] as const;

export const DECLARATION_PERIOD_MODE_OPTIONS = [
  'From a specific start date',
  'For a specific time period / date range',
  'Ongoing / From today until changed'
] as const;

export const DECLARATION_SIGNING_CAPACITY_OPTIONS = [
  'For myself as an individual',
  'On behalf of a firm, company, or organization'
] as const;

export const DECLARATION_DISPUTE_CHECK_OPTIONS = [
  'No, nothing like that',
  'Yes, there is a notice, issue, or case'
] as const;

export const DECLARATION_AUTHORITY_CHECKBOX_TEXT =
  'I confirm that the information I am declaring is true and correct to the best of my knowledge and belief, and I agree to the terms of this declaration. If this declaration is on behalf of an entity, company, or firm, I confirm that I am duly authorized to make this declaration on behalf of that organization.';

export const DECLARATION_LETTER_CHECKBOXES = {
  freeWill:
    'I confirm I am giving this declaration on my own free will without pressure, force, trick, or cheating, and I have full right to give it (including proper authority if signing for a firm/company).',
  trueFacts:
    'I confirm I have shared the true facts without hiding anything important to cheat anyone, escape tax or legal duty, or misuse this letter.',
  updateAndLiability:
    'I agree to inform the concerned office, bank, or person if any important fact declared changes later, and I accept that if anything I declare is false, I can face legal action, fines, or liability for loss or damage under the law.',
  finalAgree:
    'I confirm I have read these terms, all details I give are true to my knowledge, and I sign and agree to this declaration letter.'
} as const;

export interface DeclarationLetterDetails {
  declarationType: '' | (typeof DECLARATION_TYPE_OPTIONS)[number];
  otherDeclarationType: string;
  declarationFullDetail: string;
  periodMode: '' | (typeof DECLARATION_PERIOD_MODE_OPTIONS)[number];
  startDate: string;
  periodDescription: string;
  referenceNumber: string;
  addressedTo: string;
  purposeReason: string;
  supportingProof: string;
  signingCapacity: '' | (typeof DECLARATION_SIGNING_CAPACITY_OPTIONS)[number];
  disputeCheckChoice: '' | (typeof DECLARATION_DISPUTE_CHECK_OPTIONS)[number];
  disputeDetails: string;
  signingState: string;
  signingCity: string;
  confirmDeclarationAuthority: boolean;
  confirmFreeWill: boolean;
  confirmTrueFacts: boolean;
  confirmUpdateAndLiability: boolean;
  confirmFinalAgree: boolean;
}

export const DEFAULT_DECLARATION_LETTER_DETAILS: DeclarationLetterDetails = {
  declarationType: '',
  otherDeclarationType: '',
  declarationFullDetail: '',
  periodMode: '',
  startDate: '',
  periodDescription: '',
  referenceNumber: '',
  addressedTo: '',
  purposeReason: '',
  supportingProof: '',
  signingCapacity: '',
  disputeCheckChoice: '',
  disputeDetails: '',
  signingState: 'Uttar Pradesh',
  signingCity: '',
  confirmDeclarationAuthority: false,
  confirmFreeWill: false,
  confirmTrueFacts: false,
  confirmUpdateAndLiability: false,
  confirmFinalAgree: false
};

export function formatDeclarationPeriodSummary(d: DeclarationLetterDetails): string {
  if (d.periodMode === 'From a specific start date') {
    return d.startDate ? `From ${d.startDate}` : 'From a specific start date';
  }
  if (d.periodMode === 'For a specific time period / date range') {
    return d.periodDescription.trim() || 'For a specific time period / date range';
  }
  if (d.periodMode === 'Ongoing / From today until changed') {
    return d.periodDescription.trim()
      ? `Ongoing (${d.periodDescription.trim()})`
      : 'Ongoing / From today until changed';
  }
  return '';
}

export function formatDeclarationTypeLabel(d: DeclarationLetterDetails): string {
  if (d.declarationType === 'Other Declaration') {
    return d.otherDeclarationType.trim()
      ? `Other Declaration (${d.otherDeclarationType.trim()})`
      : 'Other Declaration';
  }
  return d.declarationType;
}

export function validateDeclarationLetterPage4(d: DeclarationLetterDetails): string | null {
  if (!d.declarationType) return 'Please select a declaration type under Topic 1 (Type and Details of Declaration).';
  if (d.declarationType === 'Other Declaration' && !d.otherDeclarationType.trim()) {
    return 'Please write the type of declaration under Topic 1.';
  }
  if (!d.declarationFullDetail.trim()) return 'Please write full declaration detail clearly under Topic 1.';
  if (!d.periodMode) return 'Please select Start date or time period under Topic 2 (Date, Period, and Reference).';
  if (
    d.periodMode === 'From a specific start date' &&
    (!d.startDate.trim() || d.startDate.replace(/\D/g, '').length < 8)
  ) {
    return 'Please select or enter a valid Start Date (DD/MM/YYYY) under Topic 2.';
  }
  if (
    d.periodMode === 'For a specific time period / date range' &&
    !d.periodDescription.trim()
  ) {
    return 'Please write the date or time period when this declaration applies under Topic 2.';
  }
  if (!d.addressedTo.trim()) return 'Please write the name of the office, bank, department, company, or person under Topic 3.';
  if (!d.purposeReason.trim()) return 'Please write the exact reason for giving this declaration letter under Topic 3.';
  if (!d.signingCapacity) return 'Please choose Signing Capacity under Topic 5.';
  if (!d.disputeCheckChoice) return 'Please select an option under Topic 6 (Notice, Dispute, or Case Check).';
  if (
    d.disputeCheckChoice === 'Yes, there is a notice, issue, or case' &&
    !d.disputeDetails.trim()
  ) {
    return 'Please write brief details of the notice, issue, or case under Topic 6.';
  }
  if (!d.signingState.trim() || !d.signingCity.trim()) return 'Please confirm State and City under Topic 7 (City of Signing).';
  if (!d.confirmDeclarationAuthority) {
    return 'Please tick the confirmation box under Topic 8 (Declaration & Authority Confirmation).';
  }
  if (
    !d.confirmFreeWill ||
    !d.confirmTrueFacts ||
    !d.confirmUpdateAndLiability ||
    !d.confirmFinalAgree
  ) {
    return 'Please tick all 4 declaration checkboxes at the bottom to proceed.';
  }
  return null;
}

interface DeclarationLetterPage4Props {
  value: DeclarationLetterDetails;
  onChange: (next: DeclarationLetterDetails) => void;
  onSigningStateManualEdit?: () => void;
  onSigningCityManualEdit?: () => void;
}

export const DeclarationLetterPage4: React.FC<DeclarationLetterPage4Props> = ({
  value,
  onChange,
  onSigningStateManualEdit,
  onSigningCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const cardExtra = readOnly ? 'cursor-default' : '';

  const update = <K extends keyof DeclarationLetterDetails>(
    key: K,
    val: DeclarationLetterDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  return (
    <div className="space-y-6">
      {/* 1. Type and Details of Declaration */}
      <div className="space-y-3">
        <TopicHeader
          number={1}
          title="Type and Details of Declaration"
          question="What kind of declaration is this, and what exact thing are you declaring?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {DECLARATION_TYPE_OPTIONS.map((option) => {
            const isSelected = value.declarationType === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="declarationType"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('declarationType', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.declarationType === 'Other Declaration' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Write type of declaration <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.otherDeclarationType}
              onChange={(e) => update('otherDeclarationType', e.target.value)}
              placeholder={getPlaceholder(
                'e.g. Employment Verification Declaration / Property Possession Declaration'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {value.declarationType !== '' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              {value.declarationType === 'No Objection (NOC) / Confirmation of Specific Fact'
                ? 'Confirmation of specific fact — Write full declaration detail clearly'
                : 'Write full declaration detail clearly'}{' '}
              <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={3}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.declarationFullDetail}
              onChange={(e) => update('declarationFullDetail', e.target.value)}
              placeholder={getPlaceholder(
                value.declarationType === 'Identity, Address, KYC, or Person Details'
                  ? 'Write clearly what personal, identity, address, or KYC fact you are declaring.'
                  : value.declarationType === 'Tax, GST, Bank, Account, or Business Details'
                  ? 'Write clearly the tax, GST, bank account, or business fact you are declaring.'
                  : value.declarationType === 'No Objection (NOC) / Confirmation of Specific Fact'
                  ? 'Write clearly what no-objection or specific fact you are confirming.'
                  : 'Write the full declaration details clearly.'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* 2. Date, Period, and Reference */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-4`}>
        <TopicHeader
          number={2}
          title="Date, Period, and Reference"
          question="From when (date) or for what time period does this declaration apply, and is there any reference, bill, or application number?"
          required
        />

        <div className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-800">
            Start date or time period <span className="text-red-500 font-bold">*</span>
          </label>

          <div className="grid grid-cols-1 gap-2">
            {DECLARATION_PERIOD_MODE_OPTIONS.map((option) => {
              const isSelected = value.periodMode === option;
              return (
                <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                  <input
                    type="radio"
                    name="declarationPeriodMode"
                    disabled={readOnly}
                    checked={isSelected}
                    onChange={() => update('periodMode', option)}
                    className="sr-only"
                  />
                  <CircleIndicator checked={isSelected} />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>

          {value.periodMode === 'From a specific start date' && (
            <div className="max-w-sm pt-1 animate-fadeIn">
              <SmartDatePicker
                label="Start Date"
                required
                value={value.startDate}
                onChange={(val) => update('startDate', val)}
                placeholder="Write date when this declaration applies (DD/MM/YYYY)"
                helperText="Select or write the start date when this declaration applies."
              />
            </div>
          )}

          {value.periodMode === 'For a specific time period / date range' && (
            <div className="pt-1 animate-fadeIn">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Write date or time period when this declaration applies{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.periodDescription}
                onChange={(e) => update('periodDescription', e.target.value)}
                placeholder={getPlaceholder(
                  'e.g. From 01/04/2025 to 31/03/2026 (FY 2025-26) or 6 months'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {value.periodMode === 'Ongoing / From today until changed' && (
            <div className="pt-1 animate-fadeIn">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Optional note about ongoing period{' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.periodDescription}
                onChange={(e) => update('periodDescription', e.target.value)}
                placeholder={getPlaceholder(
                  'e.g. Valid from date of signing until further written notice'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}
        </div>

        <div className={`${SUBQUESTION_DIVIDER_CLASS} space-y-1.5`}>
          <label className="block text-xs font-bold text-slate-800">
            Application, Bill, Account, or Reference Number{' '}
            <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.referenceNumber}
            onChange={(e) => update('referenceNumber', e.target.value)}
            placeholder={getPlaceholder(
              'Write any application, invoice, account, or reference number if linked.'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <p className="text-[11px] text-slate-500">
            Write any application, invoice, account, or reference number if linked.
          </p>
        </div>
      </div>

      {/* 3. Addressed To and Purpose */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Addressed To and Purpose"
          question="To whom (Office, Bank, Department, Company, or Person) are you giving this letter, and for what exact reason?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            To whom (Name of Office, Bank, Department, Company, or Person){' '}
            <span className="text-red-500 font-bold">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.addressedTo}
            onChange={(e) => update('addressedTo', e.target.value)}
            placeholder={getPlaceholder(
              'Write name of office, bank, department, company, or person'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Why / Exact Reason <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.purposeReason}
            onChange={(e) => update('purposeReason', e.target.value)}
            placeholder={getPlaceholder(
              'Write the exact reason or purpose for submitting this declaration letter.'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 4. Proof or Basis */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={4}
          title="Proof or Basis"
          question="What document, record, or proof supports this declaration?"
          required={false}
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Supporting proof or record{' '}
            <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.supportingProof}
            onChange={(e) => update('supportingProof', e.target.value)}
            placeholder={getPlaceholder(
              'Write details of any supporting documents, bills, certificates, or records.'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 5. Signing Capacity */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="Signing Capacity"
          question="Are you giving this declaration for yourself or signing on behalf of a firm, company, or group?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DECLARATION_SIGNING_CAPACITY_OPTIONS.map((option) => {
            const isSelected = value.signingCapacity === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="declarationSigningCapacity"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('signingCapacity', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* 6. Notice, Dispute, or Case Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={6}
          title="Notice, Dispute, or Case Check"
          question="Is there any tax/department notice, complaint, loan issue, or court/police case connected to what you are declaring?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DECLARATION_DISPUTE_CHECK_OPTIONS.map((option) => {
            const isSelected = value.disputeCheckChoice === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="declarationDisputeCheck"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('disputeCheckChoice', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.disputeCheckChoice === 'Yes, there is a notice, issue, or case' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Write short details of the notice, issue, or case{' '}
              <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.disputeDetails}
              onChange={(e) => update('disputeDetails', e.target.value)}
              placeholder={getPlaceholder(
                'Write brief details of the notice, complaint, loan issue, or case.'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* 7. City of Signing */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
          title="City of Signing"
          question="In which city are you signing or issuing this declaration letter?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              State / Union Territory <span className="text-red-500 font-bold">*</span>
            </label>
            <WhiteSelect
              variant="compact"
              value={value.signingState}
              onChange={(val) => {
                if (readOnly) return;
                onSigningStateManualEdit?.();
                update('signingState', val);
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
              aria-label="Signing State or Union Territory"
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
              value={value.signingCity}
              onChange={(e) => {
                if (readOnly) return;
                onSigningCityManualEdit?.();
                update('signingCity', e.target.value);
              }}
              placeholder={getPlaceholder('Enter City')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 8. Declaration & Authority Confirmation */}
      <div className={TOPIC_DIVIDER_CLASS}>
        <div className="p-4 rounded-2xl border bg-slate-50/80 border-slate-200 space-y-2.5">
          <TopicHeader
            number={8}
            title="Declaration & Authority Confirmation"
            question="Do you confirm the accuracy of this declaration and your authority to make it?"
            required
          />

          <label className={optionCardClass(value.confirmDeclarationAuthority, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmDeclarationAuthority}
              onChange={(e) => update('confirmDeclarationAuthority', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmDeclarationAuthority} className="mt-0.5" />
            <span className="leading-relaxed">{DECLARATION_AUTHORITY_CHECKBOX_TEXT}</span>
          </label>
        </div>
      </div>

      {/* Bottom 4 Mandatory Checkboxes */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Declaration &amp; Final Sign-Off <span className="text-red-500 font-bold">*</span>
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
            <span className="leading-relaxed">{DECLARATION_LETTER_CHECKBOXES.freeWill}</span>
          </label>

          <label className={optionCardClass(value.confirmTrueFacts, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmTrueFacts}
              onChange={(e) => update('confirmTrueFacts', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmTrueFacts} className="mt-0.5" />
            <span className="leading-relaxed">{DECLARATION_LETTER_CHECKBOXES.trueFacts}</span>
          </label>

          <label className={optionCardClass(value.confirmUpdateAndLiability, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmUpdateAndLiability}
              onChange={(e) => update('confirmUpdateAndLiability', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmUpdateAndLiability} className="mt-0.5" />
            <span className="leading-relaxed">
              {DECLARATION_LETTER_CHECKBOXES.updateAndLiability}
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
            <span className="leading-relaxed">{DECLARATION_LETTER_CHECKBOXES.finalAgree}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
