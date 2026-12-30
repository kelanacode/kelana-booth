import React, { useEffect, useRef, useState } from 'react';
import { useNearViewport } from '../../hooks/useNearViewport';
import { IconImage } from './AdminIcons';

interface LazyThumbProps {
  src: string;
  alt: string;
  className?: string;
  iconClassName?: string;
}

/**
 * Session preview that downloads only when it is about to be seen. The files
 * are full print sheets (about 2 MB each), and the browser's own loading="lazy"
 * starts them thousands of pixels early on slow connections. One that scrolls
 * away before it finished is dropped, so the visible ones get the bandwidth.
 */
export const LazyThumb: React.FC<LazyThumbProps> = ({ src, alt, className = '', iconClassName = 'h-10 w-10' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(ref, 200);
  const [status, setStatus] = useState<'idle' | 'loaded' | 'failed'>('idle');

  useEffect(() => setStatus('idle'), [src]);
  // A failed download gets another try the next time it scrolls into view.
  useEffect(() => {
    if (!near) setStatus((current) => (current === 'failed' ? 'idle' : current));
  }, [near]);

  return (
    <span ref={ref} className={`block h-full w-full ${status === 'idle' ? 'pb-shimmer' : ''}`}>
      {status === 'failed' ? (
        <span className="grid h-full place-items-center text-white/25" title="Preview failed to load">
          <IconImage className={iconClassName} />
        </span>
      ) : (
        (near || status === 'loaded') && (
          <img
            src={src}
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
