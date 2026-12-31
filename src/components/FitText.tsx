import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

interface FitTextProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Horizontal alignment of the scaled text */
  align?: 'left' | 'center';
  /** Minimum scale factor before we stop shrinking */
  minScale?: number;
}

/**
 * Shrinks its content so it always fits inside its parent element's width.
 * Uses font-size scaling (not transforms) so the text never paints outside
 * the container box, which keeps long currency amounts fully visible.
 */
export default function FitText({ children, className, style, align = 'left', minScale = 0.3 }: FitTextProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);

  const measure = () => {
    const wrap = wrapRef.current;
    const inner = innerRef.current;
    if (!wrap || !inner) return;

    const available = wrap.clientWidth;
    if (!available) return;

    // Measure the natural (unscaled) width by temporarily resetting font-size.
    const prevFontSize = inner.style.fontSize;
    inner.style.fontSize = '100%';
    const natural = inner.scrollWidth;
    inner.style.fontSize = prevFontSize;
    if (!natural) return;

    // 1px safety margin so rounding never pushes a glyph past the edge.
    const next = Math.min(1, Math.max(minScale, (available - 1) / natural));
    setScale(prev => (Math.abs(prev - next) > 0.005 ? next : prev));
  };

  useLayoutEffect(measure);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const ro = new ResizeObserver(() => measure());
    ro.observe(wrap);
    window.addEventListener('resize', measure);
    const raf = requestAnimationFrame(measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={wrapRef}
      className={`w-full min-w-0 overflow-hidden ${align === 'center' ? 'text-center' : 'text-left'} ${className ?? ''}`}
      style={style}
    >
      <span
        ref={innerRef}
        style={{
          display: 'inline-block',
          maxWidth: '100%',
          whiteSpace: 'nowrap',
          fontSize: `${(scale * 100).toFixed(2)}%`,
          lineHeight: 1.15,
        }}
      >
        {children}
      </span>
    </div>
  );
}
