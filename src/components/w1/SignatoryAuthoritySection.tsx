import React from 'react';
import { TopicHeader } from './TopicHeader';
import { CircleIndicator, optionCardClass } from './OptionControl';
import { useW1Mode } from './w1Metadata';

export function getSignatoryAuthorityCopy(isEntity: boolean) {
  if (isEntity) {
    return {
      title: 'Signatory Authority Confirmation',
      question: 'Are you duly authorized to sign and agree to these terms on behalf of the entity?',
      checkboxLabel:
        'Yes, I am duly authorized to sign and enter into this agreement/document on behalf of the entity.',
    };
  }

  return {
    title: 'Terms & Details Confirmation',
    question: 'Do you confirm that the details provided are true and agree to these terms?',
    checkboxLabel:
      'Yes, I confirm that the details provided are true to my knowledge and I agree to these terms.',
  };
}

interface SignatoryAuthoritySectionProps {
  topicNumber?: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
  showError?: boolean;
  isEntity?: boolean;
}

export const SignatoryAuthoritySection: React.FC<SignatoryAuthoritySectionProps> = ({
  topicNumber,
  checked,
  onChange,
  showError = false,
  isEntity = false,
}) => {
  const { readOnly } = useW1Mode();
  const copy = getSignatoryAuthorityCopy(isEntity);

  return (
    <div
      className={`p-4 rounded-2xl border space-y-2.5 transition-colors ${
        showError && !checked
          ? 'bg-rose-50/70 border-rose-400'
          : 'bg-slate-50/80 border-slate-200'
      }`}
    >
      <TopicHeader
        number={topicNumber}
        title={copy.title}
        question={copy.question}
        required
      />

      <label
        className={optionCardClass(
          checked,
          `${showError && !checked ? 'border-rose-400' : ''} ${readOnly ? 'cursor-default' : ''}`
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => !readOnly && onChange(e.target.checked)}
          className="sr-only"
        />
        <CircleIndicator checked={checked} />
        <span>{copy.checkboxLabel}</span>
      </label>

      {showError && !checked && (
        <p className="text-xs font-bold text-rose-600">
          Please tick &ldquo;{copy.checkboxLabel}&rdquo; before continuing.
        </p>
      )}
    </div>
  );
};
