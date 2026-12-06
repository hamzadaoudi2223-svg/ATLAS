import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clapperboard,
  DollarSign,
  Film,
  HardDrive,
  Heart,
  Sparkles,
  Trash2,
  TrendingUp,
  UploadCloud,
  Users,
  Video,
  X,
} from 'lucide-react';
import { VIDEO_TOPICS } from '../data/catalog';
import {
  calculateEditDurationSeconds,
  computeSetupMetrics,
  formatCompactArabicNumber,
  formatRamLabel,
} from '../game/economy';
import type { GameState, PublishedVideo, VideoTopic } from '../types/game';

interface VideoStudioModalProps {
  state: GameState;
  onStartWorking: () => void;
  onFreeStorageSpace: () => void;
  onFinishVideo: (topic: VideoTopic) => PublishedVideo;
  onClose: () => void;
}

type Phase = 'pick' | 'recording' | 'editing' | 'uploading' | 'result';

export function VideoStudioModal({
  state,
  onStartWorking,
  onFreeStorageSpace,
  onFinishVideo,
  onClose,
}: VideoStudioModalProps) {
  const [phase, setPhase] = useState<Phase>('pick');
  const [selectedTopic, setSelectedTopic] = useState<VideoTopic>(VIDEO_TOPICS[0]);
  const [progress, setProgress] = useState(0);
  const [resultVideo, setResultVideo] = useState<PublishedVideo | null>(null);

  const metrics = computeSetupMetrics(state.equipped, state.brokenSlots, state.studioLevel);
  const editDuration = calculateEditDurationSeconds(selectedTopic, metrics);
  const storageFull = state.videos.length >= metrics.maxVideosStored;

  useEffect(() => {
    if (phase !== 'recording' && phase !== 'editing' && phase !== 'uploading') return;

    const totalMs =
      phase === 'recording'
        ? 1200
        : phase === 'editing'
          ? editDuration * 1000
          : metrics.uploadDurationSeconds * 1000;

    const start = performance.now();
    let raf = 0;

    const step = () => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      setProgress(pct);
      if (pct < 100) {
        raf = requestAnimationFrame(step);
      } else if (phase === 'recording') {
        setProgress(0);
        setPhase('editing');
      } else if (phase === 'editing') {
        setProgress(0);
        setPhase('uploading');
      } else {
        const published = onFinishVideo(selectedTopic);
        setResultVideo(published);
        setPhase('result');
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, editDuration, metrics.uploadDurationSeconds, selectedTopic, onFinishVideo]);

  const startProduction = (topic: VideoTopic) => {
    if (storageFull) return;
    setSelectedTopic(topic);
    setProgress(0);
    onStartWorking();
    setPhase('recording');
  };

  const inProgress = phase === 'recording' || phase === 'editing' || phase === 'uploading';

  return (
    <div
      className={`fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto transition-colors ${
        phase === 'result' ? 'bg-slate-950/40' : 'bg-slate-950/75'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="إنتاج فيديو يوتيوب"
        className="w-full max-w-2xl rounded-xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center gap-2.5">
            <Video className="w-5 h-5 text-red-500" />
            <h2 className="text-base md:text-lg font-bold">استوديو الإنتاج والمونتاج</h2>
          </div>
          {!inProgress && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق استوديو الإنتاج"
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {phase === 'pick' && (
            <>
              {/* Setup Hardware Readiness Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                <div>
                  <div className="text-slate-400">نقاط الكمبيوتر / الدقة</div>
                  <div className="font-mono-nums font-bold text-cyan-400 text-sm">
                    {metrics.pcScore}/100 · {metrics.maxResolution}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">جودة الصوت والفيديو</div>
                  <div className="font-mono-nums font-bold text-amber-400 text-sm">
                    {metrics.videoQualityScore} / {metrics.audioQualityScore}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">الرام وسرعة المونتاج</div>
                  <div className="font-mono-nums font-bold text-emerald-400 text-sm">
                    {formatRamLabel(metrics.totalRamMB)} · ×{metrics.editSpeedMultiplier}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">زمن المونتاج المتوقع</div>
                  <div className="font-mono-nums font-bold text-slate-100 text-sm">
                    {editDuration.toFixed(1)} ثانية
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">سرعة الرفع ({metrics.uploadSpeedMbps} Mbps)</div>
                  <div className="font-mono-nums font-bold text-indigo-300 text-sm">
                    {metrics.uploadDurationSeconds.toFixed(1)} ثانية
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">مساحة التخزين</div>
                  <div
                    className={`font-mono-nums font-bold text-sm ${
                      storageFull ? 'text-red-400' : 'text-slate-100'
                    }`}
                  >
                    {state.videos.length} / {metrics.maxVideosStored} فيديو
                  </div>
                </div>
              </div>

              {metrics.bottleneckNoteAr && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-950/40 border border-amber-700/50 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div>{metrics.bottleneckNoteAr}</div>
                    <div className="text-[11px] text-amber-300/80 mt-0.5">
                      احتمال التعطل المفاجئ: {metrics.crashRiskPercent}% · الطاقة: {metrics.systemTdpWatts}W / {metrics.psuWatts}W
                    </div>
                  </div>
                </div>
              )}

              {storageFull && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-red-950/50 border border-red-700/70 text-xs">
                  <div className="flex items-center gap-2 text-red-200">
                    <HardDrive className="w-4 h-4 text-red-400 shrink-0" />
                    <span>مساحة التخزين ممتلئة! قم بترقية القرص من المتجر أو احذف أقدم فيديو محفوظ.</span>
                  </div>
                  <button
                    type="button"
                    onClick={onFreeStorageSpace}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>أرشفة أقدم فيديو</span>
                  </button>
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-slate-200 mb-2.5">
                  اختر فكرة الفيديو القادم:
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {VIDEO_TOPICS.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      disabled={storageFull}
                      onClick={() => startProduction(topic)}
                      className="text-right p-3.5 rounded-lg bg-slate-950/70 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 hover:border-amber-500/60 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-amber-400 mb-1">
                        <span>{topic.categoryAr}</span>
                        <span className="font-mono-nums">رواج ×{topic.trendMultiplier}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-100 leading-snug">
                        {topic.titleAr}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {inProgress && (
            <div className="py-8 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                {phase === 'recording' ? (
                  <Clapperboard className="w-8 h-8 text-red-400" />
                ) : phase === 'editing' ? (
                  <Film className="w-8 h-8 text-cyan-400" />
                ) : (
                  <UploadCloud className="w-8 h-8 text-emerald-400" />
                )}
              </div>

              <div>
                <div className="text-lg font-bold text-slate-100">
                  {phase === 'recording'
                    ? 'جاري تصوير الفيديو...'
                    : phase === 'editing'
                      ? `جاري المونتاج والرندر بدقة ${metrics.maxResolution}...`
                      : `جاري رفع الفيديو (${metrics.uploadSpeedMbps} Mbps)...`}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {selectedTopic.titleAr} — قوة الجهاز {metrics.pcScore}/100 (رام {formatRamLabel(metrics.totalRamMB)})
                </p>
              </div>

              <div className="max-w-md mx-auto space-y-1.5">
                <div className="h-3.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${
                      phase === 'recording'
                        ? 'bg-red-500'
                        : phase === 'editing'
                          ? 'bg-cyan-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.round(progress)}%` }}
                  />
                </div>
                <div className="text-xs font-mono-nums text-slate-400">
                  {Math.round(progress)}%
                </div>
              </div>
            </div>
          )}

          {phase === 'result' && resultVideo && (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs text-slate-400">تم نشر الفيديو على القناة</span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[11px] font-mono-nums font-bold">
                      {resultVideo.resolution}
                    </span>
                    {resultVideo.wasViral && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>فيديو رائج!</span>
                      </span>
                    )}
                  </div>
                </div>
                <h3 className="text-base font-bold text-slate-100">{resultVideo.titleAr}</h3>
                <div className="text-xs text-cyan-400 mt-1 font-semibold">
                  تقييم جودة الإنتاج: {resultVideo.qualityScore}/100
                </div>
              </div>

              {/* YouTube-style Analytics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
                    <span>المشاهدات</span>
                  </div>
                  <div className="text-lg font-mono-nums font-extrabold text-slate-100">
                    {formatCompactArabicNumber(resultVideo.views)}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <Heart className="w-3.5 h-3.5 text-rose-400" />
                    <span>الإعجابات</span>
                  </div>
                  <div className="text-lg font-mono-nums font-extrabold text-slate-100">
                    {formatCompactArabicNumber(resultVideo.likes)}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <Users className="w-3.5 h-3.5 text-amber-400" />
                    <span>مشتركون جدد</span>
                  </div>
                  <div className="text-lg font-mono-nums font-extrabold text-amber-400">
                    +{formatCompactArabicNumber(resultVideo.subsGained)}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    <span>الأرباح</span>
                  </div>
                  <div className="text-lg font-mono-nums font-extrabold text-emerald-400">
                    +${resultVideo.revenue.toLocaleString('en-US')}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPhase('pick')}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold cursor-pointer"
                >
                  تصوير فيديو آخر
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  العودة للاستوديو
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
