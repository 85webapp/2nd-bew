import React, { useEffect, useRef } from 'react';

export interface AutoExpandTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number;
}

export const AutoExpandTextarea: React.FC<AutoExpandTextareaProps> = ({
  minRows = 3,
  value,
  onChange,
  className = '',
  style,
  ...rest
}) => {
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
      value={value}
      onChange={(e) => {
        onChange?.(e);
        adjustHeight();
      }}
      onInput={adjustHeight}
      style={{ overflow: 'hidden', ...style }}
      className={`resize-none ${className}`.trim()}
    />
  );
};
