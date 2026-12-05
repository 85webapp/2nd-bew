import React, { useMemo } from 'react';
import { calculateW1Pricing, W1PricingBreakdown } from './w1Metadata';

interface W1PricingSummaryCardProps {
  selectedState: string;
  stampValue: number;
  deliveryPreference: 'digital' | 'physical' | 'hybrid';
  isUnilateral?: boolean;
  savedPricing?: Partial<W1PricingBreakdown & { effectiveStamp?: number }> | null;
}

export const W1PricingSummaryCard: React.FC<W1PricingSummaryCardProps> = ({
  selectedState,
  stampValue,
  deliveryPreference,
  isUnilateral = false,
  savedPricing,
}) => {
  const pricing = useMemo(
    () =>
      calculateW1Pricing(
        stampValue,
        deliveryPreference,
        isUnilateral,
        savedPricing
      ),
    [stampValue, deliveryPreference, isUnilateral, savedPricing]
  );

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-3 border-b border-slate-200">
        <div>
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
            Total Legal Fee &amp; Disbursements
          </span>
          <div className="text-xl sm:text-2xl font-black text-black mt-0.5 tabular-nums">
            After delivery you will pay:{' '}
            <span className="text-blue-600">₹{pricing.totalPayable}</span>
          </div>
        </div>
        <div className="text-left sm:text-right">
          <span className="text-xs font-bold text-emerald-700">
            Zero Upfront Payment
          </span>
        </div>
      </div>

      <div className="space-y-1.5 text-xs text-slate-600 tabular-nums">
        <div className="flex justify-between">
          <span>Stamp Paper Value ({selectedState || 'State'} Matrix):</span>
          <span className="font-semibold text-slate-900">₹{pricing.stamp}</span>
        </div>
        <div className="flex justify-between">
          <span>
            Digital e-Sign ({isUnilateral ? '1 Party' : '2 Parties'} + GST):
          </span>
          <span className="font-semibold text-slate-900">₹{pricing.eSign}</span>
        </div>
        <div className="flex justify-between">
          <span>Government e-Sign Purchasing Charges:</span>
          <span className="font-semibold text-slate-900">
            ₹{pricing.govtPurchasing}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Platform Fee (Cotex Compliance):</span>
          <span className="font-semibold text-slate-900">
            ₹{pricing.platformFee}
          </span>
        </div>
        {pricing.courierFee > 0 && (
          <div className="flex justify-between text-blue-700 font-semibold">
            <span>
              {deliveryPreference === 'hybrid'
                ? 'Standard Mixed Delivery (Speed Post Courier):'
                : 'Physical Speed Post Courier Surcharge:'}
            </span>
            <span>+₹{pricing.courierFee}</span>
          </div>
        )}
        <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-sm text-black">
          <span>Total Amount Due (Post-Delivery):</span>
          <span className="text-blue-600">₹{pricing.totalPayable}</span>
        </div>
      </div>
    </div>
  );
};
