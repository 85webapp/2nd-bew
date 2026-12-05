import React, { useEffect, useRef, useState } from 'react';

export type BannerCategory =
  | 'agreements'
  | 'registrations'
  | 'insurance'
  | 'filings'
  | 'notices'
  | 'website'
  | 'bank-loans'
  | 'support';

interface CategoryBannerProps {
  category: BannerCategory;
}

const BANNER_SLIDES: { id: BannerCategory; label: string }[] = [
  { id: 'agreements', label: 'Agreements & Affidavits' },
  { id: 'registrations', label: 'Registrations' },
  { id: 'insurance', label: 'Insurance' },
  { id: 'filings', label: 'Filings' },
  { id: 'notices', label: 'Notices' },
  { id: 'website', label: 'Website' },
  { id: 'bank-loans', label: 'Bank Loans' },
  { id: 'support', label: '24/7 Help Desk' }
];

export const CategoryBanner: React.FC<CategoryBannerProps> = ({ category }) => {
  const initialIndex = Math.max(0, BANNER_SLIDES.findIndex((s) => s.id === category));
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);
  const [dragOffsetPx, setDragOffsetPx] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    source: 'mouse' | 'touch' | null;
    startX: number;
    startY: number;
    lockedAxis: 'x' | 'y' | null;
    currentDx: number;
  }>({
    active: false,
    source: null,
    startX: 0,
    startY: 0,
    lockedAxis: null,
    currentDx: 0
  });

  // Sync banner position when top Home category tab changes
  useEffect(() => {
    const targetIdx = BANNER_SLIDES.findIndex((s) => s.id === category);
    if (targetIdx !== -1) {
      setActiveIndex(targetIdx);
      setDragOffsetPx(0);
      setIsDragging(false);
    }
  }, [category]);

  const commitSwipe = (dx: number) => {
    const width = containerRef.current?.clientWidth || 320;
    const threshold = Math.min(64, Math.max(32, width * 0.14));

    // Swipe Left (dx < 0) -> Next image; Swipe Right (dx > 0) -> Previous image
    if (dx <= -threshold && activeIndex < BANNER_SLIDES.length - 1) {
      setActiveIndex((prev) => Math.min(BANNER_SLIDES.length - 1, prev + 1));
    } else if (dx >= threshold && activeIndex > 0) {
      setActiveIndex((prev) => Math.max(0, prev - 1));
    }

    setDragOffsetPx(0);
    setIsDragging(false);
  };

  const applyRubberBand = (dx: number) => {
    const atStartEdge = activeIndex === 0 && dx > 0;
    const atEndEdge = activeIndex === BANNER_SLIDES.length - 1 && dx < 0;
    return atStartEdge || atEndEdge ? dx * 0.3 : dx;
  };

  // Mouse click-and-drag handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    gestureRef.current = {
      active: true,
      source: 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      lockedAxis: 'x',
      currentDx: 0
    };
    setIsDragging(true);
    setDragOffsetPx(0);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.source !== 'mouse') return;
    const dx = e.clientX - g.startX;
    g.currentDx = dx;
    setDragOffsetPx(applyRubberBand(dx));
  };

  const handleMouseEnd = () => {
    const g = gestureRef.current;
    if (!g.active || g.source !== 'mouse') return;
    const finalDx = g.currentDx;
    g.active = false;
    g.source = null;
    g.lockedAxis = null;
    g.currentDx = 0;
    commitSwipe(finalDx);
  };

  // Mobile touch swipe handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    gestureRef.current = {
      active: true,
      source: 'touch',
      startX: touch.clientX,
      startY: touch.clientY,
      lockedAxis: null,
      currentDx: 0
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.source !== 'touch' || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;

    if (g.lockedAxis === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (g.lockedAxis === 'x') {
        setIsDragging(true);
      }
    }

    if (g.lockedAxis !== 'x') return;
    g.currentDx = dx;
    setDragOffsetPx(applyRubberBand(dx));
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (!g.active || g.source !== 'touch') return;
    const wasHorizontal = g.lockedAxis === 'x';
    const finalDx = g.currentDx;
    g.active = false;
    g.source = null;
    g.lockedAxis = null;
    g.currentDx = 0;
    if (wasHorizontal) {
      commitSwipe(finalDx);
    } else {
      setDragOffsetPx(0);
      setIsDragging(false);
    }
  };

  const renderSlideContent = (slideId: BannerCategory) => {
    switch (slideId) {
      case 'agreements':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto flex items-center justify-center">
            <img
              src="/assets/aistudio/1000152949-removebg-preview_487fda73.png"
              alt="Buy Now Pay Later - Easier and can pay later - Cotrix tcg"
              draggable={false}
              className="w-full max-w-[340px] sm:max-w-[380px] h-auto object-contain select-none transition-transform duration-300 hover:scale-[1.02]"
              loading="eager"
              decoding="async"
              fetchPriority="high"
            />
          </div>
        );

      case 'registrations':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto flex items-center justify-center">
            <img
              src="/assets/aistudio/1000152947-removebg-preview_3822696d.png"
              alt="Smart Legal Documentation - Handshake Registration - Cotrix tcg"
              draggable={false}
              className="w-full max-w-[340px] sm:max-w-[380px] h-auto object-contain select-none transition-transform duration-300 hover:scale-[1.02]"
              loading="eager"
              decoding="async"
            />
          </div>
        );

      case 'insurance':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto overflow-hidden rounded-2xl border border-slate-200/90 shadow-sm bg-white">
            <img
              src="/assets/aistudio/Online_Shopping_Facebook_Cover_in_Sage_Green_Brown_Minimalist_Style__1__6d85c5ee.png"
              alt="Home Delivery - Nationwide Delivery - Make Now - Cotrix tcg"
              draggable={false}
              className="w-full h-auto object-cover select-none transition-transform duration-300 hover:scale-[1.01]"
              loading="eager"
              decoding="async"
            />
          </div>
        );

      case 'filings':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto flex items-center justify-center">
            <img
              src="/assets/aistudio/1000152955-removebg-preview_1c3b5609.png"
              alt="Fast Speed Agreement Affidavits - Make in 10 minutes - Cotrix tcg"
              draggable={false}
              className="w-full max-w-[340px] sm:max-w-[380px] h-auto object-contain select-none transition-transform duration-300 hover:scale-[1.02]"
              loading="eager"
              decoding="async"
            />
          </div>
        );

      case 'notices':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto flex items-center justify-center">
            <img
              src="/assets/aistudio/1000152971-removebg-preview_d751f20e.png"
              alt="Got a Notice? Don't Panic, We Solve It - Thynk Unlimited"
              draggable={false}
              className="w-full max-w-[340px] sm:max-w-[380px] h-auto object-contain select-none transition-transform duration-300 hover:scale-[1.02]"
              loading="eager"
              decoding="async"
            />
          </div>
        );

      case 'website':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto overflow-hidden rounded-2xl border border-slate-200/90 shadow-sm bg-black">
            <img
              src="/assets/aistudio/Lifestyle_Website_in_Green_Black_Yellow_Reality_Warp_Style_0d5c4afa.png"
              alt="Lifestyle Website Online Store Retail"
              draggable={false}
              className="w-full h-auto object-cover select-none transition-transform duration-300 hover:scale-[1.01]"
              loading="eager"
              decoding="async"
            />
          </div>
        );

      case 'bank-loans':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto overflow-hidden rounded-2xl border border-slate-200/90 shadow-sm bg-white">
            <img
              src="/assets/aistudio/1794145074867_7db683d0.png"
              alt="Open Account, Make Reports - Bank Loan & Financial Documentation"
              draggable={false}
              className="w-full h-auto object-cover select-none transition-transform duration-300 hover:scale-[1.01]"
              loading="eager"
              decoding="async"
            />
          </div>
        );

      case 'support':
        return (
          <div className="w-full max-w-sm sm:max-w-md mx-auto overflow-hidden rounded-2xl border border-slate-200/90 shadow-sm bg-[#faf7ec]">
            <img
              src="/assets/aistudio/1795504073433_6f88efd7.png"
              alt="Cotrix TCG Help Desk 24/7 - Helpdesk support, whenever your team needs it"
              draggable={false}
              className="w-full h-auto object-cover select-none transition-transform duration-300 hover:scale-[1.01]"
              loading="eager"
              decoding="async"
            />
          </div>
        );
    }
  };

  return (
    <div
      ref={containerRef}
      aria-roledescription="carousel"
      aria-label="Category Highlight Banners"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseEnd}
      onMouseLeave={handleMouseEnd}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="my-6 w-full overflow-hidden touch-pan-y select-none cursor-grab active:cursor-grabbing"
    >
      <div
        className={`flex items-center ${isDragging ? '' : 'transition-transform duration-300 ease-out'}`}
        style={{
          transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`
        }}
      >
        {BANNER_SLIDES.map((slide) => (
          <div
            key={slide.id}
            className="w-full shrink-0 flex items-center justify-center"
          >
            {renderSlideContent(slide.id)}
          </div>
        ))}
      </div>
    </div>
  );
};
