import { useState } from 'react';
import { Award, Building2, Check, PlaySquare, TrendingUp, X } from 'lucide-react';
import { MILESTONES, STUDIO_LEVELS } from '../data/catalog';
import { formatCompactArabicNumber } from '../game/economy';
import type { GameState } from '../types/game';

interface ChannelModalProps {
  state: GameState;
  onUpgradeStudio: () => { ok: true } | { ok: false; errorAr: string };
  onClose: () => void;
}

export function ChannelModal({ state, onUpgradeStudio, onClose }: ChannelModalProps) {
  const [tab, setTab] = useState<'videos' | 'milestones' | 'studio'>('videos');
  const [msg, setMsg] = useState<string | null>(null);

  const handleUpgrade = () => {
    const res = onUpgradeStudio();
    if (!res.ok) {
      setMsg(res.errorAr);
    } else {
      setMsg('مبارك! تم الانتقال إلى الاستوديو الأكبر وتجهيزه!');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="إحصائيات القناة وترقية الاستوديو"
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <PlaySquare className="w-5 h-5 text-red-500" />
            <div>
              <h2 className="text-base md:text-lg font-bold">{state.channelName}</h2>
              <div className="text-xs text-slate-400">
                {formatCompactArabicNumber(state.subscribers)} مشترك ·{' '}
                {formatCompactArabicNumber(state.totalViews)} مشاهدة · اليوم {state.day}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة القناة"
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-slate-800 bg-slate-950/40">
          <button
            type="button"
            onClick={() => setTab('videos')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              tab === 'videos' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>سجل الفيديوهات ({state.videos.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('milestones')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              tab === 'milestones' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>الدروع والإنجازات</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('studio')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              tab === 'studio' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>ترقية الاستوديو</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {tab === 'videos' && (
            <>
              {state.videos.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  لم تنشر أي فيديو بعد. اضغط على "إنتاج فيديو" لبدء مسيرتك!
                </div>
              ) : (
                [...state.videos].reverse().map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-950/70 border border-slate-800"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-100">{v.titleAr}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {v.categoryAr} · اليوم {v.day} · جودة {v.qualityScore}/100 · {v.resolution || '720p'}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-mono-nums">
                      <span className="text-cyan-400">{formatCompactArabicNumber(v.views)} مشاهدة</span>
                      <span className="text-amber-400">+{formatCompactArabicNumber(v.subsGained)} مشترك</span>
                      <span className="text-emerald-400 font-bold">+${v.revenue}</span>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'milestones' && (
            <div className="space-y-3">
              {MILESTONES.map((m) => {
                const reached = state.subscribers >= m.subs;
                return (
                  <div
                    key={m.subs}
                    className={`flex items-center justify-between gap-3 p-4 rounded-lg border ${
                      reached
                        ? 'bg-emerald-950/30 border-emerald-700/60'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-100">{m.titleAr}</div>
                      <div className="text-xs text-slate-400 mt-0.5">{m.rewardNoteAr}</div>
                    </div>
                    <div className="shrink-0 text-xs font-bold">
                      {reached ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <Check className="w-4 h-4" />
                          <span>مكتمل</span>
                        </span>
                      ) : (
                        <span className="font-mono-nums text-slate-400">
                          {formatCompactArabicNumber(state.subscribers)} / {formatCompactArabicNumber(m.subs)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'studio' && (
            <div className="space-y-3">
              {msg && (
                <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200">
                  {msg}
                </div>
              )}
              {STUDIO_LEVELS.map((st) => {
                const isCurrent = state.studioLevel === st.level;
                const isOwned = state.studioLevel >= st.level;
                const isNext = state.studioLevel + 1 === st.level;
                return (
                  <div
                    key={st.level}
                    className={`p-4 rounded-lg border flex flex-wrap items-center justify-between gap-4 ${
                      isCurrent
                        ? 'bg-amber-500/10 border-amber-500/70'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1 max-w-md">
                      <div className="text-sm font-bold text-slate-100">
                        المستوى {st.level}: {st.nameAr}
                      </div>
                      <div className="text-xs text-slate-400">{st.descriptionAr}</div>
                      {st.upgradeCost > 0 && (
                        <div className="text-xs text-slate-300 font-mono-nums">
                          التكلفة: ${st.upgradeCost.toLocaleString('en-US')} · يتطلب{' '}
                          {formatCompactArabicNumber(st.requiredSubs)} مشترك
                        </div>
                      )}
                    </div>
                    <div>
                      {isCurrent ? (
                        <span className="text-xs font-bold text-emerald-400">الاستوديو الحالي</span>
                      ) : isOwned ? (
                        <span className="text-xs text-slate-400">تم التجاوز</span>
                      ) : isNext ? (
                        <button
                          type="button"
                          onClick={handleUpgrade}
                          className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          الانتقال للاستوديو (${st.upgradeCost.toLocaleString('en-US')})
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">افتح المستوى السابق أولاً</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
