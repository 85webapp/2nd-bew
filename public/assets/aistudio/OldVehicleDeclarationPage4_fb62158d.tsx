import React from 'react';
import { TopicHeader } from './TopicHeader';
import { AutoExpandTextarea } from './AutoExpandTextarea';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS
} from './OptionControl';
import { useExampleDetails } from '../hooks/useExampleDetails';

export const OLD_VEHICLE_ROLE_OPTIONS = [
  'First Party is Seller and Second Party is Buyer',
  'First Party is Buyer and Second Party is Seller'
] as const;

export const OLD_VEHICLE_CONDITION_OPTIONS = [
  'No pending loan, tax dues, or known case/issue',
  'Yes, there is a loan, tax due, fault, or case detail'
] as const;

export const OLD_VEHICLE_DECLARATION_CHECKBOXES = {
  handoverLiability:
    'I confirm that all traffic challans, accidents, damages, police/court cases, and legal claims before the stated handover date and time belong to the Seller, and all those happening after the stated handover date and time belong to the Buyer.',
  rtoAndNoHiding:
    'I confirm both sides will help complete the RTO transfer and paperwork honestly, and I am not hiding any ownership issue, loan/hypothecation fact, or important detail to cheat anyone or escape legal responsibility.',
  breachLiability:
    'I accept that if I break these terms or give any false detail, I can face legal action and have to pay for loss, claim, penalty, or damage caused under the law.',
  finalAgree:
    'I confirm I have read these terms, all details I gave are true to my knowledge, and I sign and agree to this Old Vehicle Sales and Purchase Declaration.'
} as const;

export interface OldVehicleDeclarationDetails {
  // 1. Role of Seller and Buyer
  partyRole: '' | (typeof OLD_VEHICLE_ROLE_OPTIONS)[number];

  // 2. Vehicle Details
  vehicleNumber: string;
  chassisNumber: string;
  engineNumber: string;
  brandModelYearColor: string;

  // 3. Price, Payment, and Handover Time
  agreedPriceAndPaymentStatus: string;
  handoverDateTimePlace: string;

  // 4. Responsibility Before and After Handover
  liabilityAndHandoverTerms: string;

  // 5. RTO Transfer, Documents, Insurance, and Loan
  rtoPapersInsuranceLoanDetails: string;

  // 6. Vehicle Condition, Dues, and Case Check
  conditionChoice: '' | (typeof OLD_VEHICLE_CONDITION_OPTIONS)[number];
  conditionIssueDetails: string;

  // 7. Signing City and Dispute Place
  cityWhereSigned: string;
  disputeCourtPlace: string;

  // 4 Direct Checkboxes (No topic / no question above them)
  confirmHandoverLiability: boolean;
  confirmRtoAndNoHiding: boolean;
  confirmBreachLiability: boolean;
  confirmFinalAgree: boolean;
}

export const DEFAULT_OLD_VEHICLE_DECLARATION_DETAILS: OldVehicleDeclarationDetails = {
  partyRole: '',
  vehicleNumber: '',
  chassisNumber: '',
  engineNumber: '',
  brandModelYearColor: '',
  agreedPriceAndPaymentStatus: '',
  handoverDateTimePlace: '',
  liabilityAndHandoverTerms: '',
  rtoPapersInsuranceLoanDetails: '',
  conditionChoice: '',
  conditionIssueDetails: '',
  cityWhereSigned: '',
  disputeCourtPlace: '',
  confirmHandoverLiability: false,
  confirmRtoAndNoHiding: false,
  confirmBreachLiability: false,
  confirmFinalAgree: false
};

export function validateOldVehicleDeclarationDeclarations(
  d: OldVehicleDeclarationDetails
): string | null {
  if (
    !d.confirmHandoverLiability ||
    !d.confirmRtoAndNoHiding ||
    !d.confirmBreachLiability ||
    !d.confirmFinalAgree
  ) {
    return 'Please tick all 4 declaration checkboxes at the bottom to proceed.';
  }
  return null;
}

export function validateOldVehicleDeclarationPage4(
  d: OldVehicleDeclarationDetails,
  options?: { skipDeclarations?: boolean }
): string | null {
  if (!d.partyRole) {
    return 'Please select who is the Seller and who is the Buyer under Topic 1.';
  }
  if (!d.vehicleNumber.trim()) {
    return 'Please enter Vehicle Number / RC No. under Topic 2 (Vehicle Details).';
  }
  if (!d.chassisNumber.trim()) {
    return 'Please enter Chassis Number under Topic 2 (Vehicle Details).';
  }
  if (!d.engineNumber.trim()) {
    return 'Please enter Engine Number under Topic 2 (Vehicle Details).';
  }
  if (!d.brandModelYearColor.trim()) {
    return 'Please enter Brand, Model, Year & Color under Topic 2 (Vehicle Details).';
  }
  if (!d.agreedPriceAndPaymentStatus.trim()) {
    return 'Please enter Agreed Price & Payment Status under Topic 3.';
  }
  if (!d.handoverDateTimePlace.trim()) {
    return 'Please enter Handover Date, Time & Place under Topic 3.';
  }
  if (!d.liabilityAndHandoverTerms.trim()) {
    return 'Please enter Liability & Handover Terms under Topic 4.';
  }
  if (!d.rtoPapersInsuranceLoanDetails.trim()) {
    return 'Please enter RTO, Papers, Insurance & Loan Details under Topic 5.';
  }
  if (!d.conditionChoice) {
    return 'Please choose an option under Topic 6 (Vehicle Condition, Dues, and Case Check).';
  }
  if (
    d.conditionChoice === 'Yes, there is a loan, tax due, fault, or case detail' &&
    !d.conditionIssueDetails.trim()
  ) {
    return 'Please write full details clearly under Topic 6.';
  }
  if (!d.cityWhereSigned.trim()) {
    return 'Please enter City Where Signed under Topic 7.';
  }
  if (!d.disputeCourtPlace.trim()) {
    return 'Please enter City / Court Place for Disputes under Topic 7.';
  }
  if (!options?.skipDeclarations) {
    return validateOldVehicleDeclarationDeclarations(d);
  }
  return null;
}

interface OldVehicleDeclarationPage4Props {
  value: OldVehicleDeclarationDetails;
  onChange: (next: OldVehicleDeclarationDetails) => void;
  onCityWhereSignedManualEdit?: () => void;
  signatorySection?: React.ReactNode;
}

export const OldVehicleDeclarationPage4: React.FC<OldVehicleDeclarationPage4Props> = ({
  value,
  onChange,
  onCityWhereSignedManualEdit,
  signatorySection
}) => {
  const { getPlaceholder } = useExampleDetails();

  const update = <K extends keyof OldVehicleDeclarationDetails>(
    key: K,
    val: OldVehicleDeclarationDetails[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  return (
    <div className="space-y-6">
      {/* 1. Role of Seller and Buyer */}
      <div className="space-y-2.5">
        <TopicHeader
          number={1}
          title="Role of Seller and Buyer"
          question="In this sale or purchase, who is the Seller and who is the Buyer?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {OLD_VEHICLE_ROLE_OPTIONS.map((option) => {
            const isSelected = value.partyRole === option;
            return (
              <label key={option} className={optionCardClass(isSelected)}>
                <input
                  type="radio"
                  name="oldVehiclePartyRole"
                  checked={isSelected}
                  onChange={() => update('partyRole', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* 2. Vehicle Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Vehicle Details"
          question="What are the full details of the old vehicle being sold or bought?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Vehicle Number / RC No. <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={value.vehicleNumber}
              onChange={(e) => update('vehicleNumber', e.target.value.toUpperCase())}
              placeholder={getPlaceholder('Write vehicle registration number')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Chassis Number <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={value.chassisNumber}
              onChange={(e) => update('chassisNumber', e.target.value.toUpperCase())}
              placeholder={getPlaceholder('Write chassis number')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Engine Number <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={value.engineNumber}
              onChange={(e) => update('engineNumber', e.target.value.toUpperCase())}
              placeholder={getPlaceholder('Write engine number')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Brand, Model, Year &amp; Color <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={value.brandModelYearColor}
              onChange={(e) => update('brandModelYearColor', e.target.value)}
              placeholder={getPlaceholder('Write make, model, manufacturing year, and color')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 3. Price, Payment, and Handover Time */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Price, Payment, and Handover Time"
          question="What is the agreed price and payment status, and on what exact date, time, and place was the vehicle handed over?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Agreed Price &amp; Payment Status <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            value={value.agreedPriceAndPaymentStatus}
            onChange={(e) => update('agreedPriceAndPaymentStatus', e.target.value)}
            placeholder={getPlaceholder(
              'Write total amount, how it is paid (cash/UPI/bank), and if full or part payment is done'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Handover Date, Time &amp; Place <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={2}
            value={value.handoverDateTimePlace}
            onChange={(e) => update('handoverDateTimePlace', e.target.value)}
            placeholder={getPlaceholder(
              'Write exact date, time (AM/PM), and place where vehicle and keys were handed over'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 4. Responsibility Before and After Handover */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={4}
          title="Responsibility Before and After Handover"
          question="How does responsibility shift before and after handover for challans, accidents, damages, or legal/police matters?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Liability &amp; Handover Terms <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            value={value.liabilityAndHandoverTerms}
            onChange={(e) => update('liabilityAndHandoverTerms', e.target.value)}
            placeholder={getPlaceholder(
              "Write clear terms on Seller's responsibility before handover and Buyer's responsibility after handover"
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 5. RTO Transfer, Documents, Insurance, and Loan */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={5}
          title="RTO Transfer, Documents, Insurance, and Loan"
          question="What is the plan for RTO RC transfer, vehicle papers, insurance, and any loan or hypothecation?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            RTO, Papers, Insurance &amp; Loan Details{' '}
            <span className="text-red-500 font-bold">*</span>
          </label>
          <AutoExpandTextarea
            minRows={3}
            value={value.rtoPapersInsuranceLoanDetails}
            onChange={(e) => update('rtoPapersInsuranceLoanDetails', e.target.value)}
            placeholder={getPlaceholder(
              'Write paper handover status, days/time for RC transfer, insurance status, and whether any loan/hypothecation exists or is cleared'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />
        </div>
      </div>

      {/* 6. Vehicle Condition, Dues, and Case Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <TopicHeader
          number={6}
          title="Vehicle Condition, Dues, and Case Check"
          question="Are there any pending road tax, loan dues, police/court cases, accident history, or major faults known on this vehicle?"
          required
        />

        <div className="grid grid-cols-1 gap-2">
          {OLD_VEHICLE_CONDITION_OPTIONS.map((option) => {
            const isSelected = value.conditionChoice === option;
            return (
              <label key={option} className={optionCardClass(isSelected)}>
                <input
                  type="radio"
                  name="oldVehicleConditionChoice"
                  checked={isSelected}
                  onChange={() => update('conditionChoice', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.conditionChoice === 'Yes, there is a loan, tax due, fault, or case detail' && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Details of loan, tax due, fault, or case{' '}
              <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              value={value.conditionIssueDetails}
              onChange={(e) => update('conditionIssueDetails', e.target.value)}
              placeholder={getPlaceholder('Write full details clearly')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>
        )}
      </div>

      {/* 7. Signing City and Dispute Place */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
          title="Signing City and Dispute Place"
          question="In which city are you signing this declaration, and which city/court place should handle any dispute?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              City Where Signed <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={value.cityWhereSigned}
              onChange={(e) => {
                onCityWhereSignedManualEdit?.();
                update('cityWhereSigned', e.target.value);
              }}
              placeholder={getPlaceholder('Write the city name for Signed/Executed at [City]')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              City / Court Place for Disputes <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={value.disputeCourtPlace}
              onChange={(e) => update('disputeCourtPlace', e.target.value)}
              placeholder={getPlaceholder(
                'Write the city or court jurisdiction if a dispute happens later'
              )}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 8. Signatory / Confirmation Section */}
      {signatorySection && <div className={TOPIC_DIVIDER_CLASS}>{signatorySection}</div>}

      {/* Direct Checkboxes — No separate Topic or Question */}
      <div className={`${TOPIC_DIVIDER_CLASS} grid grid-cols-1 gap-2`}>
        <label className={optionCardClass(value.confirmHandoverLiability, '', true)}>
          <input
            type="checkbox"
            checked={value.confirmHandoverLiability}
            onChange={(e) => update('confirmHandoverLiability', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmHandoverLiability} className="mt-0.5" />
          <span className="leading-relaxed">
            {OLD_VEHICLE_DECLARATION_CHECKBOXES.handoverLiability}
          </span>
        </label>

        <label className={optionCardClass(value.confirmRtoAndNoHiding, '', true)}>
          <input
            type="checkbox"
            checked={value.confirmRtoAndNoHiding}
            onChange={(e) => update('confirmRtoAndNoHiding', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmRtoAndNoHiding} className="mt-0.5" />
          <span className="leading-relaxed">
            {OLD_VEHICLE_DECLARATION_CHECKBOXES.rtoAndNoHiding}
          </span>
        </label>

        <label className={optionCardClass(value.confirmBreachLiability, '', true)}>
          <input
            type="checkbox"
            checked={value.confirmBreachLiability}
            onChange={(e) => update('confirmBreachLiability', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmBreachLiability} className="mt-0.5" />
          <span className="leading-relaxed">
            {OLD_VEHICLE_DECLARATION_CHECKBOXES.breachLiability}
          </span>
        </label>

        <label className={optionCardClass(value.confirmFinalAgree, '', true)}>
          <input
            type="checkbox"
            checked={value.confirmFinalAgree}
            onChange={(e) => update('confirmFinalAgree', e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={value.confirmFinalAgree} className="mt-0.5" />
          <span className="leading-relaxed">{OLD_VEHICLE_DECLARATION_CHECKBOXES.finalAgree}</span>
        </label>
      </div>
    </div>
  );
};
