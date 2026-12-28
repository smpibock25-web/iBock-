import { useCallback, useEffect, useState } from 'react';
import type { PointerContext } from '../types';

const DEFAULT_POINTER: PointerContext = {
  x: 0,
  y: 0,
  normalizedX: 0,
  normalizedY: 0,
  elementLabel: '',
  elementId: '',
  elementTag: '',
  elementRole: '',
  snippet: '',
};

/**
 * Tracks real pointer coordinates and identifies the workspace element
 * under the user's cursor, supporting highlighted guided targets.
 */
export function usePointerAwareness() {
  const [pointer, setPointer] = useState<PointerContext>(DEFAULT_POINTER);
  const [lastHighlightedId, setLastHighlightedId] = useState<string>('');

  useEffect(() => {
    let rafId = 0;
    let pendingEvent: MouseEvent | null = null;

    const flush = () => {
      rafId = 0;
      const ev = pendingEvent;
      if (!ev) return;
      pendingEvent = null;

      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      const normalizedX = (ev.clientX / w) * 2 - 1;
      const normalizedY = -((ev.clientY / h) * 2 - 1);

      const rawTarget = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const labeled = rawTarget?.closest?.('[data-ml-label], [data-ml-id], button, a, input, textarea, select') as HTMLElement | null;

      const elementLabel =
        labeled?.getAttribute('data-ml-label') ||
        labeled?.getAttribute('aria-label') ||
        labeled?.textContent?.trim().slice(0, 48) ||
        '';

      const elementId = labeled?.getAttribute('data-ml-id') || labeled?.id || '';
      const elementTag = labeled?.tagName?.toLowerCase() || '';
      const elementRole = labeled?.getAttribute('role') || '';
      const snippet = labeled?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 120) || '';

      setPointer({
        x: Math.round(ev.clientX),
        y: Math.round(ev.clientY),
        normalizedX,
        normalizedY,
        elementLabel,
        elementId,
        elementTag,
        elementRole,
        snippet,
      });
    };

    const handleMove = (ev: MouseEvent) => {
      pendingEvent = ev;
      if (!rafId) {
        rafId = requestAnimationFrame(flush);
      }
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const highlightElementById = useCallback((id: string) => {
    const el =
      (document.querySelector(`[data-ml-id="${id}"]`) as HTMLElement | null) ||
      document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ml-target-highlight');
    setLastHighlightedId(id);
    window.setTimeout(() => {
      el.classList.remove('ml-target-highlight');
    }, 2400);
    return true;
  }, []);

  const clickElementById = useCallback((id: string) => {
    const el =
      (document.querySelector(`[data-ml-id="${id}"]`) as HTMLElement | null) ||
      document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ml-target-highlight');
    window.setTimeout(() => {
      el.click();
      el.classList.remove('ml-target-highlight');
    }, 450);
    return true;
  }, []);

  const focusElementById = useCallback((id: string) => {
    const el =
      (document.querySelector(`[data-ml-id="${id}"]`) as HTMLElement | null) ||
      document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ml-target-highlight');
    el.focus();
    window.setTimeout(() => {
      el.classList.remove('ml-target-highlight');
    }, 1800);
    return true;
  }, []);

  return {
    pointer,
    lastHighlightedId,
    highlightElementById,
    clickElementById,
    focusElementById,
  };
}
