import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX, UserCheck, Bot } from 'lucide-react';
import { UserGender } from '../types';
import {
  getAgentPersona,
  playAgentWelcomeVoice,
  stopServiceVoice,
  subscribeVoiceState
} from '../services/googleVoiceGuidance';
const LEO_AVATAR_SRC = '/assets/aistudio/1795442631701_fbedbf59.png';
const LUMI_AVATAR_SRC = '/assets/aistudio/1795442672751_ff465ce1.png';

interface AgentWelcomeModalProps {
  userName: string;
  gender?: UserGender;
  onContinueSelf: () => void;
  onContinueWithAgent: () => void;
}

export const AgentWelcomeModal: React.FC<AgentWelcomeModalProps> = ({
  userName,
  gender = 'female',
  onContinueSelf,
  onContinueWithAgent
}) => {
  const persona = getAgentPersona(gender);
  const trimmedName = (userName || '').trim();
  const hasRealName = Boolean(trimmedName && trimmedName !== 'Verified Member' && trimmedName !== 'Member');
  const displayName = hasRealName ? trimmedName : '';
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const agentLabel = persona.isMale ? 'LEO' : 'LUMI';
  const welcomeKey = `agent_welcome_${persona.isMale ? 'leo' : 'lumi'}`;
  const avatarSrc = persona.isMale ? LEO_AVATAR_SRC : LUMI_AVATAR_SRC;

  useEffect(() => {
    const unsub = subscribeVoiceState((speaking, serviceKey) => {
      setIsSpeaking(speaking && serviceKey === welcomeKey);
    });

    // Speak welcome message immediately on mount while login gesture token is fresh
    playAgentWelcomeVoice(displayName, gender);

    return () => {
      unsub();
    };
  }, [displayName, gender, welcomeKey]);

  const handleToggleSpeech = () => {
    if (isSpeaking) {
      stopServiceVoice();
    } else {
      playAgentWelcomeVoice(displayName, gender);
    }
  };

  const handleChoice = (choice: 'self' | 'assistant') => {
    stopServiceVoice();
    if (choice === 'self') {
      onContinueSelf();
    } else {
      onContinueWithAgent();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border-2 border-slate-900/10 overflow-hidden">
        {/* Top Cartoon Showcase Band */}
        <div
          className={`px-6 pt-8 pb-6 text-center relative ${
            persona.isMale
              ? 'bg-gradient-to-b from-sky-50 via-blue-50/40 to-white'
              : 'bg-gradient-to-b from-emerald-50 via-teal-50/40 to-white'
          }`}
        >
          {/* Voice replay / mute toggle */}
          <button
            type="button"
            onClick={handleToggleSpeech}
            aria-label={isSpeaking ? 'Mute welcome voice' : 'Play welcome voice'}
            className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
          >
            {isSpeaking ? (
              <>
                <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                  <span className="w-0.5 h-2 bg-rose-600 rounded-full animate-eq-bar" style={{ animationDelay: '0ms' }} />
                  <span className="w-0.5 h-3 bg-rose-600 rounded-full animate-eq-bar" style={{ animationDelay: '150ms' }} />
                  <span className="w-0.5 h-2 bg-rose-600 rounded-full animate-eq-bar" style={{ animationDelay: '300ms' }} />
                </span>
                <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Replay</span>
              </>
            )}
          </button>

          {/* Cartoon Framework Card holding the AI Agent Image */}
          <div className="mx-auto w-44 h-44 sm:w-48 sm:h-48 relative flex items-center justify-center">
            <div
              className={`w-full h-full rounded-[28px] p-1.5 border-[3px] shadow-[0_8px_0_0_rgba(15,23,42,0.12)] transition-transform duration-300 ${
                persona.isMale
                  ? 'bg-white border-slate-900'
                  : 'bg-white border-emerald-900'
              } ${isSpeaking ? 'animate-agent-bob' : ''}`}
            >
              <div
                className={`w-full h-full rounded-[20px] overflow-hidden flex items-center justify-center ${
                  persona.isMale ? 'bg-sky-50' : 'bg-emerald-50'
                }`}
              >
                {!imgFailed ? (
                  <img
                    src={avatarSrc}
                    alt={`${agentLabel} Voice Agent`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-contain bg-[#e2e2e2] select-none"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 text-slate-600">
                    <Bot className="w-14 h-14" />
                    <span className="text-sm font-bold">{agentLabel}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Clean Welcome Line Only */}
          <p className="mt-5 text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
            Welcome to CTC Legal App.
          </p>
        </div>

        {/* Side-by-Side Action Buttons: Left = Continue with Myself | Right = Continue with LEO / LUMI */}
        <div className="px-5 pb-6 pt-2">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleChoice('self')}
              className="w-full py-3 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4 text-slate-600 shrink-0 hidden sm:inline-block" />
              <span>Continue with Myself</span>
            </button>

            <button
              type="button"
              onClick={() => handleChoice('assistant')}
              className={`w-full py-3 px-3 rounded-xl text-white font-bold text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md whitespace-nowrap ${
                persona.isMale
                  ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'
                  : 'bg-[#15803d] hover:bg-[#166534] shadow-emerald-700/20'
              }`}
            >
              <span>Continue with {agentLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
