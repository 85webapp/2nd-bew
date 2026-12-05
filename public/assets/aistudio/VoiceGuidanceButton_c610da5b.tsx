import React, { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import {
  playServiceVoice,
  stopServiceVoice,
  subscribeVoiceState,
  isServiceVoicePlaying
} from '../services/googleVoiceGuidance';
import { SUPPORTED_LANGUAGES, getStoredAudioLanguage } from '../data/voiceNarrationData';

interface VoiceGuidanceButtonProps {
  serviceTitle: string;
  autoPlay?: boolean;
  autoPlayDelayMs?: number;
  className?: string;
  variant?: 'compact' | 'full';
  activeColor?: 'green' | 'blue';
}

export const VoiceGuidanceButton: React.FC<VoiceGuidanceButtonProps> = ({
  serviceTitle,
  autoPlay = false,
  autoPlayDelayMs = 500,
  className = '',
  variant = 'full',
  activeColor = 'green'
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(() => isServiceVoicePlaying(serviceTitle));
  const [currentLang, setCurrentLang] = useState(getStoredAudioLanguage);

  useEffect(() => {
    const handleLangChange = () => {
      setCurrentLang(getStoredAudioLanguage());
    };
    window.addEventListener('ctc_audio_language_changed', handleLangChange);

    const unsubscribe = subscribeVoiceState(() => {
      setIsPlaying(isServiceVoicePlaying(serviceTitle));
    });

    let autoTimer: any = null;
    if (autoPlay && !isServiceVoicePlaying(serviceTitle)) {
      autoTimer = setTimeout(() => {
        playServiceVoice(serviceTitle, true);
      }, autoPlayDelayMs);
    }

    return () => {
      if (autoTimer) clearTimeout(autoTimer);
      unsubscribe();
      window.removeEventListener('ctc_audio_language_changed', handleLangChange);
    };
  }, [serviceTitle, autoPlay, autoPlayDelayMs]);

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Rule 4: Top-right corner speaker button that calls stopServiceVoice() when active
    if (isPlaying) {
      stopServiceVoice();
    } else {
      playServiceVoice(serviceTitle, true);
    }
  };

  const langConfig = SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          isPlaying
            ? 'Voice Guidance active (Click to turn off)'
            : `Listen to voice guidance in ${langConfig.name}`
        }
        aria-pressed={isPlaying}
        title={
          isPlaying
            ? 'Voice Guidance is playing'
            : `Listen to voice guidance in ${langConfig.nativeName} (${langConfig.name})`
        }
        className={`group relative inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer select-none focus:outline-none focus-visible:ring-2 ${
          activeColor === 'blue' ? 'focus-visible:ring-blue-600' : 'focus-visible:ring-emerald-600'
        } shadow-xs ${
          isPlaying
            ? activeColor === 'blue'
              ? 'bg-blue-100 hover:bg-blue-200 text-blue-950 border border-blue-400 ring-2 ring-blue-200 shadow-sm'
              : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-400 ring-2 ring-emerald-200 shadow-sm'
            : 'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-blue-700 border border-slate-300 hover:border-blue-400'
        }`}
      >
        {isPlaying ? (
          <>
            {/* Animated Equalizer soundwave bars */}
            <span className="flex items-end gap-0.5 h-3.5 mr-0.5" aria-hidden="true">
              <span className={`w-1 rounded-full animate-[bounce_0.8s_infinite] h-2 ${activeColor === 'blue' ? 'bg-blue-700' : 'bg-emerald-700'}`} />
              <span className={`w-1 rounded-full animate-[bounce_0.6s_infinite_0.2s] h-3.5 ${activeColor === 'blue' ? 'bg-blue-700' : 'bg-emerald-700'}`} />
              <span className={`w-1 rounded-full animate-[bounce_0.7s_infinite_0.1s] h-2.5 ${activeColor === 'blue' ? 'bg-blue-700' : 'bg-emerald-700'}`} />
            </span>
            <span className={`font-extrabold tracking-tight ${activeColor === 'blue' ? 'text-blue-950' : 'text-emerald-950'}`}>
              {variant === 'full' ? 'Voice Guidance' : 'Guide'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                activeColor === 'blue'
                  ? 'bg-blue-200/90 text-blue-900'
                  : 'bg-emerald-200/90 text-emerald-900'
              }`}
            >
              {langConfig.code}
            </span>
          </>
        ) : (
          <>
            <div className="w-5 h-5 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Volume2 className="w-3.5 h-3.5" />
            </div>
            {variant === 'full' ? (
              <span className="font-semibold text-slate-800 group-hover:text-blue-700">
                Voice Guidance
              </span>
            ) : (
              <span className="font-semibold text-slate-800 group-hover:text-blue-700">
                Guide
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 group-hover:bg-blue-50 text-slate-600 group-hover:text-blue-700 uppercase tracking-wider">
              {langConfig.code}
            </span>
          </>
        )}
      </button>

      {/* Simple slate-500 helper text below active Voice Guidance button */}
      {isPlaying && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            stopServiceVoice();
          }}
          className="absolute top-full right-0 mt-1 z-40 bg-transparent border-0 p-0 text-[10px] font-bold text-slate-500 hover:text-slate-600 whitespace-nowrap cursor-pointer focus:outline-none"
        >
          Tap the turn off for voice guidance
        </button>
      )}
    </div>
  );
};
