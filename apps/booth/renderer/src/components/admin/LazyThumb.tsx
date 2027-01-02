import React, { useEffect, useRef, useState } from 'react';
import { useNearViewport } from '../../hooks/useNearViewport';
import { IconImage } from './AdminIcons';

interface LazyThumbProps {
  src: string;
  alt: string;
  className?: string;
  iconClassName?: string;
}

/** Waits before trying a failed download again; after the last one the icon stays. */
const RETRY_AFTER = [2_000, 5_000, 15_000];
/** A download still hanging after this long is started over (the last try may take as long as it needs). */
const HUNG_AFTER = 30_000;

/**
 * Session preview that downloads only when it is about to be seen. The
 * browser's own loading="lazy" starts thousands of pixels early on slow
 * connections. One that scrolls
 * away before it finished is dropped, so the visible ones get the bandwidth.
 *
 * A dropped or hanging connection is retried by itself, so one bad moment on the
 * venue's internet does not leave a card empty until the page is reloaded.
 */
export const LazyThumb: React.FC<LazyThumbProps> = ({ src, alt, className = '', iconClassName = 'h-10 w-10' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(ref, 200);
  const [status, setStatus] = useState<'idle' | 'loaded' | 'failed'>('idle');

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setStatus('idle');
    setAttempt(0);
  }, [src]);
  // Out of view: start afresh the next time it scrolls in.
  useEffect(() => {
    if (near || status === 'loaded') return;
    setStatus('idle');
    setAttempt(0);
  }, [near, status]);
  useEffect(() => {
    if (!near || status === 'loaded' || attempt >= RETRY_AFTER.length) return;
    const timer = window.setTimeout(
      () => {
        setAttempt(attempt + 1);
        setStatus('idle');
      },
      status === 'failed' ? RETRY_AFTER[attempt] : HUNG_AFTER,
    );
    return () => window.clearTimeout(timer);
  }, [near, status, attempt]);

  return (
    <span ref={ref} className={`block h-full w-full ${status === 'idle' ? 'pb-shimmer' : ''}`}>
      {status === 'failed' ? (
        <span className="grid h-full place-items-center text-pbx-ui-ink-muted" title="Preview failed to load">
          <IconImage className={iconClassName} />
        </span>
      ) : (
        (near || status === 'loaded') && (
          <img
            key={attempt}
            src={attempt > 0 ? `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}` : src}
            alt={alt}
            decoding="async"
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('failed')}
            className={`h-full w-full transition-opacity ${status === 'loaded' ? 'opacity-100' : 'opacity-0'} ${className}`}
          />
        )
      )}
    </span>
  );
};
