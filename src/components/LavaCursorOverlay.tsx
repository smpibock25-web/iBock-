import { MousePointer2 } from 'lucide-react';

interface LavaCursorOverlayProps {
  visible: boolean;
  x: number;
  y: number;
  clicking: boolean;
  showCoords?: boolean;
  label?: string;
}

/**
 * In-app Mouse Lava linked pointer overlay.
 * Combines a crisp volcanic pointer arrow with a miniature obsidian-and-lava
 * Mouse Lava emblem so the cursor is visibly linked to the character.
 * Always pointer-events-none so real touch/mouse input is never blocked.
 */
export function LavaCursorOverlay({
  visible,
  x,
  y,
  clicking,
  showCoords = true,
  label,
}: LavaCursorOverlayProps) {
  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[90] transition-transform duration-200 ease-out"
      style={{
        transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`,
      }}
    >
      {/* Ember click ripple when user approves a tap */}
      {clicking && (
        <span className="absolute -left-6 -top-6 h-12 w-12 animate-ping rounded-full border-2 border-[#FFB020] bg-[#FF5A1F]/25" />
      )}

      {/* Primary volcanic pointer tip + linked mini Mouse Lava head badge */}
      <div className="relative -ml-1 -mt-1 flex items-start gap-1">
        <div className="relative flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5A1F]/25 ring-1 ring-[#FFB020]/80">
          <MousePointer2
            className="h-5 w-5 -rotate-12 fill-[#FF5A1F] text-[#FFF3D6]"
            strokeWidth={2}
          />
        </div>

        {/* Miniature volcanic mouse emblem physically linked beside arrow */}
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#FF5A1F]/45 bg-[#141210]/95 px-2 py-0.5">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <circle cx="7" cy="7" r="4.2" fill="#2A201C" stroke="#FF5A1F" strokeWidth="1.6" />
            <circle cx="17" cy="7" r="4.2" fill="#2A201C" stroke="#FF5A1F" strokeWidth="1.6" />
            <circle cx="12" cy="14" r="6.8" fill="#1F1916" stroke="#FF7A28" strokeWidth="1.6" />
            <circle cx="9.6" cy="13.2" r="1.4" fill="#FFB020" />
            <circle cx="14.4" cy="13.2" r="1.4" fill="#FFB020" />
            <circle cx="12" cy="16.2" r="1" fill="#FF5A1F" />
          </svg>
          <span className="whitespace-nowrap text-[10px] font-semibold text-[#FFB020] tabular-nums">
            {showCoords ? `${Math.round(x)}, ${Math.round(y)}` : label || 'Mouse Lava'}
          </span>
        </div>
      </div>
    </div>
  );
}
