import React, { useState, useEffect } from 'react';
import { X, LogOut, LogIn, ChevronRight, ShieldCheck, Volume2, Globe, CheckCircle2, AudioLines } from 'lucide-react';
import { UserProfile } from '../types';
import { SUPPORTED_LANGUAGES, SupportedLanguage, getStoredAudioLanguage, setStoredAudioLanguage } from '../data/voiceNarrationData';
import { useDisplayLanguage } from '../hooks/useDisplayLanguage';
import { WhiteSelect } from './WhiteSelect';
import { CircleIndicator } from './OptionControl';
import {
  getActiveVoiceAiPersona,
  setStoredVoiceAiPersona,
  VoiceAiPersona,
  playVoiceAiSwitcherPreview,
  prefetchVoiceAiSwitcherPreview,
  stopServiceVoice,
  subscribeVoiceState,
  isServiceVoicePlaying,
  VOICE_AI_SWITCHER_KEY
} from '../services/googleVoiceGuidance';

interface SettingsModalProps {
  onClose: () => void;
  onOpenPolicies: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenCheckSteps?: () => void;
  profile: UserProfile;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  onOpenPolicies,
  onOpenAuth,
  onLogout,
  onOpenCheckSteps,
  profile
}) => {
  const { language: displayLanguage, setLanguage: setDisplayLanguage, t } = useDisplayLanguage();
  const [audioLang, setAudioLang] = useState<SupportedLanguage>(getStoredAudioLanguage);
  const [voiceAi, setVoiceAi] = useState<VoiceAiPersona>(getActiveVoiceAiPersona);
  const [isSwitcherPlaying, setIsSwitcherPlaying] = useState<boolean>(() =>
    isServiceVoicePlaying(VOICE_AI_SWITCHER_KEY)
  );
  const [showExampleDetails, setShowExampleDetails] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ctc_show_example_details') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    prefetchVoiceAiSwitcherPreview();
    const syncVoiceAi = () => {
      setVoiceAi(getActiveVoiceAiPersona());
    };
    window.addEventListener('ctc_voice_ai_changed', syncVoiceAi);
    const unsubVoice = subscribeVoiceState((speaking, serviceKey) => {
      setIsSwitcherPlaying(speaking && serviceKey === VOICE_AI_SWITCHER_KEY);
    });
    return () => {
      window.removeEventListener('ctc_voice_ai_changed', syncVoiceAi);
      unsubVoice();
      if (isServiceVoicePlaying(VOICE_AI_SWITCHER_KEY)) {
        stopServiceVoice();
      }
    };
  }, []);

  const handleSelectVoiceAi = (nextPersona: VoiceAiPersona) => {
    setVoiceAi(nextPersona);
    setStoredVoiceAiPersona(nextPersona);
  };

  const handleToggleExampleDetails = (checked: boolean) => {
    setShowExampleDetails(checked);
    try {
      localStorage.setItem('ctc_show_example_details', String(checked));
      window.dispatchEvent(new Event('ctc_settings_changed'));
      window.dispatchEvent(new Event('ctc_example_details_changed'));
    } catch {}
  };

  const handleTermsClick = () => {
    onClose();
    // Scroll directly to Terms & Policies section as instructed by user
    setTimeout(() => {
      const el = document.getElementById('terms-and-policies-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else {
        onOpenPolicies();
      }
    }, 150);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-fadeIn font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header: Simply "Settings" with close button */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
          <h2 className="text-lg font-black text-black">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs text-slate-700">
          {/* 1. Section: ACCOUNT (Defaults to Login if not authenticated) */}
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
              Account
            </span>

            {profile.isLoggedIn ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-black">
                    {profile.name || 'Member'}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {profile.phone ? `+91 ${profile.phone}` : 'Registered Client'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-1.5 text-slate-600 hover:text-rose-600 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-black">
                    Account Login
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Sign in to track orders and save your legal drafts
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Login</span>
                </button>
              </div>
            )}
          </div>

          {/* 2. Section: FORM & DRAFTING (EXAMPLE DETAILS) */}
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
              Form &amp; Drafting
            </span>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <div className="font-bold text-slate-900 text-xs">Example Details</div>
                  <div className="text-[11px] text-slate-400">
                    Show example hints in form input boxes (Default: OFF)
                  </div>
                </div>
                <CircleIndicator checked={showExampleDetails} />
                <input
                  type="checkbox"
                  checked={showExampleDetails}
                  onChange={(e) => handleToggleExampleDetails(e.target.checked)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* 3. Section: PREFERENCES & LANGUAGES */}
          <div className="space-y-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Preferences &amp; Languages
            </span>

            {/* Standalone Box: Display Language */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <Globe className="w-4 h-4 text-blue-600" />
                <div className="font-bold text-slate-900 text-xs">{t('Display Language')}</div>
              </div>
              <div className="w-44 sm:w-52 shrink-0">
                <WhiteSelect
                  variant="compact"
                  value={displayLanguage}
                  onChange={(val) => setDisplayLanguage(val as SupportedLanguage)}
                  options={SUPPORTED_LANGUAGES.map((language) => ({
                    value: language.code,
                    label: language.code === 'en' ? 'English' : `${language.nativeName} (${language.name})`
                  }))}
                  aria-label={t('Display Language')}
                />
              </div>
            </div>

            {/* Standalone Box: Voice AI Switcher (Leo / Lumi) */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AudioLines className="w-4 h-4 text-blue-600" />
                  <div className="font-bold text-slate-900 text-xs">Voice AI Switcher</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isSwitcherPlaying) {
                      stopServiceVoice();
                    } else {
                      playVoiceAiSwitcherPreview();
                    }
                  }}
                  aria-label={isSwitcherPlaying ? 'Stop Lumi and Leo voice preview' : 'Listen to Lumi and Leo voices'}
                  aria-pressed={isSwitcherPlaying}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                    isSwitcherPlaying
                      ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-400 shadow-2xs'
                      : 'bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {isSwitcherPlaying ? (
                    <>
                      <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                        <span className="w-0.5 rounded-full animate-[bounce_0.8s_infinite] h-2 bg-emerald-700" />
                        <span className="w-0.5 rounded-full animate-[bounce_0.6s_infinite_0.2s] h-3 bg-emerald-700" />
                        <span className="w-0.5 rounded-full animate-[bounce_0.7s_infinite_0.1s] h-2 bg-emerald-700" />
                      </span>
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Listen</span>
                    </>
                  )}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Voice AI Switcher">
                <button
                  type="button"
                  role="radio"
                  aria-checked={voiceAi === 'leo'}
                  onClick={() => handleSelectVoiceAi('leo')}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    voiceAi === 'leo'
                      ? 'border-blue-600 bg-blue-50/70 text-blue-950 shadow-2xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className={`text-[10px] font-bold uppercase tracking-wider leading-none ${voiceAi === 'leo' ? 'text-blue-600' : 'text-slate-400'}`}>
                      Male
                    </span>
                    <span data-display-language-ignore className="text-sm font-black tracking-tight mt-1 leading-none">
                      LEO
                    </span>
                  </div>
                  <CircleIndicator checked={voiceAi === 'leo'} />
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={voiceAi === 'lumi'}
                  onClick={() => handleSelectVoiceAi('lumi')}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    voiceAi === 'lumi'
                      ? 'border-[#15803d] bg-emerald-50/70 text-emerald-950 shadow-2xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className={`text-[10px] font-bold uppercase tracking-wider leading-none ${voiceAi === 'lumi' ? 'text-[#15803d]' : 'text-slate-400'}`}>
                      Female
                    </span>
                    <span data-display-language-ignore className="text-sm font-black tracking-tight mt-1 leading-none">
                      LUMI
                    </span>
                  </div>
                  <CircleIndicator checked={voiceAi === 'lumi'} />
                </button>
              </div>
            </div>

            {/* Standalone Box: Audio Voice Language */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <Volume2 className="w-4 h-4 text-blue-600" />
                <div className="font-bold text-slate-900 text-xs">Audio Voice Language</div>
              </div>
              <div className="w-44 sm:w-52 shrink-0">
                <WhiteSelect
                  variant="compact"
                  value={audioLang}
                  onChange={(val) => {
                    const next = val as SupportedLanguage;
                    setAudioLang(next);
                    setStoredAudioLanguage(next);
                  }}
                  options={SUPPORTED_LANGUAGES.map((l) => ({
                    value: l.code,
                    label: l.code === 'en' ? 'English' : `${l.nativeName} (${l.name})`
                  }))}
                  aria-label="Audio Voice Language"
                />
              </div>
            </div>

            {/* Currency & Date standard box */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-slate-600">
              <div className="flex justify-between items-center">
                <span>Active Currency:</span>
                <strong className="text-slate-900">₹ INR - Indian Rupee</strong>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-200/80">
                <span>Standard Date Format:</span>
                <strong className="text-slate-900">DD/MM/YYYY Indian Standard</strong>
              </div>
            </div>
          </div>

          {/* 4. Section: LEGAL & PROTECTION (MOVED TO THE VERY BOTTOM AS INSTRUCTED) */}
          <div className="pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
              Legal &amp; Protection
            </span>

            <button
              type="button"
              onClick={handleTermsClick}
              className="w-full bg-blue-50/60 hover:bg-blue-100/60 border border-blue-200 rounded-xl p-3.5 flex items-center justify-between text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <div>
                  <div className="font-bold text-blue-900">Terms &amp; Protection Policies</div>
                  <div className="text-[11px] text-blue-700">Open legal clauses, payment rules &amp; vault terms</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-blue-600" />
            </button>

            {/* Check Steps Option as explicitly requested */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCheckSteps?.();
              }}
              className="w-full mt-2.5 bg-emerald-50/60 hover:bg-emerald-100/60 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                <div>
                  <div className="font-bold text-slate-900">Check Steps</div>
                  <div className="text-[11px] text-slate-500">Cotrix Tcg 4-step process guide with continuous video</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#15803d]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
