import {
  BarChart3,
  Box,
  Cpu,
  Eye,
  Pause,
  ShoppingBag,
  Video,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { getCatalogItem } from '../data/catalog';
import {
  computeSetupMetrics,
  formatCompactArabicNumber,
  formatRamLabel,
} from '../game/economy';
import { SLOT_LABELS_AR, type ActiveEvent, type GameState, type SlotType } from '../types/game';

interface GameHudProps {
  state: GameState;
  muted: boolean;
  nearbyBoxOrderId: string | null;
  nearDesk: boolean;
  hoverHint: { labelAr: string; slot?: SlotType; orderId?: string } | null;
  milestoneBanner: string | null;
  onOpenProduce: () => void;
  onOpenShop: () => void;
  onOpenInventory: () => void;
  onOpenChannel: () => void;
  onTogglePcPanel: () => void;
  onUnboxOrder: (orderId: string) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onResolveEvent: (action: 'accept' | 'repair' | 'dismiss') => void;
}

export function GameHud({
  state,
  muted,
  nearbyBoxOrderId,
  nearDesk,
  hoverHint,
  milestoneBanner,
  onOpenProduce,
  onOpenShop,
  onOpenInventory,
  onOpenChannel,
  onTogglePcPanel,
  onUnboxOrder,
  onToggleMute,
  onPause,
  onResolveEvent,
}: GameHudProps) {
  const metrics = computeSetupMetrics(state.equipped, state.brokenSlots, state.studioLevel);
  const deliveredCount = state.orders.filter((o) => o.status === 'delivered').length;
  const shippingOrders = state.orders.filter(
    (o) => o.status === 'placed' || o.status === 'shipped' || o.status === 'out_for_delivery',
  );

  const renderEventBanner = (evt: ActiveEvent) => (
    <div className="pointer-events-auto max-w-md mx-auto mt-3 p-3.5 rounded-xl bg-slate-900/95 border border-amber-500/60 shadow-xl text-xs space-y-2">
      <div className="font-bold text-amber-400 text-sm">{evt.titleAr}</div>
      <p className="text-slate-200 leading-relaxed">{evt.descriptionAr}</p>
      <div className="flex items-center justify-end gap-2">
        {evt.type === 'sponsor' && (
          <button
            type="button"
            onClick={() => onResolveEvent('accept')}
            className="px-3.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
          >
            قبول الرعاية (+${evt.sponsorPayout})
          </button>
        )}
        {evt.type === 'hardware_break' && (
          <button
            type="button"
            disabled={state.balance < (evt.repairCost ?? 0)}
            onClick={() => onResolveEvent('repair')}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-bold cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>إصلاح (${evt.repairCost})</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onResolveEvent('dismiss')}
          className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
        >
          تجاهل
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 md:p-5">
      {/* Top Perimeter Stats Bar */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 md:gap-5 px-4 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 shadow-lg">
            <div>
              <div className="text-[11px] text-slate-400">القناة</div>
              <div className="text-xs md:text-sm font-bold text-slate-100 max-w-[130px] truncate">
                {state.channelName}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-800" aria-hidden="true" />
            <div>
              <div className="text-[11px] text-slate-400">الرصيد</div>
              <div
                data-testid="hud-balance"
                className="text-sm md:text-base font-mono-nums font-extrabold text-emerald-400"
              >
                ${state.balance.toLocaleString('en-US')}
              </div>
            </div>
            <div className="h-6 w-px bg-slate-800" aria-hidden="true" />
            <div>
              <div className="text-[11px] text-slate-400">المشتركون</div>
              <div
                data-testid="hud-subs"
                className="text-sm md:text-base font-mono-nums font-extrabold text-amber-400"
              >
                {formatCompactArabicNumber(state.subscribers)}
              </div>
            </div>
            <div className="hidden sm:block h-6 w-px bg-slate-800" aria-hidden="true" />
            <div className="hidden sm:block">
              <div className="text-[11px] text-slate-400">قوة الجهاز والدقة</div>
              <div className="text-xs md:text-sm font-mono-nums font-bold text-cyan-400">
                {metrics.pcScore}/100 · {metrics.maxResolution} · {formatRamLabel(metrics.totalRamMB)}
              </div>
            </div>
          </div>

          {/* Top-Left Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-2">
            {metrics.compatibilityWarningsAr.length > 0 && (
              <button
                type="button"
                onClick={onOpenInventory}
                className="px-3 py-2 rounded-xl bg-red-950/90 border border-red-600/70 text-xs text-red-200 font-bold cursor-pointer"
              >
                تحذير توافق!
              </button>
            )}
            {shippingOrders.length > 0 && (
              <div className="px-3 py-2 rounded-xl bg-slate-950/90 border border-amber-500/50 text-xs text-amber-300 font-semibold">
                {shippingOrders.some((o) => o.shippingMethod === 'express')
                  ? 'شحن سريع قيد التوصيل...'
                  : 'طلب قيد التوصيل...'}
              </div>
            )}
            {deliveredCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const first = state.orders.find((o) => o.status === 'delivered');
                  if (first) onUnboxOrder(first.id);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold shadow-lg cursor-pointer"
              >
                <Box className="w-4 h-4" />
                <span>طرد عند الباب ({deliveredCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="p-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="إيقاف مؤقت"
              className="p-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Milestone celebration toast */}
        {milestoneBanner && (
          <div className="pointer-events-auto max-w-md mx-auto mt-3 px-4 py-2.5 rounded-xl bg-emerald-950/95 border border-emerald-500 text-emerald-100 text-xs font-bold text-center shadow-xl">
            {milestoneBanner}
          </div>
        )}

        {/* Active Random Event */}
        {state.activeEvent && !state.activeEvent.resolved && renderEventBanner(state.activeEvent)}
      </div>

      {/* Bottom Dock + Contextual World Prompts */}
      <div className="flex flex-col items-center gap-2.5">
        {hoverHint && (
          <div className="px-3.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-700 text-xs text-slate-100 font-semibold">
            {hoverHint.slot ? (
              <span>
                {SLOT_LABELS_AR[hoverHint.slot]}:{' '}
                <strong className="text-amber-400">
                  {getCatalogItem(state.equipped[hoverHint.slot])?.nameAr ?? 'فارغ'}
                </strong>{' '}
                (انقر للترقية)
              </span>
            ) : (
              <span className="text-amber-400">انقر أو اضغط E لفتح الطرد</span>
            )}
          </div>
        )}

        {nearbyBoxOrderId && (
          <button
            type="button"
            onClick={() => onUnboxOrder(nearbyBoxOrderId)}
            className="pointer-events-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm shadow-xl cursor-pointer"
          >
            <Box className="w-4 h-4" />
            <span>اضغط E أو انقر هنا لفتح الطرد</span>
          </button>
        )}

        {!nearbyBoxOrderId && nearDesk && (
          <div className="text-[11px] text-slate-300 bg-slate-950/80 px-3 py-1 rounded-md border border-slate-800">
            أنت بجانب المكتب — انقر على أي قطعة لترقيتها أو ابدأ إنتاج فيديو
          </div>
        )}

        {/* Unified Bottom Action Dock */}
        <nav
          aria-label="أدوات الاستوديو"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 md:gap-2 p-2 rounded-2xl bg-slate-950/95 border border-slate-800 shadow-2xl"
        >
          <button
            type="button"
            onClick={onOpenProduce}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs md:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Video className="w-4 h-4" />
            <span>إنتاج فيديو</span>
          </button>

          <button
            type="button"
            onClick={onOpenShop}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs md:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>المتجر</span>
          </button>

          <button
            type="button"
            onClick={onOpenInventory}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs md:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span>القطع والحقيبة</span>
          </button>

          <button
            type="button"
            onClick={onOpenChannel}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs md:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 text-amber-400" />
            <span>القناة والاستوديو</span>
          </button>

          <button
            type="button"
            onClick={onTogglePcPanel}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap ${
              state.pcSidePanelOpen
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">
              {state.pcSidePanelOpen ? 'إغلاق الصندوق' : 'فتح غطاء PC'}
            </span>
          </button>
        </nav>
      </div>
    </div>
  );
}
