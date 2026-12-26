import { useEffect } from 'react';

const LIQUID_SHEEN_SELECTOR = [
  'button',
  '.wc-whisper-pill',
  '.wc-action-capsule',
  '.wc-house-vp-pill',
  '.wc-house-tile',
  '.wc-tarot-card',
  '.wc-control-popover',
  '.wc-build-popover',
  '.wc-museum-placard',
].join(', ');

const RIPPLE_BUTTON_SELECTOR = [
  '.wc-primary-btn',
  '.wc-pill-btn',
  '.wc-circle-glass-btn',
  '.wc-utility-pill-btn',
  '.wc-capsule-btn',
  '.wc-palette-item',
  '.wc-cc-tile',
  '.wc-house-vp-pill',
  '.wc-house-tile',
  '.wc-ceramic-dice-dish',
  '.wc-bronze-sum-coin',
  '.wc-segment-item',
].join(', ');

/**
 * Universal Apple Liquid-Glass Pointer Caustic & Click Refraction Ripple Engine (#103)
 * - Tracks live cursor (--mx, --my) on glass pills/buttons/cards for curved specular sheen
 * - Spawns expanding radial liquid refraction rings on pointerdown without React re-renders
 */
export function useLiquidButtonFX(): void {
  useEffect(() => {
    let lastSheenEl: HTMLElement | null = null;

    const handlePointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest(
        LIQUID_SHEEN_SELECTOR
      ) as HTMLElement | null;

      if (lastSheenEl && lastSheenEl !== target) {
        lastSheenEl.style.removeProperty('--mx');
        lastSheenEl.style.removeProperty('--my');
        lastSheenEl.removeAttribute('data-liquid-hover');
      }

      if (!target) {
        lastSheenEl = null;
        return;
      }

      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      const yPct = ((e.clientY - rect.top) / rect.height) * 100;
      target.style.setProperty('--mx', `${xPct.toFixed(1)}%`);
      target.style.setProperty('--my', `${yPct.toFixed(1)}%`);
      target.setAttribute('data-liquid-hover', '1');
      lastSheenEl = target;
    };

    const handlePointerDown = (e: PointerEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest(
        RIPPLE_BUTTON_SELECTOR
      ) as HTMLElement | null;
      if (!btn) return;
      if ((btn as HTMLButtonElement).disabled) return;

      const rect = btn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // Spawn radial expanding liquid refraction ripple from exact click point
      const isMedallion = btn.classList.contains('wc-house-medallion-btn');
      const ripple = document.createElement('span');
      ripple.className = isMedallion
        ? 'wc-crest-pulse-ring'
        : 'wc-liquid-ripple';

      if (!isMedallion) {
        const size = Math.max(rect.width, rect.height) * 1.45;
        ripple.style.width = `${size}px`;
        ripple.style.height = `${size}px`;
        ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
        ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      }

      btn.appendChild(ripple);
      ripple.addEventListener(
        'animationend',
        () => {
          ripple.remove();
        },
        { once: true }
      );
      // Fallback cleanup in case reduced motion cancels animationend
      window.setTimeout(() => {
        if (ripple.parentNode) ripple.remove();
      }, 650);

      // Spring release class pulse
      btn.classList.remove('wc-spring-pop');
      void btn.offsetWidth;
      btn.classList.add('wc-spring-pop');
      window.setTimeout(() => {
        btn.classList.remove('wc-spring-pop');
      }, 360);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);
}
