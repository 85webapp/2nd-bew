import React, { useRef } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  ALL_SUGGESTED_INDIAN_CITIES,
  findStateByCity,
  useW1Mode
} from '../w1Metadata';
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

export const FIRST_CHILD_BABY_BORN_OPTIONS = [
  'Yes, baby is born',
  'No, baby is not born'
] as const;

export const FIRST_CHILD_GENDER_OPTIONS = ['Male', 'Female', 'Other'] as const;

export const FIRST_CHILD_EARLIER_CHECK_OPTIONS = [
  'No, this is the very first child for both of us.',
  'Yes, there is a special situation.'
] as const;

export const FIRST_CHILD_DECLARATION_POINTS = {
  confirmFirstChild:
    'I confirm that this child is my first child (and the first child of my spouse / other parent, as applicable) under the rules and facts known to me.',
  noHiddenFactOrCheat:
    'I confirm I am not hiding any earlier child, past marriage, family fact, or important details to cheat anyone or get any false scheme, money, or legal benefits.',
  acceptActionIfFalse:
    'I accept that if any detail, birth fact, or claim I give is found false or a hidden fact, my benefit/claim can be cancelled or asked back, and I can face strict legal action and loss responsibility under the law.',
  trueAndAgree:
    'I confirm all the details I give are true to my knowledge, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface FirstChildAffidavitDetails {
  // 1. Other Parent(s) Details
  otherParents: OtherParentsDetails;

  // 2. Child and Birth Date
  childFullName: string;
  birthDateOrExpectedPeriod: string;
  babyBornStatus: '' | (typeof FIRST_CHILD_BABY_BORN_OPTIONS)[number];
  childGender: '' | (typeof FIRST_CHILD_GENDER_OPTIONS)[number];

  // 3. Hospital & Birth Place Details
  hospitalName: string;
  birthPlace: string;
  birthSlipNumber: string;

  // 4. Earlier Child or Family Check
  earlierChildStatus: '' | (typeof FIRST_CHILD_EARLIER_CHECK_OPTIONS)[number];
  earlierChildDetails: string;

  // 5. Purpose of Scheme/Office
  purposeExactReason: string;
  schemeOrOfficeName: string;

  // 6. Verification City
  verificationCity: string;
  verificationState: string;

  // 4 Mandatory Checkboxes
  confirmFirstChild: boolean;
  confirmNoHiddenFactOrCheat: boolean;
  confirmAcceptActionIfFalse: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_FIRST_CHILD_DETAILS: FirstChildAffidavitDetails = {
  otherParents: DEFAULT_OTHER_PARENTS_DETAILS,
  childFullName: '',
  birthDateOrExpectedPeriod: '',
  babyBornStatus: '',
  childGender: '',
  hospitalName: '',
  birthPlace: '',
  birthSlipNumber: '',
  earlierChildStatus: '',
  earlierChildDetails: '',
  purposeExactReason: '',
  schemeOrOfficeName: '',
  verificationCity: '',
  verificationState: 'Uttar Pradesh',
  confirmFirstChild: false,
  confirmNoHiddenFactOrCheat: false,
  confirmAcceptActionIfFalse: false,
  confirmTrueAndAgree: false
};

export function validateFirstChildPage4(
  details: FirstChildAffidavitDetails,
  deponentRelation: ParentDeponentRelation = 'Fathers'
): string | null {
  const parentErr = validateOtherParentsDetails(
    details.otherParents,
    deponentRelation,
    'child'
  );
  if (parentErr) {
    return parentErr;
  }
  if (!details.birthDateOrExpectedPeriod.trim()) {
    return 'Please enter the Birth Date or Expected Period of the first child.';
  }
  if (!details.babyBornStatus) {
    return 'Please select whether the baby has been born yet ("Yes, baby is born" or "No, baby is not born") under Gender of Child.';
  }
  if (
    details.babyBornStatus === FIRST_CHILD_BABY_BORN_OPTIONS[0] &&
    !details.childGender
  ) {
    return 'Please select Gender of Child (Male, Female, or Other).';
  }
  if (!details.hospitalName.trim()) {
    return 'Please enter the Hospital Name or planned delivery place.';
  }
  if (!details.birthPlace.trim()) {
    return 'Please enter the Place (City / Town) of the hospital or birth.';
  }
  if (!details.earlierChildStatus) {
    return 'Please select an option under Earlier Child or Family Check.';
  }
  if (
    details.earlierChildStatus === FIRST_CHILD_EARLIER_CHECK_OPTIONS[1] &&
    !details.earlierChildDetails.trim()
  ) {
    return 'Please write full details clearly under Earlier Child or Family Check.';
  }
  if (!details.purposeExactReason.trim()) {
    return 'Please write the exact reason under Purpose.';
  }
  if (!details.schemeOrOfficeName.trim()) {
    return 'Please enter the Scheme or Office Name.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter the City under Verification City.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select the State under Verification City.';
  }
  if (
    !details.confirmFirstChild ||
    !details.confirmNoHiddenFactOrCheat ||
    !details.confirmAcceptActionIfFalse ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 mandatory declaration checkboxes before continuing.';
  }
  return null;
}

interface FirstChildAffidavitPage4Props {
  value: FirstChildAffidavitDetails;
  onChange: (next: FirstChildAffidavitDetails) => void;
  deponentRelation: ParentDeponentRelation;
  deponentOtherRelation?: string;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const FirstChildAffidavitPage4: React.FC<FirstChildAffidavitPage4Props> = ({
  value,
  onChange,
  deponentRelation,
  deponentOtherRelation,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const hiddenBirthDateRef = useRef<HTMLInputElement>(null);

  const update = <K extends keyof FirstChildAffidavitDetails>(
    key: K,
    val: FirstChildAffidavitDetails[K]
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

  const openBirthCalendar = () => {
    if (readOnly || !hiddenBirthDateRef.current) return;
    if (typeof hiddenBirthDateRef.current.showPicker === 'function') {
      try {
        hiddenBirthDateRef.current.showPicker();
      } catch {
        hiddenBirthDateRef.current.click();
      }
    } else {
      hiddenBirthDateRef.current.click();
    }
  };

  const handleBirthCalendarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const iso = e.target.value; // YYYY-MM-DD
    if (!iso) return;
    const [yyyy, mm, dd] = iso.split('-');
    if (yyyy && mm && dd) {
      update('birthDateOrExpectedPeriod', `${dd}/${mm}/${yyyy}`);
    }
    e.target.value = '';
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Other Parent(s) Details */}
      <OtherParentsDetailsSection
        topicNumber={1}
        deponentRelation={deponentRelation}
        deponentOtherRelation={deponentOtherRelation}
        childLabel="Child"
        value={value.otherParents}
        onChange={(nextParents) => update('otherParents', nextParents)}
      />

      {/* 2. Child and Birth Date */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={2}
          title="Child and Birth Date"
          question="What are the details of the first child and the birth date or expected time?"
          required
        />

        <div className="space-y-3.5">
          {/* Child Full Name (Optional) */}
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-bold text-slate-800">
                Child Full Name
              </label>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </div>
            <p className="text-xs font-medium text-slate-600">
              Write child&apos;s full name if a name is already chosen
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.childFullName}
              onChange={(e) => update('childFullName', e.target.value)}
              placeholder={getPlaceholder('e.g. Aarav Kumar Sharma (leave blank if not named yet)')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {/* Birth Date or Expected Period (Required) */}
          <div>
            <div className="text-xs font-bold text-slate-800 mb-0.5">
              Birth Date or Expected Period <span className="text-red-500 font-bold">*</span>
            </div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Write a date of birth (DD/MM/YYYY) or expected month or year
            </label>
            <div className="relative flex items-center max-w-md">
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={value.birthDateOrExpectedPeriod}
                onChange={(e) => update('birthDateOrExpectedPeriod', e.target.value)}
                placeholder={getPlaceholder('e.g. 15/08/2026 or Expected March 2027')}
                className={`w-full bg-white border border-slate-300 rounded-xl pl-3.5 ${readOnly ? 'pr-3.5' : 'pr-11'} py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600`}
              />
              {!readOnly && (
                <>
                  <button
                    type="button"
                    onClick={openBirthCalendar}
                    title="Pick exact birth date from calendar"
                    aria-label="Pick birth date from calendar"
                    className="absolute right-2 p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <CalendarIcon className="w-4 h-4" />
                  </button>
                  <input
                    ref={hiddenBirthDateRef}
                    type="date"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={handleBirthCalendarPick}
                    className="absolute right-2 top-full opacity-0 pointer-events-none w-0 h-0 bg-white text-slate-900 [color-scheme:light]"
                  />
                </>
              )}
            </div>
            {!readOnly && (
              <p className="text-[11px] font-medium text-slate-500 mt-1">
                Use the calendar icon for an exact birth date, or type expected month and year if not born yet.
              </p>
            )}
          </div>

          {/* Gender of Child (Mandatory: Born check -> Male/Female/Other) */}
          <div className="rounded-xl bg-slate-50/90 border border-slate-200 p-3.5 space-y-2.5">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Gender of Child <span className="text-red-500 font-bold">*</span>
              </div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                Has the baby been born yet, or not?
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FIRST_CHILD_BABY_BORN_OPTIONS.map((option) => {
                const isSelected = value.babyBornStatus === option;
                return (
                  <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                    <input
                      type="radio"
                      name="firstChildBabyBornStatus"
                      disabled={readOnly}
                      checked={isSelected}
                      onChange={() => {
                        if (readOnly) return;
                        onChange({
                          ...value,
                          babyBornStatus: option,
                          childGender:
                            option === FIRST_CHILD_BABY_BORN_OPTIONS[1]
                              ? ''
                              : value.childGender
                        });
                      }}
                      className="sr-only"
                    />
                    <CircleIndicator checked={isSelected} />
                    <span>{option}</span>
                  </label>
                );
              })}
            </div>

            {value.babyBornStatus === FIRST_CHILD_BABY_BORN_OPTIONS[0] && (
              <div className="pt-1 space-y-2 animate-fadeIn">
                <label className="block text-xs font-bold text-slate-700">
                  Select Gender <span className="text-red-500 font-bold">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {FIRST_CHILD_GENDER_OPTIONS.map((genderOption) => {
                    const isSelected = value.childGender === genderOption;
                    return (
                      <label key={genderOption} className={optionCardClass(isSelected, cardExtra)}>
                        <input
                          type="radio"
                          name="firstChildGender"
                          disabled={readOnly}
                          checked={isSelected}
                          onChange={() => update('childGender', genderOption)}
                          className="sr-only"
                        />
                        <CircleIndicator checked={isSelected} />
                        <span>{genderOption}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Hospital & Birth Place Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={3}
          title="Hospital & Birth Place Details"
          question="Where was the child born or where is the delivery planned?"
          required
        />

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-0.5">
              Hospital Name <span className="text-red-500 font-bold">*</span>
            </label>
            <p className="text-xs font-medium text-slate-600 mb-1">
              Write the hospital, maternity home, clinic name, or birth place
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.hospitalName}
              onChange={(e) => update('hospitalName', e.target.value)}
              placeholder={getPlaceholder('e.g. Apollo Cradle Hospital / District Government Hospital')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-0.5">
              Place <span className="text-red-500 font-bold">*</span>
            </label>
            <p className="text-xs font-medium text-slate-600 mb-1">
              Write the city, town, or area where the hospital or birth place is located
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.birthPlace}
              onChange={(e) => update('birthPlace', e.target.value)}
              placeholder={getPlaceholder('e.g. Sector 18, Noida, Uttar Pradesh')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-xs font-bold text-slate-800">
                Birth Slip Number
              </label>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </div>
            <p className="text-xs font-medium text-slate-600">
              Write birth slip, discharge summary, or hospital record number if available
            </p>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.birthSlipNumber}
              onChange={(e) => update('birthSlipNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. BSR-2026-00412 (Optional)')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
      </div>

      {/* 4. Earlier Child or Family Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={4}
          title="Earlier Child or Family Check"
          question="Do you or your spouse have any earlier child from this marriage or any past marriage or any adoption/family record related to this?"
          required
        />

        <div className="grid grid-cols-1 gap-2.5">
          {FIRST_CHILD_EARLIER_CHECK_OPTIONS.map((option, idx) => {
            const isSelected = value.earlierChildStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="firstChildEarlierStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('earlierChildStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} className="mt-0.5 shrink-0" />
                <div>
                  <span className="block">{option}</span>
                  {idx === 1 && (
                    <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
                      (Like past marriage, adoption, or rules/regulation).
                    </span>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        {value.earlierChildStatus === FIRST_CHILD_EARLIER_CHECK_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.earlierChildDetails}
              onChange={(e) => update('earlierChildDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any earlier child, past marriage, adoption record, or specific rule/regulation details...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 5. Purpose of Scheme/Office */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={5}
          title="Purpose of Scheme/Office"
          question="Why are you making this affidavit and which scheme, office, hospital, or department will get it?"
          required
        />

        <div className="space-y-3">
          <div>
            <div className="text-xs font-bold text-slate-800 mb-0.5">
              Purpose <span className="text-red-500 font-bold">*</span>
            </div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Write exact reason
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.purposeExactReason}
              onChange={(e) => update('purposeExactReason', e.target.value)}
              placeholder={getPlaceholder('e.g. Confirming first child status for government maternity benefit / school admission / birth record verification')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-800 mb-0.5">
              Scheme or Office Name <span className="text-red-500 font-bold">*</span>
            </div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Name of the government scheme, benefit, hospital, or department
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.schemeOrOfficeName}
              onChange={(e) => update('schemeOrOfficeName', e.target.value)}
              placeholder={getPlaceholder('e.g. Pradhan Mantri Matru Vandana Yojana (PMMVY) / Kendriya Vidyalaya / Municipal Health Office')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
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
              list="first-child-indian-cities"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.verificationCity}
              onChange={(e) => handleCityChange(e.target.value)}
              placeholder={getPlaceholder('Enter City / Place')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <datalist id="first-child-indian-cities">
              {ALL_SUGGESTED_INDIAN_CITIES.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              States <span className="text-red-500 font-bold">*</span>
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
          <label className={optionCardClass(value.confirmFirstChild, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmFirstChild}
              onChange={(e) => update('confirmFirstChild', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmFirstChild} className="mt-0.5" />
            <span className="leading-relaxed">
              {FIRST_CHILD_DECLARATION_POINTS.confirmFirstChild}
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
              {FIRST_CHILD_DECLARATION_POINTS.noHiddenFactOrCheat}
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
              {FIRST_CHILD_DECLARATION_POINTS.acceptActionIfFalse}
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
              {FIRST_CHILD_DECLARATION_POINTS.trueAndAgree}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};
