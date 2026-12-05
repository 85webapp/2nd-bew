import React from 'react';
import { ShieldCheck, UserCheck, Users } from 'lucide-react';
import { TopicHeader } from '../TopicHeader';
import { WhiteSelect } from '../WhiteSelect';
import { DateOfBirthPicker, parseDobOrAgeYears } from '../DateOfBirthPicker';
import { AddressData, AddressFieldGroup } from '../AddressFieldGroup';
import { CircleIndicator, optionCardClass, TOPIC_DIVIDER_CLASS } from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export type AntiRaggingMakerRole = '' | 'As a student' | 'As a parent or guardian';
export type AntiRaggingParentRelation = '' | 'Fathers' | 'Mothers' | 'Guardian';

export interface AntiRaggingParentGuardianForm {
  relation: AntiRaggingParentRelation;
  customRelation: string;
  name: string;
  dobOrAge: string;
  phone: string;
  email: string;
  sameAddressAsStudent: boolean;
  address: string;
}

export interface AntiRaggingRoleDetails {
  makerRole: AntiRaggingMakerRole;
  parentGuardian: AntiRaggingParentGuardianForm;
  minorGuardianDeclared: boolean;
}

export const ANTI_RAGGING_MINOR_DECLARE_TEXT =
  'I am signing and executing this affidavit as the lawful guardian of this minor.';

export const DEFAULT_ANTI_RAGGING_ROLE_DETAILS: AntiRaggingRoleDetails = {
  makerRole: '',
  parentGuardian: {
    relation: '',
    customRelation: '',
    name: '',
    dobOrAge: '',
    phone: '',
    email: '',
    sameAddressAsStudent: false,
    address: ''
  },
  minorGuardianDeclared: false
};

export function validateAntiRaggingRolePage(
  details: AntiRaggingRoleDetails,
  isMinorStudent: boolean
): string | null {
  if (!details.makerRole) {
    return 'Please select whether you are making this affidavit as a student or as a parent or guardian.';
  }

  if (details.makerRole === 'As a student') {
    return null;
  }

  const pg = details.parentGuardian;
  if (!pg.relation) {
    return 'Please select Parents / Relationship (Fathers, Mothers, or Guardian).';
  }
  if (pg.relation === 'Guardian' && !pg.customRelation.trim()) {
    return 'Please specify the guardian relationship with the student.';
  }

  const label =
    pg.relation === 'Fathers'
      ? "Father's"
      : pg.relation === 'Mothers'
      ? "Mother's"
      : "Guardian's";

  if (!pg.name.trim()) {
    return `Please enter ${label} full name.`;
  }

  const age = parseDobOrAgeYears(pg.dobOrAge);
  if (age === null) {
    return `Please enter a valid ${label} Date of Birth (DD/MM/YYYY) or Age in Years.`;
  }
  if (age < 18) {
    return `${label} age must be 18 years or above.`;
  }

  if (pg.phone.replace(/\D/g, '').length !== 10) {
    return `Please enter a valid 10-digit ${label} phone number.`;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(pg.email.trim())) {
    return `Please enter a valid ${label} email address.`;
  }

  if (!pg.address.trim()) {
    return `Please enter ${label} residential address.`;
  }

  if (isMinorStudent && !details.minorGuardianDeclared) {
    return 'Please tick the minor guardian declaration box before continuing.';
  }

  return null;
}

interface AntiRaggingRolePageProps {
  value: AntiRaggingRoleDetails;
  onChange: (next: AntiRaggingRoleDetails) => void;
  studentAddressDetails: AddressData | null;
  studentFullAddress: string;
  isMinorStudent: boolean;
}

export const AntiRaggingRolePage: React.FC<AntiRaggingRolePageProps> = ({
  value,
  onChange,
  studentAddressDetails,
  studentFullAddress,
  isMinorStudent
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();
  const pg = value.parentGuardian;

  const updateParentField = <K extends keyof AntiRaggingParentGuardianForm>(
    key: K,
    val: AntiRaggingParentGuardianForm[K]
  ) => {
    if (readOnly) return;
    onChange({
      ...value,
      parentGuardian: {
        ...pg,
        [key]: val
      }
    });
  };

  const handleToggleSameAddress = (checked: boolean) => {
    if (readOnly) return;
    onChange({
      ...value,
      parentGuardian: {
        ...pg,
        sameAddressAsStudent: checked,
        address: checked ? studentFullAddress : pg.address
      }
    });
  };

  const isFather = pg.relation === 'Fathers';
  const isMother = pg.relation === 'Mothers';
  const personLabel = isFather ? "Father's" : isMother ? "Mother's" : "Guardian's";
  const enterNameLabel = isFather
    ? "Enter your father's name"
    : isMother
    ? "Enter your mother's name"
    : "Enter guardian's name";

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Card */}
      <div className="-mt-1 bg-slate-50 text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-2xs border border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-base border border-indigo-200">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
              Affidavit Role &amp; Parent / Guardian Details
            </h3>
            <p className="text-xs text-slate-600 font-medium">
              Mandatory selection before proceeding to college &amp; anti-ragging terms
            </p>
          </div>
        </div>
      </div>

      {/* Topic 1: Who is making this affidavit? */}
      <div className="space-y-3">
        <TopicHeader
          number={1}
          title="Who is making this affidavit?"
          question="Are you making this anti-ragging affidavit as a student or as a parent/guardian?"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label
            className={optionCardClass(
              value.makerRole === 'As a student',
              `p-4 font-bold text-sm ${cardExtra}`
            )}
          >
            <input
              type="radio"
              name="antiRaggingMakerRole"
              disabled={readOnly}
              checked={value.makerRole === 'As a student'}
              onChange={() => {
                if (readOnly) return;
                onChange({
                  ...value,
                  makerRole: 'As a student'
                });
              }}
              className="sr-only"
            />
            <CircleIndicator checked={value.makerRole === 'As a student'} />
            <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
            <span>As a student</span>
          </label>

          <label
            className={optionCardClass(
              value.makerRole === 'As a parent or guardian',
              `p-4 font-bold text-sm ${cardExtra}`
            )}
          >
            <input
              type="radio"
              name="antiRaggingMakerRole"
              disabled={readOnly}
              checked={value.makerRole === 'As a parent or guardian'}
              onChange={() => {
                if (readOnly) return;
                onChange({
                  ...value,
                  makerRole: 'As a parent or guardian'
                });
              }}
              className="sr-only"
            />
            <CircleIndicator checked={value.makerRole === 'As a parent or guardian'} />
            <Users className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>As a parent or guardian</span>
          </label>
        </div>

        {!readOnly && value.makerRole === 'As a student' && (
          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-900 animate-fadeIn">
            You selected <strong>As a student</strong>. Proceed below to the College, Course &amp; Anti-Ragging Terms section.
          </div>
        )}
      </div>

      {/* Parent / Guardian Contact and Relationship (Opens only when 'As a parent or guardian' is selected) */}
      {value.makerRole === 'As a parent or guardian' && (
        <div className={`${TOPIC_DIVIDER_CLASS} space-y-4 animate-fadeIn`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className="text-sm sm:text-base font-black text-slate-900">
                Parent/Guardian contact and relationship
              </h4>
              <p className="text-xs text-slate-500 font-medium">
                (Required if parent/guardian is selected)
              </p>
            </div>
          </div>

          {/* 1. Select Parents / Relationship */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Select Parents / Relationship <span className="text-red-500 font-bold">*</span>
              </label>
              <WhiteSelect
                value={pg.relation}
                placeholder="Select Relationship (Fathers / Mothers / Guardian)"
                onChange={(val) =>
                  updateParentField('relation', val as AntiRaggingParentRelation)
                }
                options={['Fathers', 'Mothers', 'Guardian']}
                aria-label="Select Parents or Guardian Relationship"
              />
            </div>

            {pg.relation === 'Guardian' && (
              <div className="animate-fadeIn">
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Relationship with Student <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  readOnly={readOnly}
                  tabIndex={readOnly ? -1 : undefined}
                  value={pg.customRelation}
                  onChange={(e) => updateParentField('customRelation', e.target.value)}
                  placeholder={getPlaceholder('e.g. Legal Guardian / Uncle / Grandfather / Spouse')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {pg.relation && (
            <div className="space-y-4 pt-1 animate-fadeIn">
              {/* 2. Name & Date of Birth / Age */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {enterNameLabel} <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={pg.name}
                    onChange={(e) => updateParentField('name', e.target.value)}
                    placeholder={getPlaceholder(
                      isFather
                        ? 'e.g. Rajesh Kumar Sharma'
                        : isMother
                        ? 'e.g. Sunita Devi Sharma'
                        : 'e.g. Suresh Verma'
                    )}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <DateOfBirthPicker
                    label={`${personLabel} date of birth / Age`}
                    value={pg.dobOrAge}
                    onChange={(val) => updateParentField('dobOrAge', val)}
                    required
                    allowAgeMode
                    placeholder="DD/MM/YYYY"
                  />
                </div>
              </div>

              {/* 3. Phone Number & Email Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {personLabel} phone number <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={pg.phone}
                    onChange={(e) =>
                      updateParentField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder={getPlaceholder('9876543210')}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {personLabel} email address <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="email"
                    readOnly={readOnly}
                    tabIndex={readOnly ? -1 : undefined}
                    value={pg.email}
                    onChange={(e) => updateParentField('email', e.target.value)}
                    placeholder={getPlaceholder(
                      isFather
                        ? 'father@example.com'
                        : isMother
                        ? 'mother@example.com'
                        : 'guardian@example.com'
                    )}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* 4. Same residential address of use */}
              <label className={optionCardClass(pg.sameAddressAsStudent, cardExtra)}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={pg.sameAddressAsStudent}
                  onChange={(e) => handleToggleSameAddress(e.target.checked)}
                  className="sr-only"
                />
                <CircleIndicator checked={pg.sameAddressAsStudent} />
                <span>Same residential address of use</span>
              </label>

              {/* 5. Proper Address Fields (No PAN asked) */}
              <AddressFieldGroup
                key={pg.relation}
                label={`${personLabel} residential address`}
                defaultState={studentAddressDetails?.state || 'Uttar Pradesh'}
                value={pg.address}
                externalDetails={pg.sameAddressAsStudent ? studentAddressDetails : null}
                onChangeAddress={(fullAddr) => updateParentField('address', fullAddr)}
                required
              />

              {/* 6. Conditional Minor Declaration (shown when student is minor < 18) */}
              {isMinorStudent && (
                <div className="pt-2 border-t border-slate-200 animate-fadeIn">
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-2.5">
                    <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      Declaration (Minor Student) <span className="text-red-500 font-bold">*</span>
                    </div>
                    <label className={optionCardClass(value.minorGuardianDeclared, cardExtra, true)}>
                      <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={value.minorGuardianDeclared}
                        onChange={(e) => {
                          if (readOnly) return;
                          onChange({
                            ...value,
                            minorGuardianDeclared: e.target.checked
                          });
                        }}
                        className="sr-only"
                      />
                      <CircleIndicator checked={value.minorGuardianDeclared} className="mt-0.5" />
                      <span className="leading-relaxed">{ANTI_RAGGING_MINOR_DECLARE_TEXT}</span>
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
