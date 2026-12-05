import React from 'react';

interface AnimatedConfirmationBadgeProps {
  size?: 'md' | 'lg';
}

export const AnimatedConfirmationBadge: React.FC<AnimatedConfirmationBadgeProps> = ({
  size = 'lg'
}) => {
  const boxSize = size === 'lg' ? 'w-20 h-20' : 'w-16 h-16';
  const iconSize = size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';

  return (
    <div className="relative inline-flex items-center justify-center mx-auto my-1">
      {/* Concentric expanding emerald halo rings */}
      <span
        aria-hidden="true"
        className={`absolute ${boxSize} rounded-full bg-emerald-400/30 animate-confirm-ring`}
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 rounded-full bg-emerald-200/45 scale-110 blur-[2px]"
      />

      {/* Core verified emblem with SVG stroke-draw checkmark */}
      <div
        className={`relative ${boxSize} rounded-full bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30 ring-4 ring-emerald-100 animate-confirm-pop`}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={iconSize}
          aria-hidden="true"
        >
          <path
            d="M7.5 16.5L13.5 22.5L25 10"
            stroke="currentColor"
            strokeWidth="3.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-confirm-check"
          />
        </svg>
      </div>
    </div>
  );
};
