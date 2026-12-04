/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Clean Submitted Order & Form Details View
 * - Displays only applicable, non-empty submitted fields in natural form sequence.
 * - Eliminates raw JSON/debug dumps, duplicate blocks, "(Mandatory)" noise, and "Not Filled" clutter.
 * - Formats accepted terms & declarations as clean, readable statements.
 * - Keeps Consent Proof logs isolated in the dedicated Proof section.
 */

import React from 'react';
import { Order } from '../types';
import {
  ExtractedFieldItem,
  extractCompleteOrderInspection,
  humanizeFieldName,
  isValueEmpty
} from '../utils/formFieldExtractor';
import {
  cleanLegalProseText,
  isBannedNoiseText,
  isPlatformIndemnityText
} from '../utils/legalDocumentHelpers';
import {
  ClipboardList,
  CheckCircle2
} from 'lucide-react';

interface SubmittedFormDetailsViewProps {
  order: Order;
}

function formatReadableInlineValue(v: any): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    const cleaned = cleanLegalProseText(v);
    if (!cleaned || isPlatformIndemnityText(cleaned) || isBannedNoiseText(cleaned)) return '';
    return cleaned;
  }
  if (Array.isArray(v)) {
    return v
      .map((item) => formatReadableInlineValue(item))
      .filter(Boolean)
      .join(', ');
  }
  if (typeof v === 'object') {
    if ('topic' in v && ('answer' in v || 'value' in v)) {
      const topic = cleanLegalProseText(String(v.topic || ''));
      const ans = formatReadableInlineValue(v.answer ?? v.value);
      if (!topic || isPlatformIndemnityText(topic)) return '';
      return ans ? `${topic}: ${ans}` : topic;
    }
    if ('value' in v && v.value !== undefined) return formatReadableInlineValue(v.value);
    if ('label' in v && v.label !== undefined) return cleanLegalProseText(String(v.label));
    return Object.entries(v)
      .filter(([, sv]) => !isValueEmpty(sv))
      .map(([sk, sv]) => {
        const formatted = formatReadableInlineValue(sv);
        return formatted ? `${humanizeFieldName(sk)}: ${formatted}` : '';
      })
      .filter(Boolean)
      .join(' • ');
  }
  return String(v);
}

function renderStructuredValue(val: any): React.ReactNode {
  if (isValueEmpty(val)) {
    return null;
  }

  if (typeof val === 'string' || typeof val === 'number') {
    const str = typeof val === 'string' ? (cleanLegalProseText(val) || val.trim()) : String(val);
    if (!str || isBannedNoiseText(str) || isPlatformIndemnityText(str)) return null;
    if (str.startsWith('http://') || str.startsWith('https://')) {
      return (
        <a
          href={str}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600 hover:underline break-all font-semibold"
        >
          {str}
        </a>
      );
    }
    return <span className="whitespace-pre-wrap break-words">{str}</span>;
  }

  if (typeof val === 'boolean') {
    return <span>{val ? 'Yes' : 'No'}</span>;
  }

  if (Array.isArray(val)) {
    const validItems = val.filter((item) => !isValueEmpty(item) || typeof item === 'boolean');
    if (validItems.length === 0) return null;
    return (
      <div className="space-y-1.5 w-full">
        {validItems.map((item, idx) => {
          if (typeof item === 'object' && !Array.isArray(item)) {
            if ('topic' in item && ('answer' in item || 'value' in item)) {
              const topic = cleanLegalProseText(String(item.topic || ''));
              const ans = formatReadableInlineValue(item.answer ?? item.value);
              if (!topic || isPlatformIndemnityText(topic)) return null;
              return (
                <div
                  key={idx}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  <span className="font-semibold text-slate-700">{topic}</span>
                  {ans ? <span className="font-semibold text-slate-900">: {ans}</span> : null}
                </div>
              );
            }
            const pairs = Object.entries(item).filter(([, subV]) => !isValueEmpty(subV) || typeof subV === 'boolean');
            if (pairs.length === 0) return null;
            return (
              <div
                key={idx}
                className="rounded-md border border-slate-200 bg-white p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
              >
                {pairs.map(([subK, subV]) => {
                  const formatted = formatReadableInlineValue(subV);
                  if (!formatted) return null;
                  return (
                    <div key={subK}>
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        {humanizeFieldName(subK)}
                      </span>
                      <span className="font-semibold text-slate-900 break-words">
                        {formatted}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          }
          const inline = formatReadableInlineValue(item);
          if (!inline) return null;
          return (
            <div
              key={idx}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            >
              {idx + 1}. {inline}
            </div>
          );
        })}
      </div>
    );
  }

  if (typeof val === 'object') {
    const pairs = Object.entries(val).filter(([, subV]) => !isValueEmpty(subV) || typeof subV === 'boolean');
    if (pairs.length === 0) return null;
    return (
      <div className="rounded-md border border-slate-200 bg-white p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs w-full">
        {pairs.map(([subK, subV]) => {
          const formatted = formatReadableInlineValue(subV);
          if (!formatted) return null;
          return (
            <div key={subK}>
              <span className="text-[11px] font-semibold text-slate-500 block">
                {humanizeFieldName(subK)}
              </span>
              <span className="font-semibold text-slate-900 break-words">
                {formatted}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return <span>{String(val)}</span>;
}

const FieldBox: React.FC<{ field: ExtractedFieldItem }> = ({ field }) => {
  const renderedVal = renderStructuredValue(field.value);
  if (renderedVal === null) return null;

  return (
    <div className={field.fullWidth ? 'sm:col-span-2' : ''}>
      <div className="mb-1">
        <label className="text-xs font-bold text-slate-600 leading-snug block">
          {field.label}
        </label>
      </div>
      <div className="w-full min-h-[38px] rounded-lg px-3 py-2 text-xs sm:text-sm flex items-center bg-slate-50 border border-slate-200 text-slate-900 font-semibold">
        <div className="w-full">{renderedVal}</div>
      </div>
    </div>
  );
};

export const SubmittedFormDetailsView: React.FC<SubmittedFormDetailsViewProps> = ({ order }) => {
  const inspection = extractCompleteOrderInspection(order);

  // Strict UI guard: keep only non-empty, applicable fields
  const visibleSections = inspection.sections
    .map((sec) => ({
      ...sec,
      fields: sec.fields.filter((f) => !f.isEmpty && !isValueEmpty(f.value))
    }))
    .filter((sec) => sec.fields.length > 0);

  // Accepted declarations & terms (cleanly formatted readable statements only)
  const acceptedDeclarations = inspection.checkboxes
    .filter((cb) => cb.checked)
    .map((cb) => ({
      ...cb,
      cleanStatement: cleanLegalProseText(cb.label)
        .replace(/^(?:checkbox|option|declaration|term|point)\s*#?\s*\d+\s*[:.\-–—]\s*/i, '')
        .trim()
    }))
    .filter((cb) => cb.cleanStatement && !isBannedNoiseText(cb.cleanStatement) && !isPlatformIndemnityText(cb.cleanStatement));

  const visibleFieldsCount = visibleSections.reduce((acc, s) => acc + s.fields.length, 0);

  return (
    <div className="no-print space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                Submitted Order &amp; Form Details
              </h2>
              <p className="text-xs text-slate-500">
                Clean application particulars received for{' '}
                <strong className="text-slate-700">{order.formName}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
              Submitted Fields: {visibleFieldsCount}
            </span>
            {acceptedDeclarations.length > 0 && (
              <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                Accepted Declarations: {acceptedDeclarations.length}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Structured Sections (Clean, Deduplicated Form Fields) */}
      {visibleSections.map((section) => (
        <div
          key={section.id}
          className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="border-b border-gray-100 pb-2.5">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
              {section.title}
            </h3>
            {section.subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{section.subtitle}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {section.fields.map((field) => (
              <FieldBox key={field.key} field={field} />
            ))}
          </div>
        </div>
      ))}

      {/* Clean Accepted Declarations & Terms */}
      {acceptedDeclarations.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="border-b border-gray-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                Accepted Declarations &amp; Terms
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Declarations and undertakings confirmed by the applicant during submission
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {acceptedDeclarations.length} Accepted
            </span>
          </div>

          <ol className="space-y-2">
            {acceptedDeclarations.map((cb, idx) => (
              <li
                key={cb.key}
                className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-slate-800"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 leading-relaxed">
                  <span className="font-bold text-slate-900 mr-1.5">{idx + 1}.</span>
                  <span className="font-medium text-slate-800 break-words">{cb.cleanStatement}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
