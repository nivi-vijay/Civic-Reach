import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Save, UserCheck } from 'lucide-react';
import { LanguageSelector } from './LanguageSelector';
import { INDIAN_STATES, TRANSLATIONS } from '../data/i18n';
import type {
  CitizenProfile,
  IncomeCategory,
  Language,
  OccupationType,
  UserAccount,
} from '../types/scheme';

interface UserProfileViewProps {
  user: UserAccount | null;
  authToken: string | null;
  language: Language;
  guestProfile: CitizenProfile;
  onProfileSaved: (nextProfile: CitizenProfile, nextLang: Language, updatedUser?: UserAccount) => void;
  onOpenAuth: () => void;
}

const OCCUPATION_KEYS: OccupationType[] = [
  'student',
  'farmer',
  'worker',
  'salaried',
  'business',
  'homemaker',
  'jobseeker',
  'senior',
];

const INCOME_KEYS: IncomeCategory[] = [
  'below_1l',
  '1l_to_2_5l',
  '2_5l_to_5l',
  '5l_to_8l',
  'above_8l',
];

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  user,
  authToken,
  language,
  guestProfile,
  onProfileSaved,
  onOpenAuth,
}) => {
  const [name, setName] = useState(user?.name ?? '');
  const [prefLang, setPrefLang] = useState<Language>(user?.preferredLanguage ?? language);
  const [profile, setProfile] = useState<CitizenProfile>(user?.profile ?? guestProfile);
  const [isSaving, setIsSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const t = TRANSLATIONS[prefLang] ?? TRANSLATIONS[language];

  const isProfileBlank =
    profile.age === '' &&
    profile.occupation === '' &&
    profile.location.trim() === '' &&
    profile.incomeCategory === '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    if (!user || !authToken) {
      onProfileSaved(profile, prefLang);
      setSavedMsg(t.profileView.savedSuccess);
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name,
          preferredLanguage: prefLang,
          profile,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to save profile right now.');
      }
      const updatedUser = data.user as UserAccount;
      onProfileSaved(updatedUser.profile, updatedUser.preferredLanguage, updatedUser);
      setSavedMsg(t.profileView.savedSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile right now.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="bg-white/95 backdrop-blur-sm border border-slate-200/90 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
              <UserCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                {user ? user.name : t.profileView.guestTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                {user
                  ? `${user.email} · ${t.profileView.joined} ${new Date(user.createdAt).toLocaleDateString()}`
                  : t.profileView.guestSubtitle}
              </p>
            </div>
          </div>

          {!user && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.loginRegister}
            </button>
          )}
        </div>

        {isProfileBlank && !savedMsg && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 flex items-start gap-2.5 text-xs sm:text-sm text-blue-900">
            <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t.profileView.incompleteHint}</span>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2.5 text-sm text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {savedMsg && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-start gap-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{savedMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          {user && (
            <div>
              <label htmlFor="profile-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.auth.fullName}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={1}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-age" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.form.age}
              </label>
              <input
                id="profile-age"
                type="number"
                min={1}
                max={110}
                value={profile.age}
                placeholder={t.form.agePlaceholder}
                onChange={(e) => {
                  const val = e.target.value;
                  setProfile({
                    ...profile,
                    age: val === '' ? '' : Math.max(1, Math.min(110, Number(val) || 1)),
                  });
                }}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="profile-occ" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.form.occupation}
              </label>
              <select
                id="profile-occ"
                value={profile.occupation}
                onChange={(e) =>
                  setProfile({ ...profile, occupation: e.target.value as OccupationType | '' })
                }
                className={`w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl ${
                  profile.occupation === '' ? 'text-slate-400' : 'text-slate-900'
                }`}
              >
                <option value="">{t.form.occupationPlaceholder}</option>
                {OCCUPATION_KEYS.map((occ) => (
                  <option key={occ} value={occ} className="text-slate-900">
                    {t.occupations[occ]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-loc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.form.location}
              </label>
              <input
                id="profile-loc"
                type="text"
                list="profile-locations"
                maxLength={120}
                value={profile.location}
                placeholder={t.form.locationPlaceholder}
                onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400"
              />
              <datalist id="profile-locations">
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="profile-inc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.form.income}
              </label>
              <select
                id="profile-inc"
                value={profile.incomeCategory}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    incomeCategory: e.target.value as IncomeCategory | '',
                  })
                }
                className={`w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl ${
                  profile.incomeCategory === '' ? 'text-slate-400' : 'text-slate-900'
                }`}
              >
                <option value="">{t.form.incomePlaceholder}</option>
                {INCOME_KEYS.map((inc) => (
                  <option key={inc} value={inc} className="text-slate-900">
                    {t.incomes[inc]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t.profileView.preferredLang}
            </span>
            <LanguageSelector
              language={prefLang}
              location={profile.location}
              onChange={setPrefLang}
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-6 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{isSaving ? t.profileView.saving : t.profileView.saveProfile}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
