import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Flame,
  GitCompareArrows,
  Heart,
  Package,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { CATALOG_ITEMS, getCatalogItem } from '../data/catalog';
import {
  EXPRESS_SHIPPING_FEE,
  getDailyDealDiscount,
  getEffectivePrice,
} from '../game/economy';
import {
  extractCatalogBrands,
  extractCatalogCategories,
  extractTypeOptions,
  filterAndSortCatalogItems,
  getItemTypeInfo,
  isShoppableItem,
  type CostBracket,
  type ShopSection,
  type SortMode,
} from '../game/shopFilters';
import {
  SLOT_LABELS_AR,
  TIER_LABELS_AR,
  type CatalogItem,
  type DeliveryOrder,
  type ItemTier,
  type OrderStatus,
  type ShippingMethod,
  type SlotType,
} from '../types/game';
import { ProductArtwork } from './ProductArtwork';
import { ProductDetailModal } from './ProductDetailModal';

interface ShopModalProps {
  balance: number;
  subscribers: number;
  day: number;
  wishlist: string[];
  initialCategory?: SlotType | 'all';
  orders: DeliveryOrder[];
  onToggleWishlist: (itemId: string) => void;
  onCheckout: (
    itemIds: string[],
    shippingMethod: ShippingMethod,
  ) => { ok: true } | { ok: false; errorAr: string };
  onClose: () => void;
}

const ORDER_STATUS_AR: Record<OrderStatus, string> = {
  placed: 'تم تأكيد الطلب',
  shipped: 'تم الشحن',
  out_for_delivery: 'في طريق التوصيل',
  delivered: 'تم التوصيل عند الباب!',
  unboxed: 'تم الفتح',
};

function formatStatSummary(item: CatalogItem): string {
  const parts: string[] = [];
  if (item.stats.pcPower) parts.push(`قوة +${item.stats.pcPower}`);
  if (item.stats.editSpeed && item.stats.editSpeed > 1) parts.push(`مونتاج ×${item.stats.editSpeed}`);
  if (item.stats.videoQuality) parts.push(`فيديو +${item.stats.videoQuality}`);
  if (item.stats.audioQuality) parts.push(`صوت +${item.stats.audioQuality}`);
  if (item.stats.viewBoost) parts.push(`جاذبية +${item.stats.viewBoost}%`);
  if (item.stats.styleScore) parts.push(`أناقة +${item.stats.styleScore}`);
  if (parts.length === 0) {
    parts.push(`أداء ${item.stats.performance}`, `جودة ${item.stats.quality}`);
  }
  return parts.slice(0, 3).join(' · ');
}

export function ShopModal({
  balance,
  subscribers,
  day,
  wishlist,
  initialCategory = 'all',
  orders,
  onToggleWishlist,
  onCheckout,
  onClose,
}: ShopModalProps) {
  const [section, setSection] = useState<ShopSection>('all');
  const [category, setCategory] = useState<SlotType | 'all'>(initialCategory);
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<number>(0);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [costBracket, setCostBracket] = useState<CostBracket>('all');
  const [minPriceInput, setMinPriceInput] = useState<string>('');
  const [maxPriceInput, setMaxPriceInput] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortMode>('featured');
  const [cart, setCart] = useState<string[]>([]);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('standard');
  const [showCart, setShowCart] = useState(false);
  const [detailItem, setDetailItem] = useState<CatalogItem | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [checkoutMsg, setCheckoutMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const dynamicCategories = useMemo(() => extractCatalogCategories(CATALOG_ITEMS), []);
  const totalShoppableCount = useMemo(
    () => CATALOG_ITEMS.filter((i) => isShoppableItem(i)).length,
    [],
  );
  const brands = useMemo(() => ['all', ...extractCatalogBrands(CATALOG_ITEMS)], []);
  const typeOptions = useMemo(
    () => extractTypeOptions(CATALOG_ITEMS, category),
    [category],
  );

  const handleSelectCategory = (nextCat: SlotType | 'all') => {
    setCategory(nextCat);
    setTypeFilter('all');
  };

  const parsedMinPrice = minPriceInput.trim() === '' ? null : Number(minPriceInput);
  const parsedMaxPrice = maxPriceInput.trim() === '' ? null : Number(maxPriceInput);

  const hasActiveFilters =
    section !== 'all' ||
    category !== 'all' ||
    search.trim() !== '' ||
    brandFilter !== 'all' ||
    tierFilter !== 0 ||
    typeFilter !== 'all' ||
    costBracket !== 'all' ||
    minPriceInput.trim() !== '' ||
    maxPriceInput.trim() !== '';

  const resetFilters = () => {
    setSection('all');
    setCategory('all');
    setSearch('');
    setBrandFilter('all');
    setTierFilter(0);
    setTypeFilter('all');
    setCostBracket('all');
    setMinPriceInput('');
    setMaxPriceInput('');
  };

  const filteredItems = useMemo(
    () =>
      filterAndSortCatalogItems(CATALOG_ITEMS, {
        section,
        category,
        search,
        brand: brandFilter,
        tier: tierFilter,
        typeFilter,
        costBracket,
        minPrice: parsedMinPrice,
        maxPrice: parsedMaxPrice,
        sortBy,
        day,
        balance,
        wishlist,
      }),
    [
      section,
      category,
      search,
      brandFilter,
      tierFilter,
      typeFilter,
      costBracket,
      parsedMinPrice,
      parsedMaxPrice,
      sortBy,
      day,
      balance,
      wishlist,
    ],
  );

  const cartItems = useMemo(
    () => cart.map((id) => getCatalogItem(id)).filter((x): x is CatalogItem => Boolean(x)),
    [cart],
  );

  const cartSubtotal = useMemo(
    () => cartItems.reduce((sum, i) => sum + getEffectivePrice(i, day), 0),
    [cartItems, day],
  );
  const shippingFee = cartItems.length > 0 && shippingMethod === 'express' ? EXPRESS_SHIPPING_FEE : 0;
  const cartTotal = cartSubtotal + shippingFee;

  const compareItems = useMemo(
    () => compareIds.map((id) => getCatalogItem(id)).filter((x): x is CatalogItem => Boolean(x)),
    [compareIds],
  );

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'unboxed').slice(-4).reverse(),
    [orders],
  );

  const addToCart = (id: string) => {
    setCheckoutMsg(null);
    setCart((prev) => [...prev, id]);
  };

  const removeFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const handlePay = () => {
    const res = onCheckout(cart, shippingMethod);
    if (res.ok) {
      setCart([]);
      setCheckoutMsg({
        type: 'ok',
        text:
          shippingMethod === 'express'
            ? 'تم الدفع بنجاح! الشحن السريع في طريقه لباب الاستوديو خلال 5 ثوانٍ.'
            : 'تم الدفع بنجاح! الشحن العادي سيصل عند باب الاستوديو خلال 10 ثوانٍ.',
      });
    } else {
      setCheckoutMsg({ type: 'err', text: res.errorAr });
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 md:p-5 bg-slate-950/80 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="متجر أمازون التقني"
        className="w-full max-w-6xl h-[92vh] flex flex-col rounded-xl bg-slate-950 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Top Store Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-3.5 bg-slate-900 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-amber-400 font-extrabold text-lg whitespace-nowrap">
              <ShoppingBag className="w-5 h-5" />
              <span>أمازون تك</span>
            </div>
            <span className="hidden sm:inline text-xs text-slate-400">
              توصيل سريع أو عادي إلى باب الاستوديو
            </span>
          </div>

          {/* Search Input */}
          <div className="flex-1 min-w-[200px] max-w-md relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو الفئة أو النوع (مثال: CPU, RTX, DDR5)..."
              aria-label="بحث في المتجر"
              className="w-full pr-9 pl-8 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="مسح البحث"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Balance, Compare, Cart & Close */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
              <span className="text-slate-400 ml-1">الرصيد:</span>
              <span className="font-mono-nums font-bold text-emerald-400">${balance.toLocaleString('en-US')}</span>
            </div>

            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompareModal(true)}
                disabled={compareIds.length < 2}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                <GitCompareArrows className="w-4 h-4" />
                <span>مقارنة ({compareIds.length}/3)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCart((s) => !s)}
              aria-label="عرض سلة المشتريات"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>السلة</span>
              <span className="font-mono-nums px-1.5 py-0.5 rounded bg-slate-950 text-amber-400 text-[11px]">
                {cart.length}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المتجر"
              className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Store Highlights Sections */}
        <div className="flex items-center gap-2 px-4 md:px-6 py-2 bg-slate-900/90 border-b border-slate-800 overflow-x-auto shrink-0">
          {(
            [
              { id: 'all', label: 'كل المنتجات', icon: ShoppingBag },
              { id: 'best_sellers', label: 'الأكثر مبيعاً', icon: Flame },
              { id: 'deals', label: 'عروض اليوم', icon: Tag },
              { id: 'new_arrivals', label: 'وصل حديثاً', icon: Sparkles },
              { id: 'wishlist', label: `المفضلة (${wishlist.length})`, icon: Heart },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/70'
                    : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Order Tracker Strip */}
        {activeOrders.length > 0 && (
          <div className="px-4 md:px-6 py-2 bg-slate-900/70 border-b border-slate-800 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-400">
              <Truck className="w-4 h-4" />
              <span>تتبع الطلبات:</span>
            </div>
            {activeOrders.map((ord) => {
              const first = getCatalogItem(ord.itemIds[0]);
              return (
                <div
                  key={ord.id}
                  className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800"
                >
                  <Package className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-slate-200 font-semibold">
                    {first?.nameAr ?? 'طلبية'}
                    {ord.itemIds.length > 1 ? ` (+${ord.itemIds.length - 1})` : ''}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({ord.shippingMethod === 'express' ? 'سريع' : 'عادي'})
                  </span>
                  <span className="text-slate-500">·</span>
                  <span
                    className={
                      ord.status === 'delivered'
                        ? 'text-emerald-400 font-bold'
                        : 'text-amber-300 font-semibold'
                    }
                  >
                    {ORDER_STATUS_AR[ord.status]}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Dynamic Category Tabs from catalog.json */}
        <div
          role="tablist"
          aria-label="تصنيفات المنتجات"
          className="flex items-center gap-1.5 px-4 py-2 bg-slate-900/40 border-b border-slate-800 overflow-x-auto shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'all'}
            onClick={() => handleSelectCategory('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === 'all'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            جميع الأقسام ({totalShoppableCount})
          </button>
          {dynamicCategories.map((cat) => {
            const active = cat.id === category;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectCategory(cat.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {cat.labelAr} ({cat.count})
              </button>
            );
          })}
        </div>

        {/* Filters Row: Cost, Type, Brand, Tier & Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 md:px-6 py-2.5 border-b border-slate-800/80 bg-slate-950 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Dynamic Type Filter */}
            <select
              aria-label="تصفية حسب النوع"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200 max-w-[180px]"
            >
              <option value="all">كل الأنواع</option>
              {typeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.labelAr} ({opt.count})
                </option>
              ))}
            </select>

            {/* Cost Bracket Filter */}
            <select
              aria-label="تصفية حسب التكلفة"
              value={costBracket}
              onChange={(e) => setCostBracket(e.target.value as CostBracket)}
              className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200"
            >
              <option value="all">كل الأسعار</option>
              <option value="affordable">ضمن رصيدي (${balance.toLocaleString('en-US')})</option>
              <option value="under_100">أقل من $100</option>
              <option value="100_500">$100 – $500</option>
              <option value="500_2000">$500 – $2,000</option>
              <option value="over_2000">أكثر من $2,000</option>
            </select>

            {/* Min / Max Price Inputs */}
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-md px-2 py-1">
              <span className="text-slate-400 text-[11px]">$</span>
              <input
                type="number"
                min={0}
                value={minPriceInput}
                onChange={(e) => setMinPriceInput(e.target.value)}
                placeholder="من"
                aria-label="أقل سعر"
                className="w-14 bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none font-mono-nums"
              />
              <span className="text-slate-600">-</span>
              <input
                type="number"
                min={0}
                value={maxPriceInput}
                onChange={(e) => setMaxPriceInput(e.target.value)}
                placeholder="إلى"
                aria-label="أعلى سعر"
                className="w-14 bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none font-mono-nums"
              />
            </div>

            <select
              aria-label="تصفية حسب العلامة التجارية"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200"
            >
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b === 'all' ? 'كل الماركات' : b}
                </option>
              ))}
            </select>

            <select
              aria-label="تصفية حسب الفئة"
              value={tierFilter}
              onChange={(e) => setTierFilter(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200"
            >
              <option value={0}>كل المستويات (1-10)</option>
              {([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as ItemTier[]).map((t) => (
                <option key={t} value={t}>
                  الفئة {t}: {TIER_LABELS_AR[t]}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold cursor-pointer"
              >
                إعادة ضبط
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span data-testid="shop-results-count" className="text-slate-400">
              {filteredItems.length} منتج
            </span>
            <select
              aria-label="ترتيب المنتجات"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200"
            >
              <option value="featured">الأبرز والأكثر مبيعاً</option>
              <option value="price_asc">السعر: من الأرخص للأغلى</option>
              <option value="price_desc">السعر: من الأغلى للأرخص</option>
              <option value="tier_desc">الأعلى فئة وأداءً</option>
              <option value="rating_desc">الأعلى تقييماً</option>
              <option value="deal_desc">أكبر خصم اليوم</option>
            </select>
          </div>
        </div>

        {/* Main Content Area: Product Grid + Optional Cart Sidebar */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 md:p-6">
            {filteredItems.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-slate-400 text-sm">
                  لا توجد منتجات مطابقة لخيارات البحث والفلاتر الحالية.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    عرض جميع المنتجات
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredItems.map((item) => {
                  const locked = item.unlockSubs ? subscribers < item.unlockSubs : false;
                  const discountPct = getDailyDealDiscount(item.id, day);
                  const effectivePrice = getEffectivePrice(item, day);
                  const canAfford = balance >= effectivePrice;
                  const isWish = wishlist.includes(item.id);
                  const isCompare = compareIds.includes(item.id);

                  return (
                    <article
                      key={item.id}
                      className="flex flex-col rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 overflow-hidden transition-colors"
                    >
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          aria-label={`عرض تفاصيل ${item.nameAr}`}
                          className="w-full block cursor-pointer text-right"
                        >
                          <ProductArtwork item={item} className="h-36 w-full" />
                        </button>

                        {discountPct > 0 && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold">
                            -{discountPct}%
                          </span>
                        )}
                        {item.isBestSeller && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                            الأكثر مبيعاً
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleWishlist(item.id)}
                          aria-label={isWish ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                          className={`absolute bottom-2 left-2 p-1.5 rounded-md border cursor-pointer ${
                            isWish
                              ? 'bg-rose-600/90 border-rose-400 text-white'
                              : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:text-rose-300'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isWish ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-slate-400 mb-1 truncate">
                            {item.brand} · {SLOT_LABELS_AR[item.category]} · {getItemTypeInfo(item).labelAr}
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="text-right w-full cursor-pointer"
                          >
                            <h3 className="text-sm font-bold text-slate-100 hover:text-amber-300 leading-snug line-clamp-2">
                              {item.nameAr}
                            </h3>
                          </button>
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                            {item.specs.summaryAr}
                          </p>
                          <p className="text-[11px] text-cyan-300/90 mt-1 font-medium line-clamp-1">
                            {formatStatSummary(item)}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-1 text-xs text-amber-400">
                              <Star className="w-3.5 h-3.5 fill-current" />
                              <span className="font-mono-nums font-bold">{item.rating.toFixed(1)}</span>
                              <span className="text-slate-500 text-[11px]">
                                ({item.reviewsCount.toLocaleString('en-US')})
                              </span>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              {discountPct > 0 && (
                                <span className="text-[11px] font-mono-nums line-through text-slate-500">
                                  ${item.price.toLocaleString('en-US')}
                                </span>
                              )}
                              <span className="text-base font-mono-nums font-extrabold text-emerald-400">
                                ${effectivePrice.toLocaleString('en-US')}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => addToCart(item.id)}
                              className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                locked
                                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                  : canAfford
                                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                    : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
                              }`}
                            >
                              {locked
                                ? `يتطلب ${item.unlockSubs?.toLocaleString('en-US')} مشترك`
                                : 'أضف للسلة'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              aria-label={`معاينة ثلاثية الأبعاد لـ ${item.nameAr}`}
                              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={!isCompare && compareIds.length >= 3}
                              onClick={() => toggleCompare(item.id)}
                              aria-label={`إضافة ${item.nameAr} للمقارنة`}
                              className={`p-2 rounded-lg border cursor-pointer disabled:opacity-35 ${
                                isCompare
                                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              <GitCompareArrows className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cart Drawer Panel */}
          {showCart && (
            <aside className="w-80 md:w-96 border-r border-slate-800 bg-slate-900 flex flex-col shrink-0">
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800">
                <h3 className="text-sm font-bold text-slate-100">
                  سلة المشتريات ({cartItems.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCart(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  إخفاء
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {checkoutMsg && (
                  <div
                    className={`p-3 rounded-lg text-xs leading-relaxed border ${
                      checkoutMsg.type === 'ok'
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                        : 'bg-red-950/60 border-red-700 text-red-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {checkoutMsg.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                      <span>{checkoutMsg.text}</span>
                    </div>
                  </div>
                )}

                {cartItems.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    السلة فارغة حالياً. أضف قطعاً لتطوير جهازك!
                  </p>
                ) : (
                  cartItems.map((item, idx) => {
                    const price = getEffectivePrice(item, day);
                    return (
                      <div
                        key={`${item.id}_${idx}`}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800"
                      >
                        <ProductArtwork item={item} className="w-11 h-11 rounded-md shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-100 truncate">{item.nameAr}</div>
                          <div className="text-[11px] font-mono-nums text-emerald-400">${price.toLocaleString('en-US')}</div>
                        </div>
                        <button
                          type="button"
                          aria-label={`إزالة ${item.nameAr}`}
                          onClick={() => removeFromCart(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-4 border-t border-slate-800 bg-slate-950 space-y-3">
                {/* Shipping Choice */}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-300">خيار الشحن والتوصيل:</div>
                  <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800 text-xs cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="shipping"
                        checked={shippingMethod === 'standard'}
                        onChange={() => setShippingMethod('standard')}
                      />
                      <span>توصيل عادي (10 ثوانٍ)</span>
                    </span>
                    <span className="font-bold text-emerald-400">مجاني</span>
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800 text-xs cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="shipping"
                        checked={shippingMethod === 'express'}
                        onChange={() => setShippingMethod('express')}
                      />
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        <span>توصيل سريع (5 ثوانٍ)</span>
                      </span>
                    </span>
                    <span className="font-mono-nums font-bold text-amber-400">+${EXPRESS_SHIPPING_FEE}</span>
                  </label>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>المنتجات:</span>
                    <span className="font-mono-nums">${cartSubtotal.toLocaleString('en-US')}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>رسوم الشحن:</span>
                    <span className="font-mono-nums">${shippingFee}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm pt-1 border-t border-slate-800">
                    <span className="text-slate-200 font-bold">الإجمالي:</span>
                    <span className="font-mono-nums font-extrabold text-emerald-400">
                      ${cartTotal.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cartItems.length === 0}
                  onClick={handlePay}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm transition-colors cursor-pointer"
                >
                  إتمام الشراء والدفع الآن
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Product Detail Modal */}
      {detailItem && (
        <ProductDetailModal
          item={detailItem}
          day={day}
          subscribers={subscribers}
          inWishlist={wishlist.includes(detailItem.id)}
          inCompare={compareIds.includes(detailItem.id)}
          compareDisabled={compareIds.length >= 3}
          onAddToCart={addToCart}
          onToggleWishlist={onToggleWishlist}
          onToggleCompare={toggleCompare}
          onClose={() => setDetailItem(null)}
        />
      )}

      {/* Compare Modal (2-3 items side-by-side) */}
      {showCompareModal && compareItems.length >= 2 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="مقارنة المنتجات"
            className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/80">
              <div className="flex items-center gap-2 font-extrabold text-base">
                <GitCompareArrows className="w-5 h-5 text-cyan-400" />
                <span>مقارنة المنتجات ({compareItems.length})</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCompareIds([]);
                    setShowCompareModal(false);
                  }}
                  className="px-3 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                >
                  مسح المقارنة
                </button>
                <button
                  type="button"
                  onClick={() => setShowCompareModal(false)}
                  aria-label="إغلاق المقارنة"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="text-right py-2.5 px-3 text-slate-400 font-semibold">المواصفة</th>
                    {compareItems.map((ci) => (
                      <th key={ci.id} className="text-right py-2.5 px-3 min-w-[170px]">
                        <div className="flex items-center gap-2.5">
                          <ProductArtwork item={ci} className="w-12 h-12 rounded-md shrink-0" />
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm text-slate-100 truncate">{ci.nameAr}</div>
                            <div className="text-[11px] text-slate-400 font-normal">{ci.brand}</div>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  <tr>
                    <td className="py-2.5 px-3 text-slate-400">السعر الفعلي</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-2.5 px-3 font-mono-nums font-extrabold text-emerald-400">
                        ${getEffectivePrice(ci, day).toLocaleString('en-US')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-400">الفئة والمستوى</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-2.5 px-3 text-amber-300 font-bold">
                        المستوى {ci.tier} ({TIER_LABELS_AR[ci.tier]})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-400">التقييم</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-2.5 px-3 font-mono-nums text-amber-400">
                        ★ {ci.rating.toFixed(1)} ({ci.reviewsCount})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-400">الأداء / الجودة</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-2.5 px-3 font-mono-nums text-cyan-300">
                        أداء {ci.stats.performance} · جودة {ci.stats.quality}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-400">السرعة / الاعتمادية</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-2.5 px-3 font-mono-nums text-slate-200">
                        سرعة {ci.stats.speed} · اعتمادية {ci.stats.reliability}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 text-slate-400">المواصفات المختصرة</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-2.5 px-3 text-slate-300">
                        {ci.specs.summaryAr}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-3 text-slate-400">إجراء</td>
                    {compareItems.map((ci) => (
                      <td key={ci.id} className="py-3 px-3">
                        <button
                          type="button"
                          disabled={ci.unlockSubs ? subscribers < ci.unlockSubs : false}
                          onClick={() => addToCart(ci.id)}
                          className="w-full py-1.5 px-3 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold cursor-pointer"
                        >
                          أضف للسلة
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
