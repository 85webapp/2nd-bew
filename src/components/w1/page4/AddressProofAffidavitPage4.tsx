import React, { useMemo, useState } from 'react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import {
  AddressData,
  AddressFieldGroup,
  INDIAN_28_STATES,
  INDIAN_8_UTS
} from '../AddressFieldGroup';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS,
  SUBQUESTION_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export type AddressInputMode = 'step_by_step' | 'direct_type';

export const ADDRESS_PROOF_REASON_OPTIONS = [
  'Typing or Printing Mistake',
  'Moved to a New Home',
  'Incomplete Address Earlier',
  'Other Reason'
] as const;

export const ADDRESS_PROOF_DECLARATION_POINTS = {
  honestUse:
    'I confirm both the old and new address belong to me. I am doing this honestly without any fraud, debt, evasion, or legal trouble, and I will not use the old wrong address going forward.',
  samePerson:
    'I confirm that the document with my old address and the document with my new address belong to the same person (me).',
  trueAndAgree:
    'I confirm all my details are true, nothing important is hidden, and I sign and agree to this term.'
} as const;

export interface AddressProofDetails {
  // 1. Document with Wrong Address
  wrongDocName: string;
  wrongDocNumber: string;
  submitOfficeBankName: string;

  // 2. Wrong or Old Address
  wrongAddressMode: AddressInputMode;
  wrongAddressDirectText: string;
  wrongAddressStepText: string;
  wrongAddressStepDetails: AddressData | null;

  // 3. Correct Address
  correctAddressMode: AddressInputMode;
  correctAddressDirectText: string;
  correctAddressStepText: string;
  correctAddressStepDetails: AddressData | null;

  // 4. Proof of Correct Address
  hasIdCardProof: boolean;
  idCardProofDetails: string;
  idCardProofNumber: string;

  hasBillOrAgreementProof: boolean;
  billOrAgreementDetails: string;
  billOrAgreementNumber: string;

  hasOtherAddressProof: boolean;
  otherAddressProofDetails: string;
  otherAddressProofNumber: string;

  // 5. Reason for Address Change
  reasonForChange: '' | (typeof ADDRESS_PROOF_REASON_OPTIONS)[number];
  reasonOtherDetail: string;

  // 6. 3 Mandatory Declaration Checkboxes
  confirmHonestUse: boolean;
  confirmSamePerson: boolean;
  confirmTrueAndAgree: boolean;

  // 7. Verification Place
  verificationState: string;
  verificationCity: string;
}

export const DEFAULT_ADDRESS_PROOF_DETAILS: AddressProofDetails = {
  wrongDocName: '',
  wrongDocNumber: '',
  submitOfficeBankName: '',
  wrongAddressMode: 'step_by_step',
  wrongAddressDirectText: '',
  wrongAddressStepText: '',
  wrongAddressStepDetails: null,
  correctAddressMode: 'step_by_step',
  correctAddressDirectText: '',
  correctAddressStepText: '',
  correctAddressStepDetails: null,
  hasIdCardProof: false,
  idCardProofDetails: '',
  idCardProofNumber: '',
  hasBillOrAgreementProof: false,
  billOrAgreementDetails: '',
  billOrAgreementNumber: '',
  hasOtherAddressProof: false,
  otherAddressProofDetails: '',
  otherAddressProofNumber: '',
  reasonForChange: '',
  reasonOtherDetail: '',
  confirmHonestUse: false,
  confirmSamePerson: false,
  confirmTrueAndAgree: false,
  verificationState: 'Uttar Pradesh',
  verificationCity: ''
};

export function getEffectiveWrongAddress(details: AddressProofDetails): string {
  return details.wrongAddressMode === 'direct_type'
    ? details.wrongAddressDirectText.trim()
    : details.wrongAddressStepText.trim();
}

export function getEffectiveCorrectAddress(details: AddressProofDetails): string {
  return details.correctAddressMode === 'direct_type'
    ? details.correctAddressDirectText.trim()
    : details.correctAddressStepText.trim();
}

export function validateAddressProofPage4(details: AddressProofDetails): string | null {
  if (!details.wrongDocName.trim()) {
    return 'Please enter ID or Document Name under Document with Wrong Address.';
  }
  if (!details.wrongDocNumber.trim()) {
    return 'Please enter ID or Document Number (e.g. Account / Identification Number) under Document with Wrong Address.';
  }
  if (!getEffectiveWrongAddress(details)) {
    return 'Please enter the Wrong or Old Address.';
  }
  if (!getEffectiveCorrectAddress(details)) {
    return 'Please enter the Correct Full Address.';
  }
  if (
    !details.hasIdCardProof &&
    !details.hasBillOrAgreementProof &&
    !details.hasOtherAddressProof
  ) {
    return 'Please select at least one proof under Proof of Correct Address.';
  }
  if (details.hasIdCardProof) {
    if (!details.idCardProofDetails.trim()) {
      return 'Please add Document Name or Details for ID Card proof.';
    }
    if (!details.idCardProofNumber.trim()) {
      return 'Please enter the Document / Identification Number for ID Card proof.';
    }
  }
  if (details.hasBillOrAgreementProof && !details.billOrAgreementNumber.trim()) {
    return 'Please enter the Document / Account / Consumer Number for Bills or Agreements proof.';
  }
  if (details.hasOtherAddressProof) {
    if (!details.otherAddressProofDetails.trim()) {
      return 'Please write the Proof Name and Details for Other Address Proof.';
    }
    if (!details.otherAddressProofNumber.trim()) {
      return 'Please enter the Document / Identification Number for Other Address Proof.';
    }
  }
  if (!details.reasonForChange) {
    return 'Please select a Reason for Address Change.';
  }
  if (details.reasonForChange === 'Other Reason' && !details.reasonOtherDetail.trim()) {
    return 'Please specify the Other Reason for address change.';
  }
  if (!details.confirmHonestUse || !details.confirmSamePerson || !details.confirmTrueAndAgree) {
    return 'Please tick all 3 mandatory confirmation checkboxes before continuing.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select State under Verification Place.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification Place.';
  }
  return null;
}

interface AddressProofAffidavitPage4Props {
  value: AddressProofDetails;
  onChange: (next: AddressProofDetails) => void;
  firstPartyAddressDetails: AddressData | null;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const AddressProofAffidavitPage4: React.FC<AddressProofAffidavitPage4Props> = ({
  value,
  onChange,
  firstPartyAddressDetails,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const [wrongStepEdited, setWrongStepEdited] = useState(false);
  const [correctStepEdited, setCorrectStepEdited] = useState(false);

  const update = <K extends keyof AddressProofDetails>(
    key: K,
    val: AddressProofDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  // Seed step-by-step address from First Party permanent address unless user already edited it
  const wrongStepExternalSeed = useMemo(() => {
    if (wrongStepEdited) {
      return null;
    }
    return value.wrongAddressStepDetails || firstPartyAddressDetails;
  }, [wrongStepEdited, firstPartyAddressDetails, value.wrongAddressStepDetails]);

  const correctStepExternalSeed = useMemo(() => {
    if (correctStepEdited) {
      return null;
    }
    return value.correctAddressStepDetails || firstPartyAddressDetails;
  }, [correctStepEdited, firstPartyAddressDetails, value.correctAddressStepDetails]);

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Document with Wrong Address */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="Document with Wrong Address"
          question="Which ID / Bank Account / Record has the wrong address?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ID or Document Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.wrongDocName}
              onChange={(e) => update('wrongDocName', e.target.value)}
              placeholder={getPlaceholder('e.g. SBI Bank Passbook / Voter ID / Driving Licence')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ID or Document Number <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.wrongDocNumber}
              onChange={(e) => update('wrongDocNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. Account No. / Identification No.')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span className="text-xs sm:text-sm font-bold text-slate-900">
              Where will you submit this?
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium">
              (Optional)
            </span>
          </div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Write the Office / Bank or Department Name
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.submitOfficeBankName}
            onChange={(e) => update('submitOfficeBankName', e.target.value)}
            placeholder={getPlaceholder('e.g. State Bank of India Branch / RTO Office / Passport Seva Kendra')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 2. Wrong or Old Address */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Wrong or Old Address"
          question="What is the wrong or old address written in the record right now?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className={optionCardClass(value.wrongAddressMode === 'step_by_step', cardExtra)}>
            <input
              type="radio"
              name="wrongAddressMode"
              disabled={readOnly}
              checked={value.wrongAddressMode === 'step_by_step'}
              onChange={() => {
                if (readOnly) return;
                setWrongStepEdited(false);
                update('wrongAddressMode', 'step_by_step');
              }}
              className="sr-only"
            />
            <CircleIndicator checked={value.wrongAddressMode === 'step_by_step'} />
            <span>Step by Step Address</span>
          </label>

          <label className={optionCardClass(value.wrongAddressMode === 'direct_type', cardExtra)}>
            <input
              type="radio"
              name="wrongAddressMode"
              disabled={readOnly}
              checked={value.wrongAddressMode === 'direct_type'}
              onChange={() => update('wrongAddressMode', 'direct_type')}
              className="sr-only"
            />
            <CircleIndicator checked={value.wrongAddressMode === 'direct_type'} />
            <span>Direct Type Address</span>
          </label>
        </div>

        {value.wrongAddressMode === 'direct_type' ? (
          <div className="animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Wrong or Old Full Address <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={3}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.wrongAddressDirectText}
              onChange={(e) => update('wrongAddressDirectText', e.target.value)}
              placeholder={getPlaceholder('Type the full wrong or old address as printed on your record...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        ) : (
          <div className="animate-fadeIn">
            <AddressFieldGroup
              label="Wrong or Old Address (Step by Step)"
              defaultState={firstPartyAddressDetails?.state || 'Uttar Pradesh'}
              value={value.wrongAddressStepText}
              externalDetails={wrongStepExternalSeed}
              onChangeAddress={(fullAddr, details) => {
                if (readOnly) return;
                if (details) {
                  setWrongStepEdited(true);
                }
                onChange({
                  ...value,
                  wrongAddressStepText: fullAddr,
                  wrongAddressStepDetails: details || null
                });
              }}
              required
            />
          </div>
        )}
      </div>

      {/* 3. Correct Address */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Correct Address"
          question="What is the correct full address you want to update?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className={optionCardClass(value.correctAddressMode === 'step_by_step', cardExtra)}>
            <input
              type="radio"
              name="correctAddressMode"
              disabled={readOnly}
              checked={value.correctAddressMode === 'step_by_step'}
              onChange={() => {
                if (readOnly) return;
                setCorrectStepEdited(false);
                update('correctAddressMode', 'step_by_step');
              }}
              className="sr-only"
            />
            <CircleIndicator checked={value.correctAddressMode === 'step_by_step'} />
            <span>Step by Step Address</span>
          </label>

          <label className={optionCardClass(value.correctAddressMode === 'direct_type', cardExtra)}>
            <input
              type="radio"
              name="correctAddressMode"
              disabled={readOnly}
              checked={value.correctAddressMode === 'direct_type'}
              onChange={() => update('correctAddressMode', 'direct_type')}
              className="sr-only"
            />
            <CircleIndicator checked={value.correctAddressMode === 'direct_type'} />
            <span>Direct Type Address</span>
          </label>
        </div>

        {value.correctAddressMode === 'direct_type' ? (
          <div className="animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Correct Full Address <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={3}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.correctAddressDirectText}
              onChange={(e) => update('correctAddressDirectText', e.target.value)}
              placeholder={getPlaceholder('Type the complete correct address you want updated...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        ) : (
          <div className="animate-fadeIn">
            <AddressFieldGroup
              label="Correct Full Address (Step by Step)"
              defaultState={firstPartyAddressDetails?.state || 'Uttar Pradesh'}
              value={value.correctAddressStepText}
              externalDetails={correctStepExternalSeed}
              onChangeAddress={(fullAddr, details) => {
                if (readOnly) return;
                if (details) {
                  setCorrectStepEdited(true);
                }
                onChange({
                  ...value,
                  correctAddressStepText: fullAddr,
                  correctAddressStepDetails: details || null
                });
              }}
              required
            />
          </div>
        )}
      </div>

      {/* 4. Proof of Correct Address */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={4}
          title="Proof of Correct Address"
          question="Which proof do you have of your correct address?"
          required
        />

        <div className="space-y-2.5">
          {/* Option 1: ID Card */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasIdCardProof, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasIdCardProof}
                onChange={(e) => update('hasIdCardProof', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasIdCardProof} className="mt-0.5" />
              <span>ID Card (Aadhaar / Voter ID / Passport / Driving Licence)</span>
            </label>

            {value.hasIdCardProof && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Add Document Name or Details <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.idCardProofDetails}
                    onChange={(e) => update('idCardProofDetails', e.target.value)}
                    placeholder={getPlaceholder('e.g. Passport / Driving Licence / Voter ID')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Document / Identification Number{' '}
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.idCardProofNumber}
                    onChange={(e) => update('idCardProofNumber', e.target.value)}
                    placeholder={getPlaceholder('e.g. DL / Passport / Voter ID Number')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Option 2: Bills or Agreements */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasBillOrAgreementProof, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasBillOrAgreementProof}
                onChange={(e) => update('hasBillOrAgreementProof', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasBillOrAgreementProof} className="mt-0.5" />
              <span>
                Bills or Agreements (Electricity Bill / Water Bill / Gas Bill / Rent Agreement /
                Property Paper)
              </span>
            </label>

            {value.hasBillOrAgreementProof && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Add Proof Details{' '}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.billOrAgreementDetails}
                    onChange={(e) => update('billOrAgreementDetails', e.target.value)}
                    placeholder={getPlaceholder('e.g. UPPCL Electricity Bill / Registered Rent Agreement')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Document / Account / Consumer Number{' '}
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.billOrAgreementNumber}
                    onChange={(e) => update('billOrAgreementNumber', e.target.value)}
                    placeholder={getPlaceholder('e.g. Consumer No. / Account No. / Deed No.')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Option 3: Other Address Proof */}
          <div className="space-y-2">
            <label className={optionCardClass(value.hasOtherAddressProof, cardExtra, true)}>
              <input
                type="checkbox"
                disabled={readOnly}
                checked={value.hasOtherAddressProof}
                onChange={(e) => update('hasOtherAddressProof', e.target.checked)}
                className="sr-only"
              />
              <CircleIndicator checked={value.hasOtherAddressProof} className="mt-0.5" />
              <span>Other Address Proof</span>
            </label>

            {value.hasOtherAddressProof && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Write the Proof Name and Details{' '}
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.otherAddressProofDetails}
                    onChange={(e) => update('otherAddressProofDetails', e.target.value)}
                    placeholder={getPlaceholder('e.g. Employer Certificate / Bank Statement')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Document / Identification Number{' '}
                    <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.otherAddressProofNumber}
                    onChange={(e) => update('otherAddressProofNumber', e.target.value)}
                    placeholder={getPlaceholder('e.g. Account No. / Certificate Ref No.')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. Reason for Address Change */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="Reason for Address Change"
          question="Why is the address wrong or different in your record?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ADDRESS_PROOF_REASON_OPTIONS.map((option) => {
            const isSelected = value.reasonForChange === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="addressProofReason"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('reasonForChange', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.reasonForChange === 'Other Reason' && (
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
              placeholder={getPlaceholder('Write the reason why the address is different or needs correction...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 6. 3 Mandatory Direct-Text Confirmation Checkboxes */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Mandatory Confirmations &amp; Declarations <span className="text-red-500 font-bold">*</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            All 3 required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confirmHonestUse, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmHonestUse}
              onChange={(e) => update('confirmHonestUse', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmHonestUse} className="mt-0.5" />
            <span className="leading-relaxed">{ADDRESS_PROOF_DECLARATION_POINTS.honestUse}</span>
          </label>

          <label className={optionCardClass(value.confirmSamePerson, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmSamePerson}
              onChange={(e) => update('confirmSamePerson', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmSamePerson} className="mt-0.5" />
            <span className="leading-relaxed">{ADDRESS_PROOF_DECLARATION_POINTS.samePerson}</span>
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
            <span className="leading-relaxed">{ADDRESS_PROOF_DECLARATION_POINTS.trueAndAgree}</span>
          </label>
        </div>
      </div>

      {/* 7. Verification Place */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Verification Place"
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
