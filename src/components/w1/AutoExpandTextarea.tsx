import React, { useEffect, useRef } from 'react';
import { useW1Mode } from './w1Metadata';

export interface AutoExpandTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number;
}

export const AutoExpandTextarea: React.FC<AutoExpandTextareaProps> = ({
  minRows = 3,
  value,
  onChange,
  readOnly: propReadOnly,
  className = '',
  style,
  ...rest
}) => {
  const { readOnly: modeReadOnly } = useW1Mode();
  const isReadOnly = propReadOnly !== undefined ? propReadOnly : modeReadOnly;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <textarea
      {...rest}
      ref={textareaRef}
      rows={minRows}
      readOnly={isReadOnly}
      value={value}
      onChange={(e) => {
        if (isReadOnly) return;
        onChange?.(e);
        adjustHeight();
      }}
      onInput={adjustHeight}
      style={{ overflow: 'hidden', ...style }}
      className={`resize-none ${className}`.trim()}
    />
  );
};
