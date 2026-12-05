import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import {
  AddressData,
  formatAddressDataToString,
  lookupPincodeAsync,
  lookupPincodeSync,
  normalizeIndianStateName,
  parseFlatAddressToAddressData,
  useExampleDetails,
  useW1Mode,
} from './w1Metadata';
import { WhiteSelect } from './WhiteSelect';
import { OptionalWord } from './TopicHeader';

export type { AddressData };

export const INDIAN_28_STATES = [
  'Uttar Pradesh',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttarakhand',
  'West Bengal',
];

export const INDIAN_8_UTS = [
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi (NCT)',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

interface AddressFieldGroupProps {
  label?: string;
  variant?: 'standard' | 'property';
  defaultState?: string;
  value?: string;
  externalDetails?: AddressData | null;
  onChangeAddress: (fullAddress: string, details?: AddressData) => void;
  required?: boolean;
  highlightOptionalWord?: boolean;
  className?: string;
}

export const AddressFieldGroup: React.FC<AddressFieldGroupProps> = ({
  label = 'Complete Address',
  variant = 'standard',
  defaultState = 'Uttar Pradesh',
  value = '',
  externalDetails = null,
  onChangeAddress,
  required = true,
  highlightOptionalWord = false,
  className = '',
}) => {
  const { readOnly } = useW1Mode();
  const { getPlaceholder } = useExampleDetails();

  const resolveInitial = (): AddressData => {
    if (externalDetails && (
      externalDetails.pincode ||
      externalDetails.city ||
      externalDetails.areaOrSociety ||
      externalDetails.flatBuilding ||
      externalDetails.areaStreet ||
      externalDetails.landmark ||
      externalDetails.fullAddressString
    )) {
      return {
        ...externalDetails,
        state: normalizeIndianStateName(externalDetails.state || defaultState || 'Uttar Pradesh'),
      };
    }
    return parseFlatAddressToAddressData(value, defaultState);
  };

  const initial = resolveInitial();
  const [state, setState] = useState<string>(initial.state || defaultState || 'Uttar Pradesh');
  const [pincode, setPincode] = useState<string>(initial.pincode);
  const [city, setCity] = useState<string>(initial.city);
  const [areaOrSociety, setAreaOrSociety] = useState<string>(initial.areaOrSociety);
  const [landmark, setLandmark] = useState<string>(initial.landmark);
  const [flatBuilding, setFlatBuilding] = useState<string>(initial.flatBuilding);
  const [streetRoad, setStreetRoad] = useState<string>(initial.areaStreet);
  const [isLookingUpPin, setIsLookingUpPin] = useState<boolean>(false);

  const onChangeRef = useRef(onChangeAddress);
  onChangeRef.current = onChangeAddress;
  const latestPinRef = useRef<string>(initial.pincode);

  // Sync only when externalDetails or value explicitly resets from outside (never on mount!)
  const prevExternalRef = useRef<string>(
    JSON.stringify(externalDetails || null) + '|' + String(value || '')
  );

  useEffect(() => {
    const sig = JSON.stringify(externalDetails || null) + '|' + String(value || '');
    if (sig === prevExternalRef.current) return;
    prevExternalRef.current = sig;

    const currentCombined = formatAddressDataToString(
      {
        country: 'India',
        state,
        pincode,
        city,
        areaOrSociety,
        landmark,
        flatBuilding,
        areaStreet: streetRoad,
        fullAddressString: '',
      },
      variant
    );

    // If external update matches what we just emitted, skip re-hydrating
    if (!externalDetails && value === currentCombined) return;

    const next = resolveInitial();
    setState(next.state || defaultState || 'Uttar Pradesh');
    setPincode(next.pincode);
    setCity(next.city);
    setAreaOrSociety(next.areaOrSociety);
    setLandmark(next.landmark);
    setFlatBuilding(next.flatBuilding);
    setStreetRoad(next.areaStreet);
  }, [externalDetails, value, defaultState]);

  const emitChange = (nextPatch: Partial<{
    state: string;
    pincode: string;
    city: string;
    areaOrSociety: string;
    landmark: string;
    flatBuilding: string;
    streetRoad: string;
  }>) => {
    const nextState = nextPatch.state ?? state;
    const nextPin = nextPatch.pincode ?? pincode;
    const nextCity = nextPatch.city ?? city;
    const nextArea = nextPatch.areaOrSociety ?? areaOrSociety;
    const nextLandmark = nextPatch.landmark ?? landmark;
    const nextFlat = nextPatch.flatBuilding ?? flatBuilding;
    const nextStreet = nextPatch.streetRoad ?? streetRoad;

    const hasMeaningfulInput =
      nextPin.trim().length > 0 ||
      nextCity.trim().length > 0 ||
      nextArea.trim().length > 0 ||
      nextLandmark.trim().length > 0 ||
      nextFlat.trim().length > 0 ||
      nextStreet.trim().length > 0;

    if (!hasMeaningfulInput) {
      const emptyData: AddressData = {
        country: 'India',
        state: nextState,
        pincode: '',
        city: '',
        areaOrSociety: '',
        landmark: '',
        flatBuilding: '',
        areaStreet: '',
        fullAddressString: '',
      };
      onChangeRef.current('', emptyData);
      return;
    }

    const details: AddressData = {
      country: 'India',
      state: nextState,
      pincode: nextPin,
      city: nextCity,
      areaOrSociety: nextArea,
      landmark: nextLandmark,
      flatBuilding: nextFlat,
      areaStreet: nextStreet,
      fullAddressString: '',
    };
    const fullStr = formatAddressDataToString(details, variant);
    details.fullAddressString = fullStr;
    onChangeRef.current(fullStr, details);
  };

  const handlePincodeChange = async (rawPin: string) => {
    if (readOnly) return;
    const cleanPin = rawPin.replace(/\D/g, '').slice(0, 6);
    setPincode(cleanPin);
    latestPinRef.current = cleanPin;
    emitChange({ pincode: cleanPin });

    if (cleanPin.length === 6) {
      let updatedState = state;
      let updatedCity = city;
      const syncResult = lookupPincodeSync(cleanPin);
      if (syncResult) {
        if (syncResult.state) updatedState = syncResult.state;
        if (syncResult.city) updatedCity = syncResult.city;
        setState(updatedState);
        setCity(updatedCity);
        emitChange({ pincode: cleanPin, state: updatedState, city: updatedCity });
      }

      setIsLookingUpPin(true);
      try {
        const asyncResult = await lookupPincodeAsync(cleanPin);
        if (latestPinRef.current === cleanPin && asyncResult) {
          const st = asyncResult.state || updatedState;
          const ct = asyncResult.city || updatedCity;
          setState(st);
          setCity(ct);
          emitChange({ pincode: cleanPin, state: st, city: ct });
        }
      } finally {
        if (latestPinRef.current === cleanPin) {
          setIsLookingUpPin(false);
        }
      }
    } else {
      setIsLookingUpPin(false);
    }
  };

  return (
    <div className={`space-y-3 p-4 bg-slate-50/80 border border-slate-200/90 rounded-2xl ${className}`}>
      <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2">
        <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
        <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
          {label}{' '}
          {required ? (
            <span className="text-red-500 font-bold">*</span>
          ) : (
            <OptionalWord highlight={highlightOptionalWord} className="text-xs" />
          )}
        </span>
      </div>

      {/* 1. State & 2. PIN Code */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            State / Union Territory {required && <span className="text-red-500">*</span>}
          </label>
          <WhiteSelect
            variant="compact"
            value={state}
            onChange={(val) => {
              setState(val);
              emitChange({ state: val });
            }}
            options={[
              ...INDIAN_28_STATES.map((s) => ({
                value: s,
                label: s,
                group: '28 Indian States',
              })),
              ...INDIAN_8_UTS.map((ut) => ({
                value: ut,
                label: ut,
                group: '8 Union Territories',
              })),
            ]}
            aria-label="State or Union Territory"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            PIN Code {required && <span className="text-red-500">*</span>}
          </label>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              readOnly={readOnly}
              tabIndex={readOnly ? -1 : undefined}
              pattern="[0-9]*"
              maxLength={6}
              required={required}
              value={pincode}
              onChange={(e) => handlePincodeChange(e.target.value)}
              placeholder={getPlaceholder('6-Digit PIN Code')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {isLookingUpPin && (
              <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            )}
          </div>
        </div>
      </div>

      {/* 3. City & 4. Area */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            City {required && <span className="text-red-500">*</span>}
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required={required}
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              emitChange({ city: e.target.value });
            }}
            placeholder={getPlaceholder('City / District')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            {variant === 'property' ? 'Society Name / Locality' : 'Area'}{' '}
            {required && <span className="text-red-500">*</span>}
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required={required}
            value={areaOrSociety}
            onChange={(e) => {
              setAreaOrSociety(e.target.value);
              emitChange({ areaOrSociety: e.target.value });
            }}
            placeholder={getPlaceholder(
              variant === 'property'
                ? 'e.g. Gaur City / Sector 62 / Gomti Nagar'
                : 'e.g. Sector / Colony / Mohalla / Village'
            )}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* 5. Landmark */}
      {variant === 'standard' && (
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Landmark <OptionalWord highlight={highlightOptionalWord} />
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            value={landmark}
            onChange={(e) => {
              setLandmark(e.target.value);
              emitChange({ landmark: e.target.value });
            }}
            placeholder={getPlaceholder('e.g. Near Metro Station / City Park')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      )}

      {/* 6. Flat / Building & 7. Street / Road */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            {variant === 'property'
              ? 'House No. / Flat No. / Building No.'
              : 'House No. / Flat No. / Building Name'}{' '}
            {required && <span className="text-red-500">*</span>}
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required={required}
            value={flatBuilding}
            onChange={(e) => {
              setFlatBuilding(e.target.value);
              emitChange({ flatBuilding: e.target.value });
            }}
            placeholder={getPlaceholder('e.g. Flat 304, Tower B')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Street / Road Name {required && <span className="text-red-500">*</span>}
          </label>
          <input
            type="text"
            readOnly={readOnly}
            tabIndex={readOnly ? -1 : undefined}
            required={required}
            value={streetRoad}
            onChange={(e) => {
              setStreetRoad(e.target.value);
              emitChange({ streetRoad: e.target.value });
            }}
            placeholder={getPlaceholder('e.g. MG Road / Main Link Road')}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>
    </div>
  );
};
