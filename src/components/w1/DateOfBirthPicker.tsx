import React, { useRef } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import { useExampleDetails, useW1Mode } from './w1Metadata';
import { OptionalWord } from './TopicHeader';

export interface DateOfBirthPickerProps {
  label: string;
  value: string;
  onChange: (formattedVal: string) => void;
  required?: boolean;
  placeholder?: string;
  helperText?: string;
  allowAgeMode?: boolean;
  highlightOptionalWord?: boolean;
}

export function parseDobOrAgeYears(val: string): number | null {
  const fromDob = calculateAgeInYears(val);
  if (fromDob !== null) return fromDob;
  const trimmed = (val || '').trim();
  const ageMatch = /^(\d{1,3})(?:\s*(?:years?|yrs?))?$/i.exec(trimmed);
  if (ageMatch) {
    const n = parseInt(ageMatch[1], 10);
    if (n >= 0 && n < 130) return n;
  }
  return null;
}

export const DateOfBirthPicker: React.FC<DateOfBirthPickerProps> = ({
  label,
  value,
  onChange,
  required = false,
  placeholder,
  helperText,
  allowAgeMode = false,
  highlightOptionalWord = false,
}) => {
  const hiddenDateRef = useRef<HTMLInputElement>(null);
  const { readOnly } = useW1Mode();
  const { showExampleDetails, getPlaceholder } = useExampleDetails();

  const hasExplicitAgeSuffix = (val: string) =>
    Boolean(val && !val.includes('/') && /^\d{1,3}\s*(?:years?|yrs?)$/i.test(val.trim()));

  const [entryMode, setEntryMode] = React.useState<'dob' | 'age'>(() =>
    allowAgeMode && hasExplicitAgeSuffix(value) ? 'age' : 'dob'
  );

  React.useEffect(() => {
    if (!allowAgeMode) {
      setEntryMode('dob');
    } else if (hasExplicitAgeSuffix(value)) {
      setEntryMode('age');
    } else if (value && value.includes('/')) {
      setEntryMode('dob');
    }
  }, [allowAgeMode, value]);

  const activeMode: 'dob' | 'age' = allowAgeMode ? entryMode : 'dob';

  const handleModeSwitch = (nextMode: 'dob' | 'age') => {
    if (readOnly || nextMode === activeMode) return;
    setEntryMode(nextMode);
    if (nextMode === 'age') {
      const computed = calculateAgeInYears(value);
      onChange(computed !== null ? `${computed} Years` : '');
    } else {
      onChange('');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const raw = e.target.value;
    const formatted = formatDobInput(raw, value);
    onChange(formatted);
  };

  const handleAgeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
    if (!digits) {
      onChange('');
      return;
    }
    const num = Math.min(125, parseInt(digits, 10));
    onChange(`${num} Years`);
  };

  const ageDigits = activeMode === 'age' ? (value || '').replace(/\D/g, '') : '';

  const handleCalendarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const isoVal = e.target.value;
    if (isoVal) {
      const formatted = convertIsoToDdMmYyyy(isoVal);
      onChange(formatted);
    }
  };

  const openCalendarPicker = () => {
    if (readOnly) return;
    if (hiddenDateRef.current) {
      if (typeof hiddenDateRef.current.showPicker === 'function') {
        try {
          hiddenDateRef.current.showPicker();
        } catch {
          hiddenDateRef.current.click();
        }
      } else {
        hiddenDateRef.current.click();
      }
    }
  };

  const computedAge = calculateAgeInYears(value);
  const effectivePlaceholder = getPlaceholder(placeholder || 'DD/MM/YYYY');

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
        <label className="block text-xs font-bold text-slate-700">
          {label}{' '}
          {required ? (
            <span className="text-red-500 font-bold">*</span>
          ) : (
            <OptionalWord highlight={highlightOptionalWord} />
          )}
        </label>

        <div className="flex items-center gap-1.5">
          {activeMode === 'dob' && computedAge !== null && (
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Age: {computedAge} Years
            </span>
          )}
          {allowAgeMode && !readOnly && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => handleModeSwitch('dob')}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  activeMode === 'dob'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                DOB
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('age')}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  activeMode === 'age'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Age (Years)
              </button>
            </div>
          )}
        </div>
      </div>

      {activeMode === 'age' ? (
        <>
          <div className="relative flex items-center">
            <input
              type="text"
              inputMode="numeric"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              required={required}
              maxLength={3}
              value={ageDigits}
              onChange={handleAgeInputChange}
              placeholder={getPlaceholder('e.g. 23')}
              className="w-full bg-white border border-slate-300 rounded-xl pl-3.5 pr-16 py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all placeholder:text-slate-400"
            />
            <span className="absolute right-3 text-xs font-bold text-slate-500 pointer-events-none">
              Years
            </span>
          </div>
          {!readOnly && (
            <div className="mt-1 text-[11px] text-slate-400">
              <span>Enter age in years (or switch to DOB for exact date)</span>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="relative flex items-center">
            <input
              type="text"
              inputMode="numeric"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              required={required}
              maxLength={10}
              value={value}
              onChange={handleInputChange}
              placeholder={effectivePlaceholder}
              className={`w-full bg-white border border-slate-300 rounded-xl pl-3.5 ${
                readOnly ? 'pr-3.5' : 'pr-11'
              } py-2 text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all placeholder:text-slate-400`}
            />

            {!readOnly && (
              <>
                <button
                  type="button"
                  onClick={openCalendarPicker}
                  title="Pick date from calendar"
                  aria-label="Open Calendar"
                  className="absolute right-1.5 p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                >
                  <CalendarIcon className="w-4 h-4" />
                </button>

                <input
                  ref={hiddenDateRef}
                  type="date"
                  tabIndex={-1}
                  value={convertDdMmYyyyToIso(value)}
                  onChange={handleCalendarPick}
                  className="absolute right-2 top-full opacity-0 pointer-events-none w-0 h-0 bg-white text-slate-900 [color-scheme:light]"
                  max="2035-12-31"
                  min="1920-01-01"
                />
              </>
            )}
          </div>

          {!readOnly && (
            <div className="mt-1 text-[11px] text-slate-400">
              <span>{helperText || (showExampleDetails ? 'Format: DD/MM/YYYY (e.g. 15/08/1995)' : 'Format: DD/MM/YYYY')}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
};

interface SmartDatePickerProps {
  label?: string;
  value: string;
  onChange: (formattedVal: string) => void;
  required?: boolean;
  optionalLabel?: boolean;
  placeholder?: string;
  helperText?: string;
  minDate?: string;
  maxDate?: string;
  compact?: boolean;
  highlightOptionalWord?: boolean;
}

export const SmartDatePicker: React.FC<SmartDatePickerProps> = ({
  label,
  value,
  onChange,
  required = false,
  optionalLabel = false,
  placeholder,
  helperText,
  minDate = '1920-01-01',
  maxDate = '2050-12-31',
  compact = false,
  highlightOptionalWord = false,
}) => {
  const hiddenDateRef = useRef<HTMLInputElement>(null);
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const formatted = formatDobInput(e.target.value, value);
    onChange(formatted);
  };

  const handleCalendarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const isoVal = e.target.value;
    if (isoVal) {
      onChange(convertIsoToDdMmYyyy(isoVal));
    }
  };

  const openCalendarPicker = () => {
    if (readOnly) return;
    if (hiddenDateRef.current) {
      if (typeof hiddenDateRef.current.showPicker === 'function') {
        try {
          hiddenDateRef.current.showPicker();
        } catch {
          hiddenDateRef.current.click();
        }
      } else {
        hiddenDateRef.current.click();
      }
    }
  };

  const effectivePlaceholder = getPlaceholder(placeholder || 'DD/MM/YYYY');

  return (
    <div>
      {label && (
        <label className="block text-xs font-bold text-slate-700 mb-1">
          {label}{' '}
          {required ? (
            <span className="text-red-500 font-bold">*</span>
          ) : optionalLabel ? (
            <OptionalWord highlight={highlightOptionalWord} />
          ) : null}
        </label>
      )}

      <div className="relative flex items-center bg-white rounded-xl">
        <input
          type="text"
          inputMode="numeric"
          readOnly={readOnly}
          tabIndex={readOnly ? -1 : undefined}
          required={required}
          maxLength={10}
          value={value}
          onChange={handleInputChange}
          placeholder={effectivePlaceholder}
          className={`w-full bg-white border border-slate-300 rounded-xl pl-3.5 ${
            readOnly ? 'pr-3.5' : 'pr-11'
          } ${
            compact ? 'py-2' : 'py-2.5'
          } text-xs sm:text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all placeholder:text-slate-400`}
        />

        {!readOnly && (
          <>
            <button
              type="button"
              onClick={openCalendarPicker}
              title="Pick date from calendar"
              aria-label="Open Calendar"
              className="absolute right-1.5 p-1.5 rounded-lg bg-white text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
            >
              <CalendarIcon className="w-4 h-4" />
            </button>

            <input
              ref={hiddenDateRef}
              type="date"
              tabIndex={-1}
              value={convertDdMmYyyyToIso(value)}
              onChange={handleCalendarPick}
              className="absolute right-2 top-full opacity-0 pointer-events-none w-0 h-0 bg-white text-slate-900 [color-scheme:light]"
              min={minDate}
              max={maxDate}
            />
          </>
        )}
      </div>

      {!readOnly && (
        helperText !== undefined ? (
          helperText ? (
            <div className="mt-1 text-[11px] text-slate-400">{helperText}</div>
          ) : null
        ) : (
          <div className="mt-1 text-[11px] text-slate-400">Format: DD/MM/YYYY</div>
        )
      )}
    </div>
  );
};

export function calculateAgeInYears(dobStr: string): number | null {
  if (!dobStr) return null;
  const parts = dobStr.trim().split('/');
  if (parts.length !== 3) return null;
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);
  if (isNaN(day) || isNaN(month) || isNaN(year) || parts[2].length !== 4) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > new Date().getFullYear()) {
    return null;
  }

  const dobDate = new Date(year, month - 1, day);
  if (
    dobDate.getFullYear() !== year ||
    dobDate.getMonth() !== month - 1 ||
    dobDate.getDate() !== day
  ) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age--;
  }
  return age >= 0 && age < 130 ? age : null;
}

function formatDobInput(raw: string, previousValue: string): string {
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw.trim());
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }
  if (previousValue && raw.length < previousValue.length && previousValue.endsWith('/') && !raw.endsWith('/')) {
    raw = raw.slice(0, -1);
  }
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function convertIsoToDdMmYyyy(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return '';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function convertDdMmYyyyToIso(ddMmYyyy: string): string {
  const parts = (ddMmYyyy || '').trim().split('/');
  if (parts.length !== 3 || parts[2].length !== 4) return '';
  const dd = parts[0].padStart(2, '0');
  const mm = parts[1].padStart(2, '0');
  const yyyy = parts[2];
  return `${yyyy}-${mm}-${dd}`;
}
