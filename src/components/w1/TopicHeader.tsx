import React from 'react';

interface OptionalWordProps {
  highlight?: boolean;
  withParens?: boolean;
  className?: string;
}

export const OptionalWord: React.FC<OptionalWordProps> = ({
  highlight = false,
  withParens = true,
  className = '',
}) => (
  <span
    className={`font-normal normal-case tracking-normal ${
      highlight ? 'text-slate-600' : 'text-slate-400'
    } ${className}`}
  >
    {withParens ? '(' : ''}
    <span
      className={
        highlight
          ? 'bg-emerald-100 text-emerald-800 px-1 py-0.5 rounded font-semibold'
          : ''
      }
    >
      Optional
    </span>
    {withParens ? ')' : ''}
  </span>
);

interface TopicHeaderProps {
  number?: number;
  title: string;
  question?: string;
  required?: boolean;
  optionalTag?: boolean;
  highlightOptionalWord?: boolean;
}

export const TopicHeader: React.FC<TopicHeaderProps> = ({
  number,
  title,
  question,
  required = true,
  optionalTag = false,
  highlightOptionalWord = false,
}) => {
  return (
    <div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
          {number !== undefined ? `${number}. ` : ''}
          {title}
        </span>
        {required && <span className="text-red-500 font-bold text-xs">*</span>}
        {!required && optionalTag && (
          <OptionalWord highlight={highlightOptionalWord} className="text-xs" />
        )}
      </div>
      {question && (
        <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 leading-snug">
          {question}
        </p>
      )}
    </div>
  );
};
