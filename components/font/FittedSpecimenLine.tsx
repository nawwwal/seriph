'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToFontFamilyLoad } from './fontLoadRegistry';
import {
  calculateSpecimenScale,
  invalidateSpecimenInkDensityForFamily,
} from './specimenInkMetrics';

interface FittedSpecimenLineProps {
  allowGrowth?: boolean;
  children: string;
  className: string;
  fontFamily?: string;
  frameClassName: string;
  hiddenFromScreenReaders?: boolean;
  inView?: boolean;
  minFill?: number;
  onScaleChange?: (scale: number) => void;
  preferredScale?: number;
  targetFill?: number;
}

/** Correct measured outliers while leaving ordinary specimens at their authored size. */
export default function FittedSpecimenLine({
  allowGrowth = false,
  children,
  className,
  fontFamily,
  frameClassName,
  hiddenFromScreenReaders = false,
  inView = true,
  minFill = 0,
  onScaleChange,
  preferredScale = 1,
  targetFill = 0,
}: FittedSpecimenLineProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const frameIdRef = useRef(0);
  const onScaleChangeRef = useRef(onScaleChange);
  const fitParamsRef = useRef({ allowGrowth, children, minFill, preferredScale, targetFill });
  const [scale, setScale] = useState(1);

  const scheduleFit = useCallback(() => {
    cancelAnimationFrame(frameIdRef.current);
    frameIdRef.current = requestAnimationFrame(() => {
      const frame = frameRef.current;
      const text = textRef.current;
      if (!frame || !text || text.offsetWidth === 0) return;
      const params = fitParamsRef.current;
      const nextScale = calculateSpecimenScale({
        allowGrowth: params.allowGrowth,
        frame,
        minFill: params.minFill,
        preferredScale: params.preferredScale,
        targetFill: params.targetFill,
        text: params.children,
        textElement: text,
      });
      setScale((current) => (Math.abs(current - nextScale) < 0.002 ? current : nextScale));
      onScaleChangeRef.current?.(nextScale);
    });
  }, []);

  useEffect(() => {
    onScaleChangeRef.current = onScaleChange;
  }, [onScaleChange]);

  useEffect(() => {
    fitParamsRef.current = { allowGrowth, children, minFill, preferredScale, targetFill };
    if (inView) scheduleFit();
  }, [allowGrowth, children, inView, minFill, preferredScale, scheduleFit, targetFill]);

  useEffect(() => {
    if (!inView) return;
    let disposed = false;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleFit) : null;
    if (observer && frameRef.current) observer.observe(frameRef.current);
    if (observer && textRef.current) observer.observe(textRef.current);

    let unsubscribe = () => {};
    if (fontFamily) {
      unsubscribe = subscribeToFontFamilyLoad(fontFamily, () => {
        invalidateSpecimenInkDensityForFamily(fontFamily);
        scheduleFit();
      });
    } else if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!disposed) scheduleFit();
      });
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameIdRef.current);
      observer?.disconnect();
      unsubscribe();
    };
  }, [fontFamily, inView, scheduleFit]);

  return (
    <div
      ref={frameRef}
      className={`w-full overflow-visible [clip-path:inset(-200%_0_-200%_0)] ${frameClassName}`}
    >
      <span
        ref={textRef}
        className={`inline-block whitespace-nowrap ${className}`}
        style={{ transform: `scale(${scale})`, transformOrigin: 'left center' }}
        aria-hidden={hiddenFromScreenReaders || undefined}
      >
        {children}
      </span>
    </div>
  );
}
