import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { VoiceGuidanceButton } from './VoiceGuidanceButton';
import { QuickCallbackRequestPanel } from './QuickCallbackRequestPanel';
import { stopServiceVoice } from '../services/googleVoiceGuidance';

interface UdyamRegistrationWizardProps {
  onBack: () => void;
}

export const UdyamRegistrationWizard: React.FC<UdyamRegistrationWizardProps> = ({ onBack }) => {
  const [selectedTitle, setSelectedTitle] = useState('MSME Udyam Registration');

  useEffect(() => {
    return () => {
      stopServiceVoice();
    };
  }, []);

  const handleBack = () => {
    stopServiceVoice();
    onBack();
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-5 animate-fadeIn pb-24">
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800 py-1.5 px-3 rounded-lg hover:bg-blue-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to services</span>
        </button>

        <VoiceGuidanceButton serviceTitle={selectedTitle} />
      </div>

      <div className="mb-4">
        <p className="text-xs font-semibold text-slate-500">Registrations</p>
        <h1 className="text-2xl font-black text-black">{selectedTitle}</h1>
      </div>

      <QuickCallbackRequestPanel
        mode="registration"
        initialItemTitle="MSME Udyam Registration"
        categoryLabel="Registrations"
        onBack={handleBack}
        onItemChange={setSelectedTitle}
      />
    </div>
  );
};
