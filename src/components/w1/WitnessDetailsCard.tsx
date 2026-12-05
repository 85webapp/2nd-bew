import React from 'react';
import { AddressData, AddressFieldGroup } from './AddressFieldGroup';
import { useExampleDetails, useW1Mode } from './w1Metadata';
import { CircleIndicator, optionCardClass } from './OptionControl';
import { OptionalWord } from './TopicHeader';

interface WitnessDetailsCardProps {
  witnessNumber: 1 | 2;
  name: string;
  onNameChange: (val: string) => void;
  fatherName: string;
  onFatherNameChange: (val: string) => void;
  profession: string;
  onProfessionChange: (val: string) => void;
  email: string;
  onEmailChange: (val: string) => void;
  isAbove18: boolean;
  onIsAbove18Change: (val: boolean) => void;
  mobile: string;
  onMobileChange: (val: string) => void;
  address: string;
  addressDetails?: AddressData | null;
  onAddressChange: (val: string, details?: AddressData) => void;
  highlightOptionalWord?: boolean;
}

export const WitnessDetailsCard: React.FC<WitnessDetailsCardProps> = ({
  witnessNumber,
  name,
  onNameChange,
  fatherName,
  onFatherNameChange,
  profession,
  onProfessionChange,
  email,
  onEmailChange,
  isAbove18,
  onIsAbove18Change,
  mobile,
  onMobileChange,
  address,
  addressDetails = null,
  onAddressChange,
  highlightOptionalWord = false,
}) => {
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();

  return (
    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
        Witness {witnessNumber} Details <span className="text-red-500 font-bold">*</span>
      </span>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Full Legal Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required
            value={name}
            onChange={(e) => !readOnly && onNameChange(e.target.value)}
            placeholder={getPlaceholder(`Witness ${witnessNumber} Full Legal Name`)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Father's / Husband's Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required
            value={fatherName}
            onChange={(e) => !readOnly && onFatherNameChange(e.target.value)}
            placeholder={getPlaceholder("Father's / Husband's Name")}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required
            value={email}
            onChange={(e) => !readOnly && onEmailChange(e.target.value)}
            placeholder={getPlaceholder(`witness${witnessNumber}@example.com`)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Mobile Number (10 Digits) <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            inputMode="numeric"
            pattern="[0-9]*"
            required
            maxLength={10}
            value={mobile}
            onChange={(e) =>
              !readOnly && onMobileChange(e.target.value.replace(/\D/g, '').slice(0, 10))
            }
            placeholder={getPlaceholder('10-Digit Mobile Number')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-bold text-slate-700 mb-1">
          Profession / Job Title <OptionalWord highlight={highlightOptionalWord} />
        </label>
        <input
          type="text"
          readOnly={readOnly}
          tabIndex={readOnly ? -1 : undefined}
          value={profession}
          onChange={(e) => !readOnly && onProfessionChange(e.target.value)}
          placeholder={getPlaceholder('e.g. Service / Business')}
          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <AddressFieldGroup
        label="Complete Residential Address"
        variant="standard"
        value={address}
        externalDetails={addressDetails}
        onChangeAddress={(addr, det) => !readOnly && onAddressChange(addr, det)}
        required
        highlightOptionalWord={highlightOptionalWord}
      />

      <div>
        <label className={optionCardClass(isAbove18, `font-semibold ${readOnly ? 'cursor-default' : ''}`)}>
          <input
            type="checkbox"
            required
            checked={isAbove18}
            onChange={(e) => !readOnly && onIsAbove18Change(e.target.checked)}
            className="sr-only"
          />
          <CircleIndicator checked={isAbove18} />
          <span>
            Witness is above 18+ <span className="text-red-500 font-bold">*</span>
          </span>
        </label>
      </div>
    </div>
  );
};
