import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  ALL_SUGGESTED_INDIAN_CITIES,
  findStateByCity,
  useW1Mode
} from '../w1Metadata';
import { isValidDdMmYyyyDate } from './DobCorrectionAffidavitPage4';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS
} from '../OptionControl';
import {
  OtherParentsDetailsSection,
  OtherParentsDetails,
  DEFAULT_OTHER_PARENTS_DETAILS,
  ParentDeponentRelation,
  validateOtherParentsDetails
} from '../OtherParentsDetailsSection';

export const SINGLE_GIRL_CHILD_STATUS_OPTIONS = [
  'Yes, she is our only child (No brother or no other child).',
  'Yes, she is counted as a single girl child under the scheme or board rules.'
] as const;

export const SINGLE_GIRL_FAMILY_CHECK_OPTIONS = [
  'No, nothing like that.',
  'Yes, there is special family, past marriage, or rules details.'
] as const;

export const SINGLE_GIRL_CHILD_DECLARATION_POINTS = {
  confirmSingleGirlChild:
    'I confirm that the girl child is our single/only child and qualifies as a single girl child under the applicable rules to the best of my knowledge.',
  noHiddenFactOrCheat:
    'I confirm I am not hiding any other child, past marriage, family fact, or important details to cheat anyone or get any false scholarship/seat/fee waiver or legal benefits.',
  acceptActionIfFalse:
    'I accept that if any details, status, or claim I give is found false or hiding fact, the scholarship/benefits/admission can be canceled or recovered, and I can face strict legal action and loss responsibility under the law.',
  trueAndAgree:
    'I confirm all the details I give are true to my knowledge, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface SingleGirlChildAffidavitDetails {
  // 1. Other Parent(s) Details
  otherParents: OtherParentsDetails;

  // 2. Girl Child Details
  girlChildFullName: string;
  girlChildDob: string;
  schoolCollegeName: string;
  classAndRollOrAdmissionNo: string;

  // 3. Single Girl Child Status
  singleGirlChildStatus: '' | (typeof SINGLE_GIRL_CHILD_STATUS_OPTIONS)[number];
  singleGirlRuleQualification: string;

  // 4. Family and Other Child Check
  familyAndOtherChildStatus: '' | (typeof SINGLE_GIRL_FAMILY_CHECK_OPTIONS)[number];
  familyAndOtherChildDetails: string;

  // 5. Purpose of Scheme or School
  purposeAndRecipientDetails: string;

  // 6. Verification City
  verificationCity: string;
  verificationState: string;

  // 4 Mandatory Checkboxes
  confirmSingleGirlChild: boolean;
  confirmNoHiddenFactOrCheat: boolean;
  confirmAcceptActionIfFalse: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_SINGLE_GIRL_CHILD_DETAILS: SingleGirlChildAffidavitDetails = {
  otherParents: DEFAULT_OTHER_PARENTS_DETAILS,
  girlChildFullName: '',
  girlChildDob: '',
  schoolCollegeName: '',
  classAndRollOrAdmissionNo: '',
  singleGirlChildStatus: '',
  singleGirlRuleQualification: '',
  familyAndOtherChildStatus: '',
  familyAndOtherChildDetails: '',
  purposeAndRecipientDetails: '',
  verificationCity: '',
  verificationState: 'Uttar Pradesh',
  confirmSingleGirlChild: false,
  confirmNoHiddenFactOrCheat: false,
  confirmAcceptActionIfFalse: false,
  confirmTrueAndAgree: false
};

export function validateSingleGirlChildPage4(
  details: SingleGirlChildAffidavitDetails,
  deponentRelation: ParentDeponentRelation = 'Fathers'
): string | null {
  const parentErr = validateOtherParentsDetails(
    details.otherParents,
    deponentRelation,
    'girl child'
  );
  if (parentErr) {
    return parentErr;
  }
  if (!details.girlChildFullName.trim()) {
    return "Please enter the Girl Child's Full Name.";
  }
  if (!isValidDdMmYyyyDate(details.girlChildDob)) {
    return 'Please enter or select a valid Girl Child Date of Birth (DD/MM/YYYY).';
  }
  if (!details.schoolCollegeName.trim()) {
    return 'Please enter the School / College Name.';
  }
  if (!details.singleGirlChildStatus) {
    return 'Please select an option under Single Girl Child Status.';
  }
  if (
    details.singleGirlChildStatus === SINGLE_GIRL_CHILD_STATUS_OPTIONS[1] &&
    !details.singleGirlRuleQualification.trim()
  ) {
    return 'Please write how she qualifies under the rules under Single Girl Child Status.';
  }
  if (!details.familyAndOtherChildStatus) {
    return 'Please select an option under Family and Other Child Check.';
  }
  if (
    details.familyAndOtherChildStatus === SINGLE_GIRL_FAMILY_CHECK_OPTIONS[1] &&
    !details.familyAndOtherChildDetails.trim()
  ) {
    return 'Please write full details clearly under Family and Other Child Check.';
  }
  if (!details.purposeAndRecipientDetails.trim()) {
    return 'Please write the exact reason and name of scholarship / scheme / board / university or office.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter the City under Verification City.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select the State under Verification City.';
  }
  if (
    !details.confirmSingleGirlChild ||
    !details.confirmNoHiddenFactOrCheat ||
    !details.confirmAcceptActionIfFalse ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 mandatory declaration checkboxes before continuing.';
  }
  return null;
}

interface SingleGirlChildAffidavitPage4Props {
  value: SingleGirlChildAffidavitDetails;
  onChange: (next: SingleGirlChildAffidavitDetails) => void;
  deponentRelation: ParentDeponentRelation;
  deponentOtherRelation?: string;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const SingleGirlChildAffidavitPage4: React.FC<
  SingleGirlChildAffidavitPage4Props
> = ({
  value,
  onChange,
  deponentRelation,
  deponentOtherRelation,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof SingleGirlChildAffidavitDetails>(
    key: K,
    val: SingleGirlChildAffidavitDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const handleCityChange = (nextCity: string) => {
    if (readOnly) return;
    onVerificationCityManualEdit?.();
    const matchedState = findStateByCity(nextCity);
    if (matchedState && matchedState !== value.verificationState) {
      onVerificationStateManualEdit?.();
      onChange({
        ...value,
        verificationCity: nextCity,
        verificationState: matchedState
      });
    } else {
      update('verificationCity', nextCity);
    }
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Other Parent(s) Details */}
      <OtherParentsDetailsSection
        topicNumber={1}
        deponentRelation={deponentRelation}
        deponentOtherRelation={deponentOtherRelation}
        childLabel="Girl Child"
        value={value.otherParents}
        onChange={(nextParents) => update('otherParents', nextParents)}
      />

      {/* 2. Girl Child Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={2}
          title="Girl Child Details"
          question="What are the details of the girl child?"
          required
        />

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-0.5">
              Girl Child&apos;s Full Name <span className="text-red-500 font-bold">*</span>
            </label>
            <p className="text-xs font-medium text-slate-600 mb-1">
              What is the full name of the girl child?
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.girlChildFullName}
              onChange={(e) => update('girlChildFullName', e.target.value)}
              placeholder={getPlaceholder('e.g. Ananya Sharma')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="max-w-md">
            <div className="text-xs font-bold text-slate-800 mb-0.5">
              Girl Child Date of Birth <span className="text-red-500 font-bold">*</span>
            </div>
            <p className="text-xs font-medium text-slate-600 mb-1">
              What is the date of birth?
            </p>
            <SmartDatePicker
              value={value.girlChildDob}
              onChange={(val) => update('girlChildDob', val)}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-0.5">
              School / College Name <span className="text-red-500 font-bold">*</span>
            </label>
            <p className="text-xs font-medium text-slate-600 mb-1">
              School / College Name
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.schoolCollegeName}
              onChange={(e) => update('schoolCollegeName', e.target.value)}
              placeholder={getPlaceholder('e.g. Kendriya Vidyalaya Sector 24, Noida / Delhi Public School')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-bold text-slate-800">
                Class and Roll Number / Admission Number
              </label>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional (if given)
              </span>
            </div>
            <p className="text-xs font-medium text-slate-600">
              Class and Roll Number / Admission Number (if given)
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.classAndRollOrAdmissionNo}
              onChange={(e) => update('classAndRollOrAdmissionNo', e.target.value)}
              placeholder={getPlaceholder('e.g. Class 10-A, Roll No. 14 / Admission No. KV-2026-889')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* 3. Single Girl Child Status */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Single Girl Child Status"
          question="Is the girl child your single/only child under the rules of the scheme, board, or college?"
          required
        />

        <div className="grid grid-cols-1 gap-2.5">
          {SINGLE_GIRL_CHILD_STATUS_OPTIONS.map((option) => {
            const isSelected = value.singleGirlChildStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="singleGirlChildStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('singleGirlChildStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} className="mt-0.5 shrink-0" />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.singleGirlChildStatus === SINGLE_GIRL_CHILD_STATUS_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write how she qualifies under the rules <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.singleGirlRuleQualification}
              onChange={(e) => update('singleGirlRuleQualification', e.target.value)}
              placeholder={getPlaceholder('e.g. Twin daughters / Adopted only girl child / Specific CBSE, KVS, or UGC scheme rule eligibility...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 4. Family and Other Child Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={4}
          title="Family and Other Child Check"
          question="Do you or your spouse have any other child (son or daughter) from this marriage or any past marriage or any family/adoption/custody issue related to this?"
          required
        />

        <div className="grid grid-cols-1 gap-2.5">
          {SINGLE_GIRL_FAMILY_CHECK_OPTIONS.map((option) => {
            const isSelected = value.familyAndOtherChildStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="singleGirlFamilyCheck"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('familyAndOtherChildStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} className="mt-0.5 shrink-0" />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.familyAndOtherChildStatus === SINGLE_GIRL_FAMILY_CHECK_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.familyAndOtherChildDetails}
              onChange={(e) => update('familyAndOtherChildDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any special family detail, past marriage, adoption, or custody record...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 5. Purpose of Scheme or School */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="Purpose of Scheme or School"
          question="Why are you making this affidavit and which scholarship, scheme, school, board, or office will get it?"
          required
        />

        <div>
          <div className="text-xs font-bold text-slate-800 mb-0.5">
            Purpose &amp; Recipient Name <span className="text-red-500 font-bold">*</span>
          </div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Write exact reason and name of scholarship / scheme / board / university or office
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.purposeAndRecipientDetails}
            onChange={(e) => update('purposeAndRecipientDetails', e.target.value)}
            placeholder={getPlaceholder('e.g. Submitting to CBSE / Kendriya Vidyalaya Sangathan (KVS) / University for Single Girl Child Scholarship & Tuition Fee Waiver')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 6. Verification City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Verification City"
          question="In which city are you signing or getting this affidavit verified?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              City <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              list="single-girl-indian-cities"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.verificationCity}
              onChange={(e) => handleCityChange(e.target.value)}
              placeholder={getPlaceholder('Enter City / Place')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <datalist id="single-girl-indian-cities">
              {ALL_SUGGESTED_INDIAN_CITIES.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </div>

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
        </div>
        {!readOnly && (
          <p className="text-[11px] font-medium text-slate-500">
            Pre-filled from your address. Typing a city automatically selects its State, and you can change it anytime.
          </p>
        )}
      </div>

      {/* 7. Declarations */}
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
          <label className={optionCardClass(value.confirmSingleGirlChild, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmSingleGirlChild}
              onChange={(e) => update('confirmSingleGirlChild', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmSingleGirlChild} className="mt-0.5" />
            <span className="leading-relaxed">
              {SINGLE_GIRL_CHILD_DECLARATION_POINTS.confirmSingleGirlChild}
            </span>
          </label>

          <label className={optionCardClass(value.confirmNoHiddenFactOrCheat, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoHiddenFactOrCheat}
              onChange={(e) => update('confirmNoHiddenFactOrCheat', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoHiddenFactOrCheat} className="mt-0.5" />
            <span className="leading-relaxed">
              {SINGLE_GIRL_CHILD_DECLARATION_POINTS.noHiddenFactOrCheat}
            </span>
          </label>

          <label className={optionCardClass(value.confirmAcceptActionIfFalse, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmAcceptActionIfFalse}
              onChange={(e) => update('confirmAcceptActionIfFalse', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmAcceptActionIfFalse} className="mt-0.5" />
            <span className="leading-relaxed">
              {SINGLE_GIRL_CHILD_DECLARATION_POINTS.acceptActionIfFalse}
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
              {SINGLE_GIRL_CHILD_DECLARATION_POINTS.trueAndAgree}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};
