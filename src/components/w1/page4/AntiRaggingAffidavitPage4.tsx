import React from 'react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { AutoExpandTextarea } from '../AutoExpandTextarea';
import { SmartDatePicker } from '../DateOfBirthPicker';
import { INDIAN_28_STATES, INDIAN_8_UTS } from '../AddressFieldGroup';
import {
  CircleIndicator,
  optionCardClass,
  TOPIC_DIVIDER_CLASS
} from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export const ANTI_RAGGING_STAY_OPTIONS = [
  'Day Scholar / Living with Family',
  'College Hostel',
  'PG / Rent Room / Outside Stay'
] as const;

export const ANTI_RAGGING_PAST_CONDUCT_OPTIONS = [
  'No, never.',
  'Yes, there was a past warning/case/action.'
] as const;

export const ANTI_RAGGING_DECLARATION_POINTS = {
  noRaggingPromise:
    'I promise that I (or the student) will not do, help, push, or take part in any kind of ragging (physical, verbal, mental, teasing, bullying, or online/social media) inside or outside the college or hostel.',
  knowRulesAndPunishment:
    'I know what ragging means and I know the strict college rules/UGC/authority rules or punishment for ragging.',
  agreeStrictAction:
    'I agree that if ragging happens or if any details I give are found false, the college or authority can give strict punishment like fine, suspension, restriction, or removal, and police/legal action can also be taken.',
  followAndReport:
    'I will follow all anti-ragging instructions and report any ragging I see or face to the college/authority without delay.',
  trueAndAgree:
    'I confirm all the details I give are true, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface AntiRaggingAffidavitDetails {
  // 1. College and Course Details
  collegeUniversityName: string;
  courseName: string;
  classOrYear: string;
  session: string;
  rollNumber: string;
  admissionOrApplicationNumber: string;
  admissionDate: string;

  // 2. Hostel and Stay Details
  stayType: '' | (typeof ANTI_RAGGING_STAY_OPTIONS)[number];
  hostelName: string;
  hostelRoomDetails: string;
  pgStayAddress: string;
  pgStayArea: string;

  // 3. Past Conduct and Case Check
  pastConductStatus: '' | (typeof ANTI_RAGGING_PAST_CONDUCT_OPTIONS)[number];
  pastConductDetails: string;

  // 4. Verification City
  verificationState: string;
  verificationCity: string;

  // 5. Mandatory Declarations (5 checkboxes)
  confirmNoRaggingPromise: boolean;
  confirmKnowRulesAndPunishment: boolean;
  confirmAgreeStrictAction: boolean;
  confirmFollowAndReport: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_ANTI_RAGGING_DETAILS: AntiRaggingAffidavitDetails = {
  collegeUniversityName: '',
  courseName: '',
  classOrYear: '',
  session: '',
  rollNumber: '',
  admissionOrApplicationNumber: '',
  admissionDate: '',
  stayType: '',
  hostelName: '',
  hostelRoomDetails: '',
  pgStayAddress: '',
  pgStayArea: '',
  pastConductStatus: '',
  pastConductDetails: '',
  verificationState: 'Uttar Pradesh',
  verificationCity: '',
  confirmNoRaggingPromise: false,
  confirmKnowRulesAndPunishment: false,
  confirmAgreeStrictAction: false,
  confirmFollowAndReport: false,
  confirmTrueAndAgree: false
};

export function validateAntiRaggingPage4(details: AntiRaggingAffidavitDetails): string | null {
  if (!details.collegeUniversityName.trim()) {
    return 'Please enter College / University / Institute Name.';
  }
  if (!details.courseName.trim()) {
    return 'Please enter Course Name.';
  }
  if (!details.classOrYear.trim()) {
    return 'Please enter Class / Year.';
  }
  if (!details.session.trim()) {
    return 'Please enter Session.';
  }
  if (!details.stayType) {
    return 'Please select an option under Hostel and Stay Details.';
  }
  if (!details.pastConductStatus) {
    return 'Please select an option under Past Conduct and Case Check.';
  }
  if (
    details.pastConductStatus === ANTI_RAGGING_PAST_CONDUCT_OPTIONS[1] &&
    !details.pastConductDetails.trim()
  ) {
    return 'Please write full details clearly under Past Conduct and Case Check.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select State under Verification City.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification City.';
  }
  if (
    !details.confirmNoRaggingPromise ||
    !details.confirmKnowRulesAndPunishment ||
    !details.confirmAgreeStrictAction ||
    !details.confirmFollowAndReport ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 5 anti-ragging declaration checkboxes before continuing.';
  }
  return null;
}

interface AntiRaggingAffidavitPage4Props {
  value: AntiRaggingAffidavitDetails;
  onChange: (next: AntiRaggingAffidavitDetails) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const AntiRaggingAffidavitPage4: React.FC<AntiRaggingAffidavitPage4Props> = ({
  value,
  onChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof AntiRaggingAffidavitDetails>(
    key: K,
    val: AntiRaggingAffidavitDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. College and Course Details */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="College and Course Details"
          question="Which college, course, and session is this affidavit for?"
          required
        />

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            College / University / Institute Name <span className="text-red-500 font-bold">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.collegeUniversityName}
            onChange={(e) => update('collegeUniversityName', e.target.value)}
            placeholder={getPlaceholder('Write full name of college, university, or institute...')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Course Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.courseName}
              onChange={(e) => update('courseName', e.target.value)}
              placeholder={getPlaceholder('e.g. B.Tech CSE / B.Com / MBBS')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Class / Year <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.classOrYear}
              onChange={(e) => update('classOrYear', e.target.value)}
              placeholder={getPlaceholder('e.g. 1st Year / Sem 1')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Session <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.session}
              onChange={(e) => update('session', e.target.value)}
              placeholder={getPlaceholder('e.g. 2026-27')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Roll Number, Admission / Application Number, Admission Date (Optional) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-700">
                Roll Number
              </label>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                Optional
              </span>
            </div>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.rollNumber}
              onChange={(e) => update('rollNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. 26CSE0145')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-slate-700">
                Admission / Application No.
              </label>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                Optional
              </span>
            </div>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.admissionOrApplicationNumber}
              onChange={(e) => update('admissionOrApplicationNumber', e.target.value)}
              placeholder={getPlaceholder('e.g. ADM-2026-8841')}
              className="w-full bg-white border border-emerald-200 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3">
            <SmartDatePicker
              label="Admission Date"
              value={value.admissionDate}
              onChange={(val) => update('admissionDate', val)}
              optionalLabel
              compact
              placeholder="DD/MM/YYYY"
              helperText=""
            />
          </div>
        </div>
      </div>

      {/* 2. Hostel and Stay Details */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={2}
          title="Hostel and Stay Details"
          question="Will the student stay in a college hostel, PG / rented room, or at home?"
          required
        />

        <div className="grid grid-cols-1 gap-2.5">
          {/* Top option: Day Scholar / Living with Family (nothing opens below) */}
          <label className={optionCardClass(value.stayType === ANTI_RAGGING_STAY_OPTIONS[0], cardExtra)}>
            <input
              type="radio"
              name="antiRaggingStayType"
              disabled={readOnly}
              checked={value.stayType === ANTI_RAGGING_STAY_OPTIONS[0]}
              onChange={() => update('stayType', ANTI_RAGGING_STAY_OPTIONS[0])}
              className="sr-only"
            />
            <CircleIndicator checked={value.stayType === ANTI_RAGGING_STAY_OPTIONS[0]} />
            <span>{ANTI_RAGGING_STAY_OPTIONS[0]}</span>
          </label>

          {/* Second option: College Hostel */}
          <div className="space-y-2">
            <label className={optionCardClass(value.stayType === ANTI_RAGGING_STAY_OPTIONS[1], cardExtra)}>
              <input
                type="radio"
                name="antiRaggingStayType"
                disabled={readOnly}
                checked={value.stayType === ANTI_RAGGING_STAY_OPTIONS[1]}
                onChange={() => update('stayType', ANTI_RAGGING_STAY_OPTIONS[1])}
                className="sr-only"
              />
              <CircleIndicator checked={value.stayType === ANTI_RAGGING_STAY_OPTIONS[1]} />
              <span>{ANTI_RAGGING_STAY_OPTIONS[1]}</span>
            </label>

            {value.stayType === ANTI_RAGGING_STAY_OPTIONS[1] && (
              <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Hostel Name
                    </label>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                      Optional
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.hostelName}
                    onChange={(e) => update('hostelName', e.target.value)}
                    placeholder={getPlaceholder('e.g. Ramanujan Boys Hostel / Block B')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Room Details / Room No.
                    </label>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                      Optional
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.hostelRoomDetails}
                    onChange={(e) => update('hostelRoomDetails', e.target.value)}
                    placeholder={getPlaceholder('e.g. Room 204, 2nd Floor')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Third option: PG / Rent Room / Outside Stay */}
          <div className="space-y-2">
            <label className={optionCardClass(value.stayType === ANTI_RAGGING_STAY_OPTIONS[2], cardExtra)}>
              <input
                type="radio"
                name="antiRaggingStayType"
                disabled={readOnly}
                checked={value.stayType === ANTI_RAGGING_STAY_OPTIONS[2]}
                onChange={() => update('stayType', ANTI_RAGGING_STAY_OPTIONS[2])}
                className="sr-only"
              />
              <CircleIndicator checked={value.stayType === ANTI_RAGGING_STAY_OPTIONS[2]} />
              <span>{ANTI_RAGGING_STAY_OPTIONS[2]}</span>
            </label>

            {value.stayType === ANTI_RAGGING_STAY_OPTIONS[2] && (
              <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fadeIn">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Stay Address
                    </label>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                      Optional
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.pgStayAddress}
                    onChange={(e) => update('pgStayAddress', e.target.value)}
                    placeholder={getPlaceholder('e.g. House 42, Student Enclave PG')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Area / Locality
                    </label>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[10px] font-semibold">
                      Optional
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.pgStayArea}
                    onChange={(e) => update('pgStayArea', e.target.value)}
                    placeholder={getPlaceholder('e.g. Knowledge Park 2, Greater Noida')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Past Conduct and Case Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Past Conduct and Case Check"
          question="Has the student ever faced any ragging complaint, college punishment/suspension, or police/court case?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ANTI_RAGGING_PAST_CONDUCT_OPTIONS.map((option) => {
            const isSelected = value.pastConductStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="antiRaggingPastConduct"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('pastConductStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.pastConductStatus === ANTI_RAGGING_PAST_CONDUCT_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.pastConductDetails}
              onChange={(e) => update('pastConductDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any past warning, disciplinary action, or case details and current status...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 4. Verification City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={4}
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

      {/* 5. Anti-Ragging Declarations */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Anti-Ragging Undertakings &amp; Declarations <span className="text-red-500 font-bold">*</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium shrink-0">
            All 5 required
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className={optionCardClass(value.confirmNoRaggingPromise, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoRaggingPromise}
              onChange={(e) => update('confirmNoRaggingPromise', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoRaggingPromise} className="mt-0.5" />
            <span className="leading-relaxed">{ANTI_RAGGING_DECLARATION_POINTS.noRaggingPromise}</span>
          </label>

          <label className={optionCardClass(value.confirmKnowRulesAndPunishment, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmKnowRulesAndPunishment}
              onChange={(e) => update('confirmKnowRulesAndPunishment', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmKnowRulesAndPunishment} className="mt-0.5" />
            <span className="leading-relaxed">{ANTI_RAGGING_DECLARATION_POINTS.knowRulesAndPunishment}</span>
          </label>

          <label className={optionCardClass(value.confirmAgreeStrictAction, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmAgreeStrictAction}
              onChange={(e) => update('confirmAgreeStrictAction', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmAgreeStrictAction} className="mt-0.5" />
            <span className="leading-relaxed">{ANTI_RAGGING_DECLARATION_POINTS.agreeStrictAction}</span>
          </label>

          <label className={optionCardClass(value.confirmFollowAndReport, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmFollowAndReport}
              onChange={(e) => update('confirmFollowAndReport', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmFollowAndReport} className="mt-0.5" />
            <span className="leading-relaxed">{ANTI_RAGGING_DECLARATION_POINTS.followAndReport}</span>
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
            <span className="leading-relaxed">{ANTI_RAGGING_DECLARATION_POINTS.trueAndAgree}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
