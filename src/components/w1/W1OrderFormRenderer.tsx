import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  Eye,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import {
  getDocumentConfig,
  isUnilateralDocument,
  W1ModeContext,
} from './w1Metadata';
import { calculateAgeInYears } from './DateOfBirthPicker';
import { AdditionalFieldItem, W1FormState } from './orderFormTypes';
import { W1DocumentWizardForm } from './wizards/W1DocumentWizardForm';
import { W1RentLeaseForm } from './wizards/W1RentLeaseForm';
import { W1CommercialNocForm } from './wizards/W1CommercialNocForm';
import { W1GstNocForm } from './wizards/W1GstNocForm';
import {
  W1CallbackRequestForm,
  W1ServiceForm,
} from './wizards/W1ServiceAndCallbackForm';

interface W1OrderFormRendererProps {
  state: W1FormState;
  mode: 'view' | 'edit';
  onChange: (next: W1FormState) => void;
  orderId?: string;
}

function getFormHeading(state: W1FormState): string {
  switch (state.kind) {
    case 'document_wizard':
      return state.selectedDocTitle || 'Legal Document';
    case 'rent_lease':
      return state.docTitle || '11th Month Rent Agreement';
    case 'commercial_noc':
      return state.docTitle || 'Landlord NOC for Commercial & Business Setup';
    case 'gst_noc':
      return state.docTitle || 'Landlord NOC for GST Registration';
    case 'callback_request':
      return state.selectedItem || 'Quick Callback & Requirement Request';
    case 'service_form':
      return state.selectedTitle || state.categoryTitle || 'Registration & Filing Service';
  }
}

interface JumpSection {
  id: string;
  label: string;
}

function getJumpSections(state: W1FormState): JumpSection[] {
  if (state.kind === 'document_wizard') {
    const title = state.selectedDocTitle || '';
    const lower = title.toLowerCase();
    const docConfig = getDocumentConfig(title);
    const isUnilateral = isUnilateralDocument(title) || docConfig.isUnilateral;
    const isNameChange = lower.includes('name change affidavit');
    const isDobCorrection = lower.includes('date of birth correction');
    const isAntiRagging = lower.includes('anti-ragging');
    const age = calculateAgeInYears(state.firstPartyDobOrAge);
    const isMinorGuardian =
      (isNameChange || isDobCorrection) && age !== null && age < 18;
    const showSection3 = isMinorGuardian || isAntiRagging || !isUnilateral;

    const list: JumpSection[] = [
      { id: 'w1-section-1', label: '1. Document & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party Details' },
    ];
    if (showSection3) {
      list.push({
        id: 'w1-section-3',
        label: isMinorGuardian
          ? '3. Parent / Guardian'
          : isAntiRagging
          ? '3. Role & Guardian'
          : '3. 2nd Party Details',
      });
    }
    list.push({ id: 'w1-section-4', label: `${list.length + 1}. Core Terms & Scope` });
    list.push({ id: 'w1-section-5', label: `${list.length + 1}. Witnesses & Delivery` });
    return list;
  }

  if (state.kind === 'rent_lease') {
    return [
      { id: 'w1-section-1', label: '1. Jurisdiction & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party (Landlord)' },
      { id: 'w1-section-3', label: '3. 2nd Party (Tenant)' },
      { id: 'w1-section-4', label: '4. Property & Fixtures' },
      { id: 'w1-section-5', label: '5. Financials & Clauses' },
      { id: 'w1-section-6', label: '6. Witnesses & Delivery' },
    ];
  }

  if (state.kind === 'commercial_noc') {
    return [
      { id: 'w1-section-1', label: '1. Purposes & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party (Landlord)' },
      { id: 'w1-section-3', label: '3. Business & Premises' },
      { id: 'w1-section-4', label: '4. Clearances & Terms' },
      { id: 'w1-section-5', label: '5. Witnesses & Delivery' },
    ];
  }

  if (state.kind === 'gst_noc') {
    return [
      { id: 'w1-section-1', label: '1. Premises & Stamp' },
      { id: 'w1-section-2', label: '2. 1st Party (Owner)' },
      { id: 'w1-section-3', label: '3. GST Entity & Proof' },
      { id: 'w1-section-4', label: '4. Statutory Clauses' },
      { id: 'w1-section-5', label: '5. Delivery Mode' },
    ];
  }

  if (state.kind === 'callback_request') {
    return [{ id: 'w1-section-1', label: 'Callback Request Particulars' }];
  }

  return [{ id: 'w1-section-1', label: 'Service Application Particulars' }];
}

export const W1OrderFormRenderer: React.FC<W1OrderFormRendererProps> = ({
  state,
  mode,
  onChange,
  orderId,
}) => {
  const isView = mode === 'view';
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');

  const modeContextValue = useMemo(
    () => ({
      readOnly: isView,
      showExampleDetails: !isView,
      getPlaceholder: (fallback = '') => (isView ? '' : fallback),
    }),
    [isView]
  );

  const heading = getFormHeading(state);
  const jumpSections = useMemo(() => getJumpSections(state), [state]);

  const visibleAdditionalFields = useMemo(
    () =>
      isView
        ? state.additionalFields.filter((f) => String(f.value ?? '').trim() !== '')
        : state.additionalFields,
    [state.additionalFields, isView]
  );

  const showAdditionalSection =
    !isView || visibleAdditionalFields.length > 0;

  const updateAdditionalFields = (nextFields: AdditionalFieldItem[]) => {
    if (isView) return;
    onChange({ ...state, additionalFields: nextFields });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <W1ModeContext.Provider value={modeContextValue}>
      <div className="w-full max-w-4xl mx-auto space-y-5">
        {/* Title Header matching Website 1 Wizard Header */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-black leading-tight">
                {heading}
              </h1>
              <span className="text-xs sm:text-sm font-bold text-[#15803d] block mt-0.5">
                Architecture
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {orderId && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700">
                  {orderId}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                  isView
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}
              >
                {isView ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Submitted Application View</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Interactive Edit Mode</span>
                  </>
                )}
              </span>
            </div>
          </div>

          {jumpSections.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              {jumpSections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToSection(sec.id)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                >
                  {sec.label}
                </button>
              ))}
              {showAdditionalSection && visibleAdditionalFields.length > 0 && (
                <button
                  type="button"
                  onClick={() => scrollToSection('w1-section-additional')}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-slate-700 hover:text-blue-700 transition-colors cursor-pointer"
                >
                  Additional Particulars ({visibleAdditionalFields.length})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Route Exact Website 1 Form UI */}
        {state.kind === 'document_wizard' && (
          <W1DocumentWizardForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'rent_lease' && (
          <W1RentLeaseForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'commercial_noc' && (
          <W1CommercialNocForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'gst_noc' && (
          <W1GstNocForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'callback_request' && (
          <W1CallbackRequestForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {state.kind === 'service_form' && (
          <W1ServiceForm
            value={state}
            onChange={(next) => onChange(next)}
          />
        )}

        {/* Additional Custom Submitted Particulars (clean flat fields only — zero JSON dumps) */}
        {showAdditionalSection && (
          <div
            id="w1-section-additional"
            className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-7 space-y-4"
          >
            <div className="border-b border-slate-200 pb-2.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                  Additional Submitted Particulars
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Extra custom attributes preserved cleanly alongside the standard form
                </p>
              </div>
              {visibleAdditionalFields.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700">
                  {visibleAdditionalFields.length} Fields
                </span>
              )}
            </div>

            {visibleAdditionalFields.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {visibleAdditionalFields.map((field) => {
                  const isCheckbox = field.type === 'checkbox';
                  const boolVal =
                    field.value === 'Yes' || field.value === 'true';

                  return (
                    <div
                      key={field.key}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          {field.label}
                        </label>
                        {!isView && (
                          <button
                            type="button"
                            onClick={() =>
                              updateAdditionalFields(
                                state.additionalFields.filter(
                                  (f) => f.key !== field.key
                                )
                              )
                            }
                            className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                            title="Remove field"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {isCheckbox ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (isView) return;
                            updateAdditionalFields(
                              state.additionalFields.map((f) =>
                                f.key === field.key
                                  ? { ...f, value: boolVal ? 'No' : 'Yes' }
                                  : f
                              )
                            );
                          }}
                          className={`flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-lg border ${
                            isView ? 'cursor-default' : 'cursor-pointer'
                          } ${
                            boolVal
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          {boolVal ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                          <span>{boolVal ? 'Yes (Confirmed)' : 'No'}</span>
                        </button>
                      ) : (
                        <input
                          type="text"
                          readOnly={isView}
                          tabIndex={isView ? -1 : undefined}
                          value={field.value}
                          onChange={(e) =>
                            updateAdditionalFields(
                              state.additionalFields.map((f) =>
                                f.key === field.key
                                  ? { ...f, value: e.target.value }
                                  : f
                              )
                            )
                          }
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {!isView && (
              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  placeholder="Custom Field Label (e.g. Verification Note)"
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
                <input
                  type="text"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder="Field Value"
                  className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    const label = newKey.trim();
                    if (!label) return;
                    const key = label
                      .replace(/[^a-zA-Z0-9]+/g, '_')
                      .replace(/^_+|_+$/g, '')
                      .toLowerCase();
                    updateAdditionalFields([
                      ...state.additionalFields,
                      {
                        key: `${key || 'custom'}_${Date.now()}`,
                        label,
                        value: newValue,
                        type: 'text',
                      },
                    ]);
                    setNewKey('');
                    setNewValue('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Field</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </W1ModeContext.Provider>
  );
};
