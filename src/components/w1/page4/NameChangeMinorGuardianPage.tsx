import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { WhiteSelect } from '../WhiteSelect';
import { DateOfBirthPicker, calculateAgeInYears } from '../DateOfBirthPicker';
import { AddressData, AddressFieldGroup } from '../AddressFieldGroup';
import { CircleIndicator, optionCardClass } from '../OptionControl';
import { useW1Mode } from '../w1Metadata';

export type ParentRoleOption = '' | 'Fathers' | 'Mothers';

export interface SingleParentGuardianForm {
  name: string;
  dob: string;
  phone: string;
  email: string;
  sameAddressAsMinor: boolean;
  address: string;
  pan: string;
}

export interface MinorGuardianDetails {
  selectedParent: ParentRoleOption;
  father: SingleParentGuardianForm;
  mother: SingleParentGuardianForm;
  guardianDeclared: boolean;
}

export const MINOR_GUARDIAN_DECLARE_TEXT =
  'I am signing and executing this affidavit as the lawful guardians of the minor.';

const EMPTY_PARENT_FORM: SingleParentGuardianForm = {
  name: '',
  dob: '',
  phone: '',
  email: '',
  sameAddressAsMinor: false,
  address: '',
  pan: ''
};

export const DEFAULT_MINOR_GUARDIAN_DETAILS: MinorGuardianDetails = {
  selectedParent: '',
  father: { ...EMPTY_PARENT_FORM },
  mother: { ...EMPTY_PARENT_FORM },
  guardianDeclared: false
};

export function validateMinorGuardianPage(details: MinorGuardianDetails): string | null {
  if (!details.selectedParent) {
    return 'Please select Fathers or Mothers under Select Parents.';
  }
  const active = details.selectedParent === 'Fathers' ? details.father : details.mother;
  const label = details.selectedParent === 'Fathers' ? "Father's" : "Mother's";
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!active.name.trim()) {
    return `Please enter ${label} name.`;
  }
  const parentAge = calculateAgeInYears(active.dob);
  if (parentAge === null) {
    return `Please enter a valid ${label} date of birth (DD/MM/YYYY).`;
  }
  if (parentAge < 18) {
    return `${label} age must be 18 years or above to execute this affidavit as a lawful guardian.`;
  }
  if (active.phone.replace(/\D/g, '').length !== 10) {
    return `Please enter a valid 10-digit ${label} phone number.`;
  }
  if (!emailRegex.test(active.email.trim())) {
    return `Please enter a valid ${label} email address.`;
  }
  if (!active.address.trim()) {
    return `Please enter ${label} residential address.`;
  }
  if (!active.pan.trim() || active.pan.trim().length !== 10) {
    return `Please enter a valid 10-character ${label} PAN card number.`;
  }
  if (!details.guardianDeclared) {
    return 'Please tick the Declare confirmation box at the bottom before continuing.';
  }
  return null;
}

interface NameChangeMinorGuardianPageProps {
  value: MinorGuardianDetails;
  onChange: (next: MinorGuardianDetails) => void;
  minorAddressDetails: AddressData | null;
  minorFullAddress: string;
}

export const NameChangeMinorGuardianPage: React.FC<NameChangeMinorGuardianPageProps> = ({
  value,
  onChange,
  minorAddressDetails,
  minorFullAddress
}) => {
  const { readOnly, getPlaceholder } = useW1Mode();

  const activeKey: 'father' | 'mother' =
    value.selectedParent === 'Mothers' ? 'mother' : 'father';
  const activeParent = value[activeKey];
  const isFather = value.selectedParent === 'Fathers';

  const updateParentField = <K extends keyof SingleParentGuardianForm>(
    key: K,
    val: SingleParentGuardianForm[K]
  ) => {
    if (readOnly) return;
    onChange({
      ...value,
      [activeKey]: {
        ...activeParent,
        [key]: val
      }
    });
  };

  const handleToggleSameAddress = (checked: boolean) => {
    if (readOnly) return;
    onChange({
      ...value,
      [activeKey]: {
        ...activeParent,
        sameAddressAsMinor: checked,
        address: checked ? minorFullAddress : activeParent.address
      }
    });
  };

  const handlePanChange = (raw: string) => {
    if (readOnly) return;
    const sanitized = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    updateParentField('pan', sanitized);
  };

  const cardExtra = readOnly ? 'cursor-default' : '';

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Header */}
      <div className="-mt-1 bg-slate-50 text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-2xs border border-slate-200 mb-2">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-base border border-indigo-200">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black tracking-wide uppercase text-slate-900">
              Parent / Lawful Guardian Details
            </h3>
            <p className="text-xs text-slate-600 font-medium">
              Required when the applicant is under 18 years of age
            </p>
          </div>
        </div>
      </div>

      {/* Top Dropdown: Select Parents */}
      <div>
        <label className="block text-xs font-bold text-slate-800 mb-1.5">
          Select Parents <span className="text-red-500 font-bold">*</span>
        </label>
        <WhiteSelect
          value={value.selectedParent}
          placeholder="Select Parents"
          onChange={(val) => {
            if (readOnly) return;
            onChange({
              ...value,
              selectedParent: val as ParentRoleOption
            });
          }}
          options={['Fathers', 'Mothers']}
          aria-label="Select Parents"
        />
      </div>

      {/* Conditional Father / Mother Fields */}
      {value.selectedParent && (
        <div className="space-y-4 pt-2 animate-fadeIn">
          {/* Name & Date of Birth */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFather ? "Enter your father's name" : "Enter your mother's name"}{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="text"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={activeParent.name}
                onChange={(e) => updateParentField('name', e.target.value)}
                placeholder={getPlaceholder(
                  isFather ? 'e.g. Rajesh Kumar Sharma' : 'e.g. Sunita Devi Sharma'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <DateOfBirthPicker
                label={isFather ? "Father's date of birth" : "Mother's date of birth"}
                value={activeParent.dob}
                onChange={(val) => updateParentField('dob', val)}
                required={true}
                placeholder="DD/MM/YYYY"
              />
            </div>
          </div>

          {/* Phone Number & Email Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFather ? "Father's phone number" : "Mother's phone number"}{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={activeParent.phone}
                onChange={(e) =>
                  updateParentField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder={getPlaceholder('9876543210')}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isFather ? "Father's email address" : "Mother's email address"}{' '}
                <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="email"
                readOnly={readOnly}
                tabIndex={readOnly ? -1 : undefined}
                value={activeParent.email}
                onChange={(e) => updateParentField('email', e.target.value)}
                placeholder={getPlaceholder(
                  isFather ? 'father@example.com' : 'mother@example.com'
                )}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Same residential address of use checkbox */}
          <label className={optionCardClass(activeParent.sameAddressAsMinor, cardExtra)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={activeParent.sameAddressAsMinor}
              onChange={(e) => handleToggleSameAddress(e.target.checked)}
              className="sr-only"
            />
            <CircleIndicator checked={activeParent.sameAddressAsMinor} />
            <span>Same residential address of use</span>
          </label>

          {/* Residential Address */}
          <AddressFieldGroup
            key={activeKey}
            label={isFather ? "Father's residential address" : "Mother's residential address"}
            defaultState={minorAddressDetails?.state || 'Uttar Pradesh'}
            value={activeParent.address}
            externalDetails={activeParent.sameAddressAsMinor ? minorAddressDetails : null}
            onChangeAddress={(fullAddr) => {
              updateParentField('address', fullAddr);
            }}
            required
          />

          {/* PAN Card Number */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isFather ? "Father's PAN card number" : "Mother's PAN card number"}{' '}
              <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              type="text"
              maxLength={10}
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              value={activeParent.pan}
              onChange={(e) => handlePanChange(e.target.value)}
              onKeyDown={(e) => {
                if (readOnly) return;
                const hasSelection = (e.currentTarget.selectionStart ?? 0) !== (e.currentTarget.selectionEnd ?? 0);
                if (
                  !hasSelection &&
                  activeParent.pan.length >= 10 &&
                  e.key.length === 1 &&
                  !e.ctrlKey &&
                  !e.metaKey &&
                  !e.altKey
                ) {
                  e.preventDefault();
                }
              }}
              placeholder={getPlaceholder('ABCDE1234F')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      )}

      {/* Declare Box at the Bottom */}
      <div className="pt-3 border-t border-slate-200">
        <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-2.5">
          <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
            Declare <span className="text-red-500 font-bold">*</span>
          </div>
          <label className={optionCardClass(value.guardianDeclared, cardExtra, true)}>
            <input
              type="checkbox"
              disabled={readOnly}
              checked={value.guardianDeclared}
              onChange={(e) => {
                if (readOnly) return;
                onChange({
                  ...value,
                  guardianDeclared: e.target.checked
                });
              }}
              className="sr-only"
            />
            <CircleIndicator checked={value.guardianDeclared} className="mt-0.5" />
            <span className="leading-relaxed">{MINOR_GUARDIAN_DECLARE_TEXT}</span>
          </label>
        </div>
      </div>
    </div>
  );
};
