import { RefObject, useEffect, useState } from 'react';

/**
 * True while the element is inside (or within `margin` px of) the visible part
 * of the page. The admin scrolls its <main>, not the document, and a margin only
 * counts on the observer's own root, so that <main> is the root when there is one.
 */
export const useNearViewport = (ref: RefObject<Element>, margin: number): boolean => {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) {
      setNear(false);
      return;
    }
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), {
      root: element.closest('main'),
      rootMargin: `${margin}px 0px`,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin]);
  return near;
};
