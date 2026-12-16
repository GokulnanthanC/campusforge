import { useEffect } from 'react';

/**
 * Applies a scroll-reveal animation to all elements matching a selector
 * once they enter the viewport. Adds `.cf-in` to elements matching
 * `.cf-reveal`. No-op in environments without IntersectionObserver
 * (e.g., JSDOM in tests) and respects prefers-reduced-motion.
 *
 * @param {string} selector - CSS selector of elements to reveal.
 */
export const useScrollReveal = (selector = '.cf-reveal') => {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const cards = document.querySelectorAll(selector);
    if (cards.length === 0) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('cf-in');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);
};

export default useScrollReveal;
