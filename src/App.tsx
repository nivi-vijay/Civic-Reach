import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  CheckSquare,
  CircleUser,
  HelpCircle,
  LogOut,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { LanguageSelector } from './components/LanguageSelector';
import { SchemeDetailModal } from './components/SchemeDetailModal';
import { UserProfileView } from './components/UserProfileView';
import { INDIAN_STATES, TRANSLATIONS } from './data/i18n';
import type {
  AuthResponse,
  CitizenProfile,
  DiscoverResponse,
  IncomeCategory,
  Language,
  OccupationType,
  SchemeItem,
  UserAccount,
} from './types/scheme';

const TOKEN_STORAGE_KEY = 'civic_reach_token';

type AppScreen = 'auth' | 'dashboard' | 'profile';
type TableViewMode = 'matched' | 'saved';

const DEFAULT_PROFILE: CitizenProfile = {
  age: '',
  occupation: '',
  location: '',
  incomeCategory: '',
};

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

const LOCATION_SUGGESTIONS = [
  ...INDIAN_STATES,
  'Chennai, Tamil Nadu',
  'Coimbatore, Tamil Nadu',
  'Madurai, Tamil Nadu',
  'Tiruchirappalli, Tamil Nadu',
  'Salem, Tamil Nadu',
  'Bengaluru, Karnataka',
  'Hyderabad, Telangana',
  'Mumbai, Maharashtra',
];

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('auth');
  const [language, setLanguage] = useState<Language>('en');

  const [authReady, setAuthReady] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<UserAccount | null>(null);

  const [profile, setProfile] = useState<CitizenProfile>(DEFAULT_PROFILE);
  const [schemes, setSchemes] = useState<SchemeItem[] | null>(null);
  const [summary, setSummary] = useState<string>('');
  const [savedSchemes, setSavedSchemes] = useState<SchemeItem[]>([]);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});

  const [tableMode, setTableMode] = useState<TableViewMode>('matched');
  const [levelFilter, setLevelFilter] = useState<'all' | 'Central' | 'State'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedScheme, setSelectedScheme] = useState<SchemeItem | null>(null);

  const t = TRANSLATIONS[language];

  useEffect(() => {
    let active = true;
    const loadSession = async () => {
      if (!authToken) {
        if (active) setAuthReady(true);
        return;
      }
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          throw new Error('Session expired');
        }
        const data = (await res.json()) as { user: UserAccount };
        if (!active) return;
        setUser(data.user);
        setProfile(data.user.profile);
        setLanguage(data.user.preferredLanguage);
        setSavedSchemes(data.user.savedSchemes || []);
        setCheckedDocs(data.user.checkedDocs || {});
        setScreen('dashboard');
      } catch {
        if (!active) return;
        try {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        setAuthToken(null);
        setUser(null);
      } finally {
        if (active) setAuthReady(true);
      }
    };

    void loadSession();
    return () => {
      active = false;
    };
  }, [authToken]);

  const handleAuthSuccess = (authData: AuthResponse) => {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, authData.token);
    } catch {
      // ignore storage errors
    }
    setAuthToken(authData.token);
    setUser(authData.user);
    setProfile(authData.user.profile);
    setLanguage(authData.user.preferredLanguage);
    setSavedSchemes(authData.user.savedSchemes || []);
    setCheckedDocs(authData.user.checkedDocs || {});
    setError(null);
    setScreen('dashboard');
  };

  const handleSignOut = async () => {
    const tokenToRevoke = authToken;
    try {
      if (tokenToRevoke) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      }
    } catch {
      // ignore network error during logout
    } finally {
      try {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      setAuthToken(null);
      setUser(null);
      setSavedSchemes([]);
      setCheckedDocs({});
      setSchemes(null);
      setSummary('');
      setProfile(DEFAULT_PROFILE);
      setScreen('auth');
    }
  };

  const syncUserState = async (payload: {
    preferredLanguage?: Language;
    savedSchemes?: SchemeItem[];
    checkedDocs?: Record<string, boolean>;
  }) => {
    if (!authToken || !user) return;
    try {
      await fetch('/api/user/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      // ignore background sync failures
    }
  };

  const runDiscovery = async (targetProfile: CitizenProfile, targetLang: Language) => {
    if (
      targetProfile.age === '' ||
      typeof targetProfile.age !== 'number' ||
      !targetProfile.occupation ||
      !targetProfile.location.trim() ||
      !targetProfile.incomeCategory
    ) {
      setError(TRANSLATIONS[targetLang].dashboard.fillAllError);
      return;
    }

    setIsLoading(true);
    setError(null);
    setTableMode('matched');

    try {
      const res = await fetch('/api/schemes/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: targetProfile, language: targetLang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not fetch eligible schemes.');
      }
      const typed = data as DiscoverResponse;
      setSchemes(typed.schemes || []);
      setSummary(typed.summary || '');
      setLevelFilter('all');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch schemes right now.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLanguageChange = (nextLang: Language) => {
    if (nextLang === language) return;
    setLanguage(nextLang);
    void syncUserState({ preferredLanguage: nextLang });
    if (schemes !== null && screen === 'dashboard') {
      runDiscovery(profile, nextLang);
    }
  };

  const handleToggleSave = (scheme: SchemeItem) => {
    const exists = savedSchemes.some((s) => s.id === scheme.id);
    const nextSaved = exists
      ? savedSchemes.filter((s) => s.id !== scheme.id)
      : [scheme, ...savedSchemes];
    setSavedSchemes(nextSaved);
    void syncUserState({ savedSchemes: nextSaved });
  };

  const handleToggleDoc = (schemeId: string, docName: string) => {
    const key = `${schemeId}::${docName}`;
    const nextDocs = {
      ...checkedDocs,
      [key]: !checkedDocs[key],
    };
    setCheckedDocs(nextDocs);
    void syncUserState({ checkedDocs: nextDocs });
  };

  const savedIds = useMemo(
    () => new Set(savedSchemes.map((s) => s.id)),
    [savedSchemes]
  );
  const checkedDocCount = useMemo(
    () => Object.values(checkedDocs).filter(Boolean).length,
    [checkedDocs]
  );

  const activeRows = useMemo(() => {
    const base = tableMode === 'saved' ? savedSchemes : schemes ?? [];
    if (levelFilter === 'all') return base;
    return base.filter((s) => s.level === levelFilter);
  }, [tableMode, savedSchemes, schemes, levelFilter]);

  if (!authReady) {
    return (
      <div
        className="min-h-dvh flex items-center justify-center text-slate-700"
        style={{ backgroundColor: '#EFF4FA' }}
      >
        <div className="bg-white/90 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-medium shadow-xs">
          Loading Civic Reach...
        </div>
      </div>
    );
  }

  if (screen === 'auth') {
    return (
      <AuthScreen
        language={language}
        onChangeLanguage={setLanguage}
        onAuthSuccess={handleAuthSuccess}
        onContinueGuest={() => setScreen('dashboard')}
      />
    );
  }

  const renderMatchCell = (matchLevel: SchemeItem['matchLevel']) => {
    if (matchLevel === 'Strong Match') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {t.results.matchLabels['Strong Match']}
        </span>
      );
    }
    if (matchLevel === 'Likely Eligible') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {t.results.matchLabels['Likely Eligible']}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {t.results.matchLabels['Verify Criteria']}
      </span>
    );
  };

  return (
    <div
      className="min-h-dvh flex flex-col text-slate-900 relative"
      style={{
        backgroundColor: '#EFF4FA',
        backgroundImage: `
          radial-gradient(at 12% 8%, rgba(37, 99, 235, 0.11) 0px, transparent 48%),
          radial-gradient(at 88% 15%, rgba(14, 165, 233, 0.09) 0px, transparent 45%),
          radial-gradient(at 78% 88%, rgba(16, 185, 129, 0.08) 0px, transparent 50%),
          radial-gradient(rgba(15, 23, 42, 0.055) 1px, transparent 1px)
        `,
        backgroundSize: '100% 100%, 100% 100%, 100% 100%, 24px 24px',
      }}
    >
      {/* Clean App Header */}
      <header className="w-full border-b border-slate-200/75 bg-white/85 backdrop-blur-md sticky top-0 z-30">
        <div className="w-full px-4 sm:px-6 min-h-14 py-2 flex items-center justify-between gap-3">
          <div className="hidden xl:block w-[124px] shrink-0" aria-hidden="true" />

          <div className="flex-1 min-w-0 max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {/* Left: Brand + Primary Navigation */}
            <div className="flex items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={() => setScreen('dashboard')}
                className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.brand}
              </button>

              <span className="hidden sm:block h-5 w-px bg-slate-200" aria-hidden="true" />

              <nav aria-label="App navigation" className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setScreen('dashboard')}
                  className={`min-h-[34px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center whitespace-nowrap transition-colors cursor-pointer ${
                    screen === 'dashboard'
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {t.nav.dashboard}
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('profile')}
                  className={`min-h-[34px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    screen === 'profile'
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <CircleUser className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.nav.profile}</span>
                </button>
              </nav>
            </div>

            {/* Language Selector kept in previous position */}
            <LanguageSelector
              language={language}
              location={profile.location}
              compact
              onChange={handleLanguageChange}
            />
          </div>

          {/* Top-Right-Most Corner: Sign Out / Login */}
          <div className="shrink-0 xl:w-[124px] flex justify-end">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.nav.signOut}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setScreen('auth')}
                className="min-h-[34px] px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {t.nav.loginRegister}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {screen === 'profile' ? (
          <UserProfileView
            key={user?.id ?? 'guest'}
            user={user}
            authToken={authToken}
            language={language}
            guestProfile={profile}
            onProfileSaved={(nextProfile, nextLang, updatedUser) => {
              setProfile(nextProfile);
              setLanguage(nextLang);
              if (updatedUser) setUser(updatedUser);
            }}
            onOpenAuth={() => setScreen('auth')}
          />
        ) : (
          <>
            {/* Dashboard Greeting + Summary Strip */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {user
                    ? `${t.dashboard.welcomePrefix}, ${user.name}`
                    : t.dashboard.guestTitle}
                </h1>
                <p className="mt-1 text-sm text-slate-600">{t.dashboard.subtitle}</p>
              </div>

              {/* Compact Dashboard Stats */}
              <div className="grid grid-cols-3 gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setTableMode('saved')}
                  className="bg-white/90 border border-slate-200/90 rounded-xl px-4 py-2.5 text-left hover:border-blue-300 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                    {t.dashboard.savedCount}
                  </p>
                  <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {savedSchemes.length}
                  </p>
                </button>

                <div className="bg-white/90 border border-slate-200/90 rounded-xl px-4 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                    {t.dashboard.matchesCount}
                  </p>
                  <p className="font-mono text-lg font-bold text-blue-700 tabular-nums">
                    {schemes ? schemes.length : '—'}
                  </p>
                </div>

                <div className="bg-white/90 border border-slate-200/90 rounded-xl px-4 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                    {t.dashboard.docsReady}
                  </p>
                  <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums flex items-center gap-1">
                    <CheckSquare className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    {checkedDocCount}
                  </p>
                </div>
              </div>
            </div>

            {/* Clean 4-Input Card */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runDiscovery(profile, language);
              }}
              className="bg-white/95 backdrop-blur-sm border border-slate-200/90 rounded-2xl shadow-sm p-5 sm:p-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label
                    htmlFor="input-age"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {t.form.age}
                  </label>
                  <input
                    id="input-age"
                    type="number"
                    min={1}
                    max={110}
                    required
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
                  <label
                    htmlFor="input-occupation"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {t.form.occupation}
                  </label>
                  <select
                    id="input-occupation"
                    required
                    value={profile.occupation}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        occupation: e.target.value as OccupationType | '',
                      })
                    }
                    className={`w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 ${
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
                  <label
                    htmlFor="input-location"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {t.form.location}
                  </label>
                  <input
                    id="input-location"
                    type="text"
                    required
                    list="indian-locations"
                    value={profile.location}
                    onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                    placeholder={t.form.locationPlaceholder}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  />
                  <datalist id="indian-locations">
                    {LOCATION_SUGGESTIONS.map((loc) => (
                      <option key={loc} value={loc} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="input-income"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {t.form.income}
                  </label>
                  <select
                    id="input-income"
                    required
                    value={profile.incomeCategory}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        incomeCategory: e.target.value as IncomeCategory | '',
                      })
                    }
                    className={`w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 ${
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

              <div className="mt-6 flex justify-center">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full sm:w-auto min-h-[44px] px-8 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isLoading ? t.dashboard.searching : t.dashboard.submit}</span>
                </button>
              </div>
            </form>

            {/* Error Banner */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 text-sm text-red-800">
                <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-medium">{error}</p>
              </div>
            )}

            {/* Loading Skeleton */}
            {isLoading && (
              <div className="bg-white/95 backdrop-blur-sm border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 bg-blue-50/60">
                  <p className="text-sm font-semibold text-blue-900">{t.results.loadingTitle}</p>
                  <p className="mt-0.5 text-xs text-blue-800">{t.results.loadingDesc}</p>
                </div>
                <div className="divide-y divide-slate-100 p-6 space-y-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="grid grid-cols-4 gap-4 py-2 animate-pulse">
                      <div className="h-4 bg-slate-200 rounded col-span-2" />
                      <div className="h-4 bg-slate-100 rounded" />
                      <div className="h-4 bg-slate-100 rounded" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Results / Saved Schemes Table */}
            {!isLoading && (schemes !== null || tableMode === 'saved' || savedSchemes.length > 0) && (
              <section className="bg-white/95 backdrop-blur-sm border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setTableMode('matched')}
                        className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          tableMode === 'matched'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {t.results.matchedTitle} {schemes ? `(${schemes.length})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTableMode('saved')}
                        className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                          tableMode === 'saved'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {t.results.savedTitle} ({savedSchemes.length})
                      </button>
                    </div>
                  </div>

                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl shrink-0 self-start sm:self-center">
                    {(
                      [
                        ['all', t.results.allLevels],
                        ['Central', t.results.centralOnly],
                        ['State', t.results.stateOnly],
                      ] as const
                    ).map(([lvl, label]) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLevelFilter(lvl)}
                        className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          levelFilter === lvl
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {tableMode === 'matched' && summary && (
                  <div className="px-5 sm:px-6 py-3 bg-slate-50/70 border-b border-slate-100 text-xs sm:text-sm text-slate-700 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{summary}</span>
                  </div>
                )}

                {activeRows.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-600">
                    {tableMode === 'saved' ? t.results.emptySaved : t.results.emptySearch}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                          <th className="py-3.5 px-5 sm:px-6">{t.results.colName}</th>
                          <th className="py-3.5 px-4">{t.results.colType}</th>
                          <th className="py-3.5 px-4">{t.results.colBenefit}</th>
                          <th className="py-3.5 px-4">{t.results.colEligibility}</th>
                          <th className="py-3.5 px-5 sm:px-6 text-right">{t.results.colActions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {activeRows.map((scheme) => {
                          const isSaved = savedIds.has(scheme.id);
                          return (
                            <tr
                              key={scheme.id}
                              onClick={() => setSelectedScheme(scheme)}
                              className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                            >
                              <td className="py-4 px-5 sm:px-6 max-w-xs">
                                <p className="font-display font-semibold text-slate-900 leading-snug">
                                  {scheme.name}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                                  {scheme.department}
                                </p>
                              </td>

                              <td className="py-4 px-4 whitespace-nowrap text-xs text-slate-600">
                                <span className="font-medium text-slate-800">
                                  {t.results.levelLabels[scheme.level]}
                                </span>
                                <span className="mx-1.5 text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                                <span>{scheme.category}</span>
                              </td>

                              <td className="py-4 px-4 max-w-xs">
                                <span className="font-mono text-xs font-medium text-blue-800 tabular-nums leading-relaxed">
                                  {scheme.benefitHeadline}
                                </span>
                              </td>

                              <td className="py-4 px-4">{renderMatchCell(scheme.matchLevel)}</td>

                              <td className="py-4 px-5 sm:px-6 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleSave(scheme);
                                    }}
                                    aria-label={isSaved ? t.results.saved : t.results.save}
                                    className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                                      isSaved
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                    }`}
                                  >
                                    <Bookmark
                                      className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                                      aria-hidden="true"
                                    />
                                    <span className="hidden md:inline">
                                      {isSaved ? t.results.saved : t.results.save}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedScheme(scheme);
                                    }}
                                    className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                                  >
                                    <span>{t.results.viewGuide}</span>
                                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Scheme Detail Modal */}
      <SchemeDetailModal
        t={t}
        language={language}
        scheme={selectedScheme}
        profile={profile}
        checkedDocs={checkedDocs}
        onToggleDoc={handleToggleDoc}
        onClose={() => setSelectedScheme(null)}
      />
    </div>
  );
}
