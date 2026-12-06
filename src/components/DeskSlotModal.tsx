import { AlertTriangle, Check, Cpu, DollarSign, Eye, EyeOff, ShoppingBag, Wrench, X } from 'lucide-react';
import { getCatalogItem } from '../data/catalog';
import { checkCompatibility, getOwnedItemsForSlot, getSellValue } from '../game/economy';
import {
  ALL_SLOT_TYPES,
  SLOT_LABELS_AR,
  TIER_LABELS_AR,
  type GameState,
  type SlotType,
} from '../types/game';
import { ProductArtwork } from './ProductArtwork';

interface DeskSlotModalProps {
  state: GameState;
  slot: SlotType;
  onSelectSlot: (slot: SlotType) => void;
  onEquipItem: (itemId: string) => void;
  onSellItem: (itemId: string) => void;
  onTogglePcPanel: () => void;
  onRepairSlot: (slot: SlotType) => void;
  onOpenShopCategory: (category: SlotType) => void;
  onClose: () => void;
}

const INTERNAL_SLOTS = new Set<SlotType>([
  'case',
  'motherboard',
  'cpu',
  'ram',
  'gpu',
  'storage',
  'psu_cooling',
]);

export function DeskSlotModal({
  state,
  slot,
  onSelectSlot,
  onEquipItem,
  onSellItem,
  onTogglePcPanel,
  onRepairSlot,
  onOpenShopCategory,
  onClose,
}: DeskSlotModalProps) {
  const ownedItems = getOwnedItemsForSlot(state, slot);
  const currentId = state.equipped[slot];
  const currentItem = getCatalogItem(currentId);
  const isBroken = state.brokenSlots.includes(slot);
  const repairCost = Math.max(18, Math.round((currentItem?.price ?? 40) * 0.25));
  const isPcSlot = INTERNAL_SLOTS.has(slot);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`ترقية ${SLOT_LABELS_AR[slot]}`}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700/90 text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3 min-w-0">
            <Cpu className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-bold truncate">
                تجهيز المكتب — {SLOT_LABELS_AR[slot]}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                ركّب القطع المتوافقة فوراً على المكتب أو بع القطع غير المستخدمة بـ 50% من سعرها
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPcSlot && (
              <button
                type="button"
                onClick={onTogglePcPanel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                {state.pcSidePanelOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{state.pcSidePanelOpen ? 'إغلاق غطاء الصندوق' : 'فتح غطاء الصندوق'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الترقية"
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* All 27 Slot Tabs */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-slate-800 overflow-x-auto bg-slate-950/40 shrink-0">
          {ALL_SLOT_TYPES.map((s) => {
            const active = s === slot;
            const broken = state.brokenSlots.includes(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSlot(s)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : broken
                      ? 'bg-red-950/70 text-red-300 border border-red-700/60'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {SLOT_LABELS_AR[s]}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isBroken && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-red-950/50 border border-red-800/70">
              <div>
                <div className="text-sm font-bold text-red-200">هذه القطعة معطلة حالياً</div>
                <div className="text-xs text-red-300/90">
                  العطل يخفض الأداء بنسبة 65%. أصلحها أو استبدلها بقطعة أخرى.
                </div>
              </div>
              <button
                type="button"
                disabled={state.balance < repairCost}
                onClick={() => onRepairSlot(slot)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                <span>إصلاح فوري ({repairCost}$)</span>
              </button>
            </div>
          )}

          {ownedItems.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-400">
                لا تملك أي قطعة في خانة ({SLOT_LABELS_AR[slot]}) حالياً.
              </p>
              <button
                type="button"
                onClick={() => onOpenShopCategory(slot)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>تصفح المتجر لهذا القسم</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ownedItems.map((item) => {
                const isEquipped = item.id === currentId;
                const compat = isEquipped
                  ? { compatible: true, warningsAr: [] }
                  : checkCompatibility(state.equipped, item);
                const sellValue = getSellValue(item);

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-2.5 p-3 rounded-lg border transition-colors ${
                      isEquipped
                        ? 'bg-amber-500/10 border-amber-500/70'
                        : compat.compatible
                          ? 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                          : 'bg-red-950/25 border-red-900/70'
                    }`}
                  >
                    <div className="flex gap-3">
                      <ProductArtwork item={item} className="w-20 h-20 rounded-md shrink-0" />
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="text-sm font-bold text-slate-100 truncate">
                            {item.nameAr}
                          </div>
                          <div className="text-xs text-slate-400 truncate">
                            {item.brand} · {TIER_LABELS_AR[item.tier]} (فئة {item.tier})
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1 truncate">
                            {item.specs.summaryAr}
                          </div>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-mono-nums text-amber-400 font-semibold">
                            ${item.price.toLocaleString('en-US')}
                          </span>
                          {isEquipped ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                              <Check className="w-3.5 h-3.5" />
                              <span>مركّبة حالياً</span>
                            </span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              {item.price > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onSellItem(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-[11px] cursor-pointer"
                                >
                                  <DollarSign className="w-3 h-3" />
                                  <span>بيع (${sellValue})</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!compat.compatible}
                                onClick={() => onEquipItem(item.id)}
                                className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
                              >
                                {compat.compatible ? 'تركيب واستبدال' : 'غير متوافق'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {!compat.compatible && compat.warningsAr.length > 0 && (
                      <div className="flex items-start gap-2 p-2 rounded-md bg-red-950/60 border border-red-800/70 text-[11px] text-red-200 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                        <div>{compat.warningsAr[0]}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800 bg-slate-950/60">
          <span className="text-xs text-slate-400">
            القطع المستبدلة تعود تلقائياً إلى مخزونك ويمكن بيعها بنصف السعر
          </span>
          <button
            type="button"
            onClick={() => onOpenShopCategory(slot)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-bold cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>شراء ترقية أقوى من المتجر</span>
          </button>
        </div>
      </div>
    </div>
  );
}
