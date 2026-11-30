import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Info,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { LanguageSelector } from './LanguageSelector';
import type { Translations } from '../data/i18n';
import type {
  CitizenProfile,
  ExplainResponse,
  Language,
  SchemeChatMessage,
  SchemeItem,
} from '../types/scheme';

interface SchemeDetailModalProps {
  t: Translations;
  language: Language;
  scheme: SchemeItem | null;
  profile: CitizenProfile;
  checkedDocs: Record<string, boolean>;
  onToggleDoc: (schemeId: string, docName: string) => void;
  onClose: () => void;
}

export const SchemeDetailModal: React.FC<SchemeDetailModalProps> = ({
  t,
  language,
  scheme,
  profile,
  checkedDocs,
  onToggleDoc,
  onClose,
}) => {
  const [aiExplanation, setAiExplanation] = useState<ExplainResponse | null>(null);
  const [explainLang, setExplainLang] = useState<Language>(language);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<SchemeChatMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  useEffect(() => {
    setAiExplanation(null);
    setExplainLang(language);
    setExplainError(null);
    setMessages([]);
    setQuestion('');
    setAskError(null);
  }, [scheme?.id, language]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (scheme) {
      window.addEventListener('keydown', onKeyDown);
    }
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scheme, onClose]);

  if (!scheme) return null;

  const activeExplanation = aiExplanation?.simpleExplanation ?? scheme.simpleExplanation;
  const activeBreakdown = aiExplanation?.eligibilityBreakdown ?? scheme.eligibilityBreakdown;
  const activeDocs = aiExplanation?.requiredDocuments ?? scheme.requiredDocuments;
  const activeSteps = aiExplanation?.applicationSteps ?? scheme.applicationSteps;
  const readyCount = activeDocs.filter((doc) => checkedDocs[`${scheme.id}::${doc}`]).length;

  const handleSimplifyOrTranslate = async (
    targetLang: Language,
    simplifyLevel: 'standard' | 'very_simple'
  ) => {
    setIsExplaining(true);
    setExplainError(null);
    try {
      const res = await fetch('/api/schemes/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scheme,
          profile,
          language: targetLang,
          simplifyLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not simplify explanation.');
      setAiExplanation(data as ExplainResponse);
      setExplainLang(targetLang);
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Unable to generate explanation.');
    } finally {
      setIsExplaining(false);
    }
  };

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || isAsking) return;

    const nextHistory: SchemeChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setQuestion('');
    setIsAsking(true);
    setAskError(null);

    try {
      const res = await fetch('/api/schemes/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scheme,
          profile,
          question: trimmed,
          history: messages,
          language: explainLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not answer your question.');
      setMessages([...nextHistory, { role: 'assistant', text: data.answer }]);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to answer right now.');
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-scheme-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-800">
                {t.results.levelLabels[scheme.level]}
              </span>
              <span aria-hidden="true">·</span>
              <span>{scheme.category}</span>
            </div>
            <h2
              id="modal-scheme-title"
              className="mt-1 font-display text-xl font-bold text-slate-900 leading-snug"
            >
              {scheme.name}
            </h2>
            <p className="mt-1 font-mono text-xs sm:text-sm font-semibold text-blue-800 tabular-nums">
              {scheme.benefitHeadline}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.drawer.close}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick Simplify / Multi-Language Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={isExplaining}
              onClick={() => handleSimplifyOrTranslate(explainLang, 'very_simple')}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {isExplaining ? t.drawer.simplifying : t.drawer.simplifyFurther}
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-slate-600">{t.drawer.translateLabel}</span>
              <LanguageSelector
                language={explainLang}
                location={profile.location}
                compact
                onChange={(nextLang) => {
                  if (!isExplaining) {
                    handleSimplifyOrTranslate(nextLang, 'standard');
                  }
                }}
              />
            </div>
          </div>

          {explainError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {explainError}
            </p>
          )}

          {/* Plain-Language Overview */}
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              {t.drawer.simpleExplanation}
            </h3>
            <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{activeExplanation}</p>
            {aiExplanation?.eligibilitySummary && (
              <p className="mt-3 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 leading-relaxed">
                {aiExplanation.eligibilitySummary}
              </p>
            )}
            {aiExplanation?.helpfulTip && (
              <div className="mt-3 flex items-start gap-2 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <span className="font-semibold">{t.drawer.helpfulTip}: </span>
                  <span>{aiExplanation.helpfulTip}</span>
                </div>
              </div>
            )}
          </div>

          {/* Eligibility Breakdown */}
          <div className="pt-5 border-t border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {t.drawer.eligibilityTitle}
            </h3>
            <ul className="mt-2.5 divide-y divide-slate-100">
              {activeBreakdown.map((item, idx) => (
                <li key={idx} className="py-2.5 flex items-start gap-2.5">
                  {item.status === 'met' && (
                    <CheckCircle2
                      className="w-4 h-4 mt-0.5 text-emerald-700 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {item.status === 'check' && (
                    <AlertCircle
                      className="w-4 h-4 mt-0.5 text-amber-700 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {item.status === 'info' && (
                    <Info className="w-4 h-4 mt-0.5 text-blue-700 shrink-0" aria-hidden="true" />
                  )}
                  <div className="text-sm">
                    <p className="font-medium text-slate-900">{item.criterion}</p>
                    <p className="mt-0.5 text-slate-600">{item.userStatus}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Documents Checklist */}
          <div className="pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {t.drawer.documentsTitle}
              </h3>
              <span className="font-mono text-xs font-semibold text-blue-800 tabular-nums">
                {readyCount}/{activeDocs.length} {t.drawer.documentsProgress}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeDocs.map((doc) => {
                const key = `${scheme.id}::${doc}`;
                const checked = Boolean(checkedDocs[key]);
                return (
                  <label
                    key={doc}
                    className={`min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer transition-colors text-xs sm:text-sm ${
                      checked
                        ? 'bg-emerald-50/70 border-emerald-200 text-slate-900'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleDoc(scheme.id, doc)}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                    />
                    <span className={checked ? 'line-through text-slate-500' : ''}>{doc}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Application Steps */}
          <div className="pt-5 border-t border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">{t.drawer.stepsTitle}</h3>
            <ol className="mt-3 space-y-3">
              {activeSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2 py-1 tabular-nums shrink-0 mt-0.5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="text-sm">
                    <p className="font-semibold text-slate-900">{step.stepTitle}</p>
                    <p className="mt-0.5 text-slate-600 leading-relaxed">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 text-xs text-slate-700">
                <Building2 className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{scheme.offlineOption}</span>
              </div>

              <a
                href={
                  /^https?:\/\//i.test(scheme.officialPortalUrl)
                    ? scheme.officialPortalUrl
                    : 'https://www.myscheme.gov.in'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <span>{t.drawer.officialPortal}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Ask AI About This Scheme */}
          <div className="pt-5 border-t border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">{t.drawer.askTitle}</h3>

            {messages.length > 0 && (
              <div className="mt-3 space-y-2.5">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`text-sm rounded-xl px-3.5 py-2.5 leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-50 text-slate-900 border border-blue-100 ml-8'
                        : 'bg-slate-50 text-slate-800 border border-slate-200 mr-8'
                    }`}
                  >
                    {msg.text}
                  </div>
                ))}
              </div>
            )}

            {askError && (
              <p className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {askError}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(question);
              }}
              className="mt-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t.drawer.askPlaceholder}
                className="flex-1 min-h-[42px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
              <button
                type="submit"
                disabled={isAsking || !question.trim()}
                className="min-h-[42px] px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-blue-300 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isAsking ? t.drawer.asking : t.drawer.askButton}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
