/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Order View — Clean Part-by-Part Question & Answer Renderer
 * - Displays the document/form title clearly at the top.
 * - Renders every submitted part/step in order (3, 4, 5, 6+ parts as submitted).
 * - Shows exact Question -> Answer pairs with zero duplicates, zero raw JSON,
 *   and zero artificial "(Optional)" or "Not Filled" labels.
 */

import React, { useMemo } from 'react';
import { Order } from '../types';
import { extractOrderQaDocument } from '../utils/qaPayloadUtils';
import { FileText, Layers } from 'lucide-react';

interface SubmittedFormDetailsViewProps {
  order: Order;
}

export const SubmittedFormDetailsView: React.FC<SubmittedFormDetailsViewProps> = ({
  order,
}) => {
  const qaDoc = useMemo(() => extractOrderQaDocument(order), [order]);

  const totalQuestions = qaDoc.sections.reduce((acc, s) => acc + s.items.length, 0);

  return (
    <div className="no-print space-y-5 max-w-4xl mx-auto">
      {/* Document Title Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Document / Form Type
            </p>
            <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase tracking-tight leading-snug">
              {qaDoc.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>
            {qaDoc.sections.length} {qaDoc.sections.length === 1 ? 'Part' : 'Parts'} • {totalQuestions}{' '}
            {totalQuestions === 1 ? 'Detail' : 'Details'}
          </span>
        </div>
      </div>

      {/* Part-by-Part Question & Answer Sections */}
      {qaDoc.sections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No submitted responses found for this order.
        </div>
      ) : (
        qaDoc.sections.map((section, secIdx) => (
          <section
            key={section.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
          >
            {/* Part Header */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-bold tracking-wide shrink-0">
                  Part {secIdx + 1}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {section.title}
                </h3>
              </div>
              <span className="text-xs font-medium text-slate-500 shrink-0">
                {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Question -> Answer Rows */}
            <div className="divide-y divide-slate-100">
              {section.items.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-4 items-start hover:bg-slate-50/60 transition-colors"
                >
                  <div className="sm:col-span-5 text-xs sm:text-[13px] font-semibold text-slate-600 leading-relaxed">
                    {item.question}
                  </div>
                  <div className="sm:col-span-7 text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
                    {item.answer}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
};
