import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { AnimatedConfirmationBadge } from './AnimatedConfirmationBadge';
import { playConfirmationChime } from '../services/encryptionService';

interface OrderSubmissionCelebrationOverlayProps {
  orderId: string;
  onComplete: () => void;
}

export const OrderSubmissionCelebrationOverlay: React.FC<
  OrderSubmissionCelebrationOverlayProps
> = ({ orderId, onComplete }) => {
  const [showText, setShowText] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    // 1. Play crisp Google Pay-style confirmation chime immediately
    try {
      playConfirmationChime();
    } catch {}

    // 2. Trigger celebratory party ribbons / confetti burst immediately
    try {
      confetti({
        particleCount: 90,
        spread: 80,
        origin: { y: 0.55 },
        colors: ['#16a34a', '#22c55e', '#2563eb', '#f59e0b', '#ec4899', '#14b8a6']
      });
      setTimeout(() => {
        try {
          confetti({
            particleCount: 55,
            angle: 60,
            spread: 65,
            origin: { x: 0.1, y: 0.35 }
          });
          confetti({
            particleCount: 55,
            angle: 120,
            spread: 65,
            origin: { x: 0.9, y: 0.35 }
          });
        } catch {}
      }, 220);
    } catch {}

    // 3. Stage 1 (0–550ms): Only animated green tick in center; then reveal congratulatory text
    const textTimer = setTimeout(() => {
      setShowText(true);
    }, 550);

    // 4. Transition smoothly to full Order Confirmed & Delivered card
    const doneTimer = setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    }, 2500);

    return () => {
      clearTimeout(textTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-white/95 backdrop-blur-sm p-6 animate-fadeIn"
    >
      <div className="flex flex-col items-center justify-center text-center max-w-md w-full space-y-5">
        <div className="scale-125 py-2">
          <AnimatedConfirmationBadge size="lg" />
        </div>

        <div
          className={`space-y-2 transition-all duration-500 ${
            showText
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Congratulations! Your order is submitted.
          </h2>
          <p className="text-xs sm:text-sm font-medium text-slate-600">
            Document ID:{' '}
            <span className="font-mono font-bold text-[#15803d]">{orderId}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
