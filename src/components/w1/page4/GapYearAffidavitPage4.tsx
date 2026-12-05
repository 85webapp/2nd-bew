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

export const GAP_YEAR_REASON_OPTIONS = [
  'Preparing for exam or entrance test',
  'Family or money problem',
  'Health / personal or moving to another place',
  'Work, internship, learning a skill, or other reason'
] as const;

export const GAP_YEAR_PAST_CASE_OPTIONS = [
  'No, nothing like that.',
  'Yes, there was a case/ban or issue.'
] as const;

export const GAP_YEAR_DECLARATION_POINTS = {
  noConflictingCourse:
    'I confirm that during this gap period, I did not study in any conflicting regular/full-time course or break any admission or college rules.',
  genuineGapNoCheat:
    'I confirm that this gap is genuine, not made to cheat anyone, fake record, or get any unfair admission, job, scholarship, or legal benefits.',
  noHiddenFactConsequences:
    'I confirm I have not hidden any important fact, and if any details I give is found false or fake, my admission/application can be cancelled and action can be taken against me under the rules and law.',
  trueAndAgree:
    'I confirm all the details I gave are true to my knowledge, nothing important is hidden, and I sign and agree to these terms.'
} as const;

export interface GapYearAffidavitDetails {
  // 1. Gap Period
  gapStartDate: string;
  gapEndDate: string;

  // 2. Last Education or Work Before Gap
  lastEducationOrWork: string;
  lastEducationOrWorkPlace: string;

  // 3. Reason for Gap
  reasonForGap: '' | (typeof GAP_YEAR_REASON_OPTIONS)[number];
  reasonClearDetail: string;

  // 4. Activities During Gap
  activitiesDuringGap: string;
  hasProofAvailable: boolean;
  proofDocumentName: string;
  proofFullExplanation: string;

  // 5. College, Job, and Purpose
  collegeJobAndPurpose: string;

  // 6. Any Ban or Past Case Check
  pastCaseOrBanStatus: '' | (typeof GAP_YEAR_PAST_CASE_OPTIONS)[number];
  pastCaseOrBanDetails: string;

  // 7. Verification City
  verificationState: string;
  verificationCity: string;

  // 4 Mandatory Checkboxes
  confirmNoConflictingCourse: boolean;
  confirmGenuineGapNoCheat: boolean;
  confirmNoHiddenFactConsequences: boolean;
  confirmTrueAndAgree: boolean;
}

export const DEFAULT_GAP_YEAR_DETAILS: GapYearAffidavitDetails = {
  gapStartDate: '',
  gapEndDate: '',
  lastEducationOrWork: '',
  lastEducationOrWorkPlace: '',
  reasonForGap: '',
  reasonClearDetail: '',
  activitiesDuringGap: '',
  hasProofAvailable: false,
  proofDocumentName: '',
  proofFullExplanation: '',
  collegeJobAndPurpose: '',
  pastCaseOrBanStatus: '',
  pastCaseOrBanDetails: '',
  verificationState: 'Uttar Pradesh',
  verificationCity: '',
  confirmNoConflictingCourse: false,
  confirmGenuineGapNoCheat: false,
  confirmNoHiddenFactConsequences: false,
  confirmTrueAndAgree: false
};

function parseDdMmYyyyTimestamp(val: string): number | null {
  if (!isValidDdMmYyyyDate(val)) return null;
  const [dd, mm, yyyy] = val.trim().split('/').map(Number);
  return new Date(yyyy, mm - 1, dd).getTime();
}

export function validateGapYearPage4(details: GapYearAffidavitDetails): string | null {
  if (!isValidDdMmYyyyDate(details.gapStartDate)) {
    return 'Please enter or select a valid Gap Start Date (DD/MM/YYYY).';
  }
  if (!isValidDdMmYyyyDate(details.gapEndDate)) {
    return 'Please enter or select a valid Gap End Date (DD/MM/YYYY).';
  }
  const startTs = parseDdMmYyyyTimestamp(details.gapStartDate);
  const endTs = parseDdMmYyyyTimestamp(details.gapEndDate);
  if (startTs !== null && endTs !== null && endTs < startTs) {
    return 'Gap End Date cannot be earlier than Gap Start Date.';
  }
  if (!details.lastEducationOrWork.trim()) {
    return 'Please enter your last course / class / job, school / college / company name, or end year.';
  }
  if (!details.lastEducationOrWorkPlace.trim()) {
    return 'Please enter the Place for your last education or work before the gap.';
  }
  if (!details.reasonForGap) {
    return 'Please select a main reason under Reason for Gap.';
  }
  if (
    details.reasonForGap === GAP_YEAR_REASON_OPTIONS[3] &&
    !details.reasonClearDetail.trim()
  ) {
    return 'Please write the clear reason under Reason for Gap.';
  }
  if (!details.activitiesDuringGap.trim()) {
    return 'Please describe what you did during the gap period.';
  }
  if (details.hasProofAvailable) {
    if (!details.proofDocumentName.trim()) {
      return 'Please enter the document / proof name or untick the optional proof box.';
    }
    if (!details.proofFullExplanation.trim()) {
      return 'Please write the full explanation of the proof / document or untick the optional proof box.';
    }
  }
  if (!details.collegeJobAndPurpose.trim()) {
    return 'Please enter College / University / Employer Name and why you are submitting this affidavit.';
  }
  if (!details.pastCaseOrBanStatus) {
    return 'Please select an option under Any Ban or Past Case Check.';
  }
  if (
    details.pastCaseOrBanStatus === GAP_YEAR_PAST_CASE_OPTIONS[1] &&
    !details.pastCaseOrBanDetails.trim()
  ) {
    return 'Please write full details clearly under Any Ban or Past Case Check.';
  }
  if (!details.verificationState.trim()) {
    return 'Please select State under Verification City.';
  }
  if (!details.verificationCity.trim()) {
    return 'Please enter City / Place under Verification City.';
  }
  if (
    !details.confirmNoConflictingCourse ||
    !details.confirmGenuineGapNoCheat ||
    !details.confirmNoHiddenFactConsequences ||
    !details.confirmTrueAndAgree
  ) {
    return 'Please tick all 4 mandatory declaration checkboxes before continuing.';
  }
  return null;
}

interface GapYearAffidavitPage4Props {
  value: GapYearAffidavitDetails;
  onChange: (next: GapYearAffidavitDetails) => void;
  onVerificationStateManualEdit?: () => void;
  onVerificationCityManualEdit?: () => void;
}

export const GapYearAffidavitPage4: React.FC<GapYearAffidavitPage4Props> = ({
  value,
  onChange,
  onVerificationStateManualEdit,
  onVerificationCityManualEdit
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const update = <K extends keyof GapYearAffidavitDetails>(
    key: K,
    val: GapYearAffidavitDetails[K]
  ) => {
    if (readOnly) return;
    onChange({ ...value, [key]: val });
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6">
      {/* 1. Gap Period */}
      <div className="space-y-3.5">
        <TopicHeader
          number={1}
          title="Gap Period"
          question="When did your gap start? And when did it end?"
          required
        />

        <div className="space-y-3 max-w-md">
          <div>
            <div className="text-xs font-bold text-slate-800 mb-1">
              Gap Start Date / Period <span className="text-red-500 font-bold">*</span>
            </div>
            <SmartDatePicker
              label="Write start date"
              value={value.gapStartDate}
              onChange={(val) => update('gapStartDate', val)}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-800 mb-1">
              Gap End Date / Period <span className="text-red-500 font-bold">*</span>
            </div>
            <SmartDatePicker
              label="Write end date"
              value={value.gapEndDate}
              onChange={(val) => update('gapEndDate', val)}
              required
              compact
              placeholder="DD/MM/YYYY"
            />
          </div>
        </div>
      </div>

      {/* 2. Last Education or Work Before Gap */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={2}
          title="Last Education or Work Before Gap"
          question="What was your last year, last class/course, degree, or job before the gap started?"
          required
        />

        <div className="space-y-3">
          <div>
            <div className="text-xs font-bold text-slate-800 mb-1">
              Last course, class, or job and place <span className="text-red-500 font-bold">*</span>
            </div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Write last course / class / job, school / college / company name, or end year
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.lastEducationOrWork}
              onChange={(e) => update('lastEducationOrWork', e.target.value)}
              placeholder={getPlaceholder('e.g. Class 12 (PCM), Delhi Public School, Passed in 2024')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Place <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.lastEducationOrWorkPlace}
              onChange={(e) => update('lastEducationOrWorkPlace', e.target.value)}
              placeholder={getPlaceholder('e.g. Lucknow, Uttar Pradesh')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 3. Reason for Gap */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={3}
          title="Reason for Gap"
          question="What was the main reason for this gap?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {GAP_YEAR_REASON_OPTIONS.map((option) => {
            const isSelected = value.reasonForGap === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="gapYearReason"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('reasonForGap', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.reasonForGap === GAP_YEAR_REASON_OPTIONS[3] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write the clear reason <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.reasonClearDetail}
              onChange={(e) => update('reasonClearDetail', e.target.value)}
              placeholder={getPlaceholder('Write clearly about your work, internship, skill course, or other reason...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 4. Activities During Gap */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3.5`}>
        <TopicHeader
          number={4}
          title="Activities During Gap"
          question="What did you do during the gap period?"
          required
        />

        <div>
          <div className="text-xs font-bold text-slate-800 mb-1">
            What you did during gap <span className="text-red-500 font-bold">*</span>
          </div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Write clearly what you did (study, exam preparation, work, health recovery, or other activities)
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.activitiesDuringGap}
            onChange={(e) => update('activitiesDuringGap', e.target.value)}
            placeholder={getPlaceholder('e.g. Prepared full-time for JEE / NEET entrance examinations from home and coaching...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Optional Subquestion: Any proof or document available */}
        <div className={SUBQUESTION_DIVIDER_CLASS}>
          <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/80 p-3.5 space-y-3">
            <label className={`flex items-center justify-between gap-2 ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}>
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={value.hasProofAvailable}
                  onChange={(e) => update('hasProofAvailable', e.target.checked)}
                  className="sr-only"
                />
                <CircleIndicator checked={value.hasProofAvailable} />
                <span className="text-xs sm:text-sm font-bold text-slate-900">
                  Any proof or document available
                </span>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 text-[11px] font-semibold">
                Optional
              </span>
            </label>

            {value.hasProofAvailable && (
              <div className="space-y-3 pt-1 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Document / Proof Name <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.proofDocumentName}
                    onChange={(e) => update('proofDocumentName', e.target.value)}
                    placeholder={getPlaceholder('e.g. Coaching Fee Receipt / Admit Card / Medical Certificate / Experience Letter')}
                    className="w-full bg-white border border-emerald-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Explanation <span className="text-red-500 font-bold">*</span>
                  </label>
                  <AutoExpandTextarea
                    minRows={2}
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={value.proofFullExplanation}
                    onChange={(e) => update('proofFullExplanation', e.target.value)}
                    placeholder={getPlaceholder('Explain clearly the details of your proof/document (issuing authority, date, reference number, and what it shows)...')}
                    className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. College, Job, and Purpose */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={5}
          title="College, Job, and Purpose"
          question="Which college, course, company, or office is this gap affidavit for?"
          required
        />

        <div>
          <div className="text-xs font-bold text-slate-800 mb-1">
            College, company, and purpose <span className="text-red-500 font-bold">*</span>
          </div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Write college / university / employer name and why you are submitting it
          </label>
          <AutoExpandTextarea
            minRows={2}
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={value.collegeJobAndPurpose}
            onChange={(e) => update('collegeJobAndPurpose', e.target.value)}
            placeholder={getPlaceholder('e.g. For B.Tech admission verification at Dr. A.P.J. Abdul Kalam Technical University (AKTU) / Onboarding at TCS...')}
            className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 6. Any Ban or Past Case Check */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={6}
          title="Any Ban or Past Case Check"
          question="Were you ever suspended, restricted, banned from admission/exam, or involved in any police/court case during or before this gap?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {GAP_YEAR_PAST_CASE_OPTIONS.map((option) => {
            const isSelected = value.pastCaseOrBanStatus === option;
            return (
              <label key={option} className={optionCardClass(isSelected, cardExtra)}>
                <input
                  type="radio"
                  name="gapYearPastCaseStatus"
                  disabled={readOnly}
                  checked={isSelected}
                  onChange={() => update('pastCaseOrBanStatus', option)}
                  className="sr-only"
                />
                <CircleIndicator checked={isSelected} />
                <span>{option}</span>
              </label>
            );
          })}
        </div>

        {value.pastCaseOrBanStatus === GAP_YEAR_PAST_CASE_OPTIONS[1] && (
          <div className="pt-1 animate-fadeIn">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Write full details clearly <span className="text-red-500 font-bold">*</span>
            </label>
            <AutoExpandTextarea
              minRows={2}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={value.pastCaseOrBanDetails}
              onChange={(e) => update('pastCaseOrBanDetails', e.target.value)}
              placeholder={getPlaceholder('Explain clearly any suspension, restriction, ban, or police/court case and its current status...')}
              className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* 7. Verification City */}
      <div className={`${TOPIC_DIVIDER_CLASS} space-y-3`}>
        <TopicHeader
          number={7}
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

      {/* 8. Declarations */}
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
          <label className={optionCardClass(value.confirmNoConflictingCourse, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoConflictingCourse}
              onChange={(e) => update('confirmNoConflictingCourse', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoConflictingCourse} className="mt-0.5" />
            <span className="leading-relaxed">{GAP_YEAR_DECLARATION_POINTS.noConflictingCourse}</span>
          </label>

          <label className={optionCardClass(value.confirmGenuineGapNoCheat, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmGenuineGapNoCheat}
              onChange={(e) => update('confirmGenuineGapNoCheat', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmGenuineGapNoCheat} className="mt-0.5" />
            <span className="leading-relaxed">{GAP_YEAR_DECLARATION_POINTS.genuineGapNoCheat}</span>
          </label>

          <label className={optionCardClass(value.confirmNoHiddenFactConsequences, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.confirmNoHiddenFactConsequences}
              onChange={(e) => update('confirmNoHiddenFactConsequences', e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={value.confirmNoHiddenFactConsequences} className="mt-0.5" />
            <span className="leading-relaxed">{GAP_YEAR_DECLARATION_POINTS.noHiddenFactConsequences}</span>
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
            <span className="leading-relaxed">{GAP_YEAR_DECLARATION_POINTS.trueAndAgree}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
