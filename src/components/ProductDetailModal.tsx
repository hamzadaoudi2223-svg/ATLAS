import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  GitCompareArrows,
  Heart,
  Rotate3d,
  ShoppingCart,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { getDailyDealDiscount, getEffectivePrice } from '../game/economy';
import { buildPreviewModel } from '../game/models3d';
import { buildSpecTableRows, generateProductReviews } from '../game/reviews';
import {
  SLOT_LABELS_AR,
  TIER_LABELS_AR,
  type CatalogItem,
} from '../types/game';
import { ProductArtwork } from './ProductArtwork';

interface ProductDetailModalProps {
  item: CatalogItem;
  day: number;
  subscribers: number;
  inWishlist: boolean;
  inCompare: boolean;
  compareDisabled: boolean;
  onAddToCart: (itemId: string) => void;
  onToggleWishlist: (itemId: string) => void;
  onToggleCompare: (itemId: string) => void;
  onClose: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function ProductDetailModal({
  item,
  day,
  subscribers,
  inWishlist,
  inCompare,
  compareDisabled,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onClose,
}: ProductDetailModalProps) {
  const previewMountRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [addedNotice, setAddedNotice] = useState(false);

  const discountPct = getDailyDealDiscount(item.id, day);
  const effectivePrice = getEffectivePrice(item, day);
  const locked = item.unlockSubs ? subscribers < item.unlockSubs : false;
  const specRows = useMemo(() => buildSpecTableRows(item), [item]);
  const reviews = useMemo(() => generateProductReviews(item), [item]);

  useEffect(() => {
    if (viewMode !== '3d') return;
    const mount = previewMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = mount.clientWidth || 320;
    const height = mount.clientHeight || 240;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 30);
    camera.position.set(1.55, 1.05, 1.9);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight('#e2e8f0', '#1e293b', 1.25);
    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(2.4, 3.6, 2.5);
    const rim = new THREE.DirectionalLight('#38bdf8', 0.9);
    rim.position.set(-2.5, 1.4, -2.0);
    scene.add(hemi, key, rim);

    const modelGroup = buildPreviewModel(item, isSoftwareGl);
    scene.add(modelGroup);

    let dragging = false;
    let lastX = 0;
    let userYaw = 0.35;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      userYaw += dx * 0.012;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;

    const renderFrame = () => {
      if (disposed || !renderer) return;
      if (!dragging) {
        userYaw += isSoftwareGl ? 0.025 : 0.012;
      }
      modelGroup.rotation.y = userYaw;
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(renderFrame);
        }, 70);
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer?.dispose();
      mount.innerHTML = '';
    };
  }, [item, viewMode]);

  const handleAdd = () => {
    onAddToCart(item.id);
    setAddedNotice(true);
    window.setTimeout(() => setAddedNotice(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/85 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`تفاصيل ${item.nameAr}`}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800 bg-slate-950/80">
          <div className="min-w-0">
            <div className="text-xs text-amber-400 font-semibold truncate">
              {item.brand} · {SLOT_LABELS_AR[item.category]} · الفئة {item.tier} ({TIER_LABELS_AR[item.tier]})
            </div>
            <h2 className="text-base md:text-lg font-extrabold text-slate-100 truncate">
              {item.nameAr}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تفاصيل المنتج"
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Media / 3D Turntable */}
            <div className="space-y-2.5">
              <div className="relative h-64 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
                {viewMode === '3d' ? (
                  <>
                    <div
                      ref={previewMountRef}
                      data-testid="product-3d-preview"
                      className="w-full h-full cursor-grab active:cursor-grabbing"
                    />
                    <span className="absolute bottom-2.5 right-3 text-[11px] text-slate-400 bg-slate-950/80 px-2.5 py-1 rounded-md border border-slate-800 pointer-events-none">
                      اسحب لتدوير المجسم ثلاثي الأبعاد
                    </span>
                  </>
                ) : (
                  <ProductArtwork item={item} className="w-full h-full" />
                )}

                {discountPct > 0 && (
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 text-white text-xs font-extrabold">
                    <Tag className="w-3.5 h-3.5" />
                    <span>خصم اليوم -{discountPct}%</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    viewMode === '3d'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Rotate3d className="w-4 h-4" />
                  <span>معاينة 3D تفاعلية</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    viewMode === '2d'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  صورة المنتج
                </button>
              </div>
            </div>

            {/* Product Summary & Actions */}
            <div className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="text-xs text-slate-400 font-mono-nums">{item.name}</div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 text-sm text-amber-400">
                    <Star className="w-4 h-4 fill-current" />
                    <span className="font-mono-nums font-extrabold">{item.rating.toFixed(1)}</span>
                    <span className="text-xs text-slate-400">
                      ({item.reviewsCount.toLocaleString('en-US')} تقييم)
                    </span>
                  </div>
                  {item.isBestSeller && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[11px] font-bold">
                      الأكثر مبيعاً
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-mono-nums font-extrabold text-emerald-400">
                    ${effectivePrice.toLocaleString('en-US')}
                  </span>
                  {discountPct > 0 && (
                    <span className="text-sm font-mono-nums line-through text-slate-500">
                      ${item.price.toLocaleString('en-US')}
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-200 leading-relaxed">
                  {item.description_ar}
                </p>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-cyan-300 font-medium">
                  {item.specs.summaryAr}
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={locked}
                  onClick={handleAdd}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-extrabold text-sm cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>
                    {locked
                      ? `يتطلب ${item.unlockSubs?.toLocaleString('en-US')} مشترك`
                      : addedNotice
                        ? 'تمت الإضافة إلى السلة!'
                        : 'أضف إلى السلة'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(item.id)}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                      inWishlist
                        ? 'bg-rose-950/60 border-rose-500 text-rose-300'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${inWishlist ? 'fill-current' : ''}`} />
                    <span>{inWishlist ? 'في المفضلة' : 'أضف للمفضلة'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={compareDisabled && !inCompare}
                    onClick={() => onToggleCompare(item.id)}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-40 ${
                      inCompare
                        ? 'bg-cyan-950/60 border-cyan-500 text-cyan-300'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <GitCompareArrows className="w-4 h-4" />
                    <span>{inCompare ? 'محدد للمقارنة' : 'مقارنة'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Arabic Spec Table */}
          <section aria-label="المواصفات الفنية">
            <h3 className="text-sm font-extrabold text-slate-100 mb-2.5">
              المواصفات التقنية الكاملة
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {specRows.map((row) => (
                <div
                  key={row.labelAr}
                  className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs"
                >
                  <span className="text-slate-400">{row.labelAr}</span>
                  <span className="font-mono-nums font-bold text-slate-100">{row.value}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Customer Reviews */}
          <section aria-label="تقييمات المستخدمين">
            <h3 className="text-sm font-extrabold text-slate-100 mb-2.5">
              آراء صناع المحتوى والمستخدمين
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-200">{rev.author}</span>
                    <span className="text-slate-500 text-[11px]">{rev.dateAr}</span>
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3 h-3 fill-current" />
                    ))}
                  </div>
                  <p className="text-slate-300 leading-relaxed">{rev.commentAr}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
