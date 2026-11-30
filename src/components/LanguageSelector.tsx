import React from 'react';
import { Globe } from 'lucide-react';
import {
  getOtherLanguages,
  getShortlistedLanguages,
  LANGUAGE_MAP,
} from '../data/languages';
import type { Language } from '../types/scheme';

interface LanguageSelectorProps {
  language: Language;
  location: string;
  onChange: (lang: Language) => void;
  compact?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  language,
  location,
  onChange,
  compact = false,
}) => {
  const shortlisted = getShortlistedLanguages(location);
  const others = getOtherLanguages(shortlisted);
  const otherIndian = others.filter((l) => l.group === 'indian');
  const otherGlobal = others.filter((l) => l.group === 'global');
  const isSelectedInOther = others.some((l) => l.code === language);

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      {/* Shortlisted Quick Buttons: Always English + Hindi + Regional Language(s) based on state */}
      <div
        role="group"
        aria-label="Shortlisted languages"
        className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg"
      >
        {shortlisted.map((opt) => {
          const active = language === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => onChange(opt.code)}
              title={`${opt.englishName} (${opt.nativeName})`}
              className={`min-h-[30px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {compact ? opt.shortLabel : opt.nativeName}
            </button>
          );
        })}
      </div>

      {/* Worldwide / All Other Languages Dropdown */}
      <div className="relative inline-flex items-center">
        <Globe
          className="w-3.5 h-3.5 text-slate-500 absolute left-2 pointer-events-none"
          aria-hidden="true"
        />
        <select
          aria-label="Choose any comfortable language"
          value={isSelectedInOther ? language : ''}
          onChange={(e) => {
            const val = e.target.value as Language | '';
            if (val) onChange(val);
          }}
          className={`min-h-[34px] pl-7 pr-2 py-1 text-xs font-medium border rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 ${
            isSelectedInOther
              ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <option value="" disabled>
            {isSelectedInOther
              ? LANGUAGE_MAP[language].nativeName
              : compact
                ? 'More'
                : 'More Languages'}
          </option>
          <optgroup
            label={
              location.trim()
                ? `Shortlisted (${location.trim()})`
                : 'Common (English & Hindi)'
            }
          >
            {shortlisted.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.nativeName} ({opt.englishName})
              </option>
            ))}
          </optgroup>
          {otherIndian.length > 0 && (
            <optgroup label="Indian Regional Languages">
              {otherIndian.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName} ({opt.englishName})
                </option>
              ))}
            </optgroup>
          )}
          {otherGlobal.length > 0 && (
            <optgroup label="International Languages">
              {otherGlobal.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName} ({opt.englishName})
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
    </div>
  );
};
