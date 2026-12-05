import React from 'react';
import { WhiteSelect } from './WhiteSelect';
import { TopicHeader } from './TopicHeader';
import { CircleIndicator, optionCardClass } from './OptionControl';
import { useW1Mode } from './w1Metadata';

export type AgreementValidityOption = 'until_finished' | 'forever' | 'custom';
export type AgreementValidityUnit = 'Days' | 'Week' | 'Month' | 'Year';

export interface AgreementValidityValue {
  option: AgreementValidityOption | '';
  customNumber: number;
  customUnit: AgreementValidityUnit;
}

export const DEFAULT_AGREEMENT_VALIDITY: AgreementValidityValue = {
  option: '',
  customNumber: 1,
  customUnit: 'Year',
};

export function formatAgreementValidity(val: AgreementValidityValue): string {
  if (!val.option) return '';
  if (val.option === 'until_finished') {
    return 'Until the work/rights are finished';
  }
  if (val.option === 'forever') {
    return 'Forever (until cancelled in writing)';
  }
  return `${val.customNumber} ${val.customUnit}`;
}

export function isAgreementValidityValid(val: AgreementValidityValue): boolean {
  if (!val || !val.option) return false;
  if (val.option === 'custom') {
    return Boolean(val.customNumber && val.customUnit);
  }
  return true;
}

const NUMBERS_1_TO_31 = Array.from({ length: 31 }, (_, i) => String(i + 1));

interface AgreementValiditySectionProps {
  topicNumber?: number;
  title?: string;
  question?: string;
  value: AgreementValidityValue;
  onChange: (next: AgreementValidityValue) => void;
  isAffidavit?: boolean;
}

export const AgreementValiditySection: React.FC<AgreementValiditySectionProps> = ({
  topicNumber,
  title = 'Agreement Validity',
  question,
  value,
  onChange,
  isAffidavit = false,
}) => {
  const { readOnly } = useW1Mode();
  const resolvedQuestion =
    question ||
    (isAffidavit
      ? 'How long will this agreement / affidavit stay valid?'
      : 'How long will the agreement stay valid?');

  return (
    <div className="space-y-2.5">
      <TopicHeader
        number={topicNumber}
        title={title}
        question={resolvedQuestion}
        required
      />

      <div className="grid grid-cols-1 gap-2">
        <label className={optionCardClass(value.option === 'until_finished', readOnly ? 'cursor-default' : '')}>
          <input
            type="radio"
            name="agreementValidityOption"
            checked={value.option === 'until_finished'}
            onChange={() => !readOnly && onChange({ ...value, option: 'until_finished' })}
            className="sr-only"
          />
          <CircleIndicator checked={value.option === 'until_finished'} />
          <span>Until the work/rights are finished</span>
        </label>

        <label className={optionCardClass(value.option === 'forever', readOnly ? 'cursor-default' : '')}>
          <input
            type="radio"
            name="agreementValidityOption"
            checked={value.option === 'forever'}
            onChange={() => !readOnly && onChange({ ...value, option: 'forever' })}
            className="sr-only"
          />
          <CircleIndicator checked={value.option === 'forever'} />
          <span>Forever (until cancelled in writing)</span>
        </label>

        <div
          role="radio"
          aria-checked={value.option === 'custom'}
          tabIndex={readOnly ? -1 : 0}
          onClick={() => !readOnly && onChange({ ...value, option: 'custom' })}
          onKeyDown={(e) => {
            if (!readOnly && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onChange({ ...value, option: 'custom' });
            }
          }}
          className={optionCardClass(value.option === 'custom', readOnly ? 'cursor-default' : '', true)}
        >
          <CircleIndicator checked={value.option === 'custom'} className="mt-0.5" />
          <span className="flex flex-wrap items-center gap-y-1">
            <span>Custom duration:</span>
            <WhiteSelect
              variant="inline"
              aria-label="Agreement validity duration number"
              value={String(value.customNumber)}
              options={NUMBERS_1_TO_31}
              onTriggerClick={() => !readOnly && onChange({ ...value, option: 'custom' })}
              onChange={(val) =>
                !readOnly &&
                onChange({
                  ...value,
                  option: 'custom',
                  customNumber: Number(val),
                })
              }
            />
            <WhiteSelect
              variant="inline"
              aria-label="Agreement validity duration unit"
              value={value.customUnit}
              options={['Days', 'Week', 'Month', 'Year']}
              onTriggerClick={() => !readOnly && onChange({ ...value, option: 'custom' })}
              onChange={(val) =>
                !readOnly &&
                onChange({
                  ...value,
                  option: 'custom',
                  customUnit: val as AgreementValidityUnit,
                })
              }
            />
          </span>
        </div>
      </div>
    </div>
  );
};
