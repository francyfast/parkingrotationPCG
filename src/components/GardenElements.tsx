interface TreeProps {
  size?: number;
  variant?: 'olive' | 'cypress' | 'oak' | 'blossom';
  className?: string;
}

/**
 * Architectural top-down tree canopy with soft directional sunlight shadow.
 * Crafted to blend harmoniously into a sunlit Italian condominium courtyard.
 */
export function GardenTree({ size = 58, variant = 'oak', className = '' }: TreeProps) {
  const palettes = {
    oak: {
      outer: '#2F6431',
      mid: '#448241',
      inner: '#61A252',
      highlight: '#85BF6B',
    },
    olive: {
      outer: '#4A6B4A',
      mid: '#678A63',
      inner: '#86AA7E',
      highlight: '#A9C49E',
    },
    cypress: {
      outer: '#264F2C',
      mid: '#34693A',
      inner: '#4A824B',
      highlight: '#689D60',
    },
    blossom: {
      outer: '#3B6D38',
      mid: '#528A49',
      inner: '#74A963',
      highlight: '#F6E8EA',
    },
  };

  const c = palettes[variant];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      {/* Sunlit cast shadow on lawn (south-east) */}
      <ellipse cx="45" cy="46" rx="28" ry="26" fill="rgba(22, 46, 20, 0.28)" />

      {/* Outer scalloped foliage silhouette */}
      <path
        d="M40 10 C50 8, 59 13, 62 21 C70 25, 72 35, 68 43 C70 53, 64 62, 55 64 C48 70, 35 71, 27 65 C18 63, 12 55, 13 46 C8 38, 10 27, 18 22 C21 13, 30 9, 40 10 Z"
        fill={c.outer}
      />

      {/* Mid canopy volume */}
      <path
        d="M39 14 C48 13, 55 17, 58 24 C65 28, 66 36, 62 43 C63 51, 58 58, 51 60 C44 65, 33 65, 27 59 C20 57, 16 50, 17 43 C14 36, 16 28, 22 24 C26 17, 32 14, 39 14 Z"
        fill={c.mid}
      />

      {/* Sunlit upper-left foliage clusters */}
      <circle cx="32" cy="29" r="13" fill={c.inner} opacity="0.92" />
      <circle cx="46" cy="28" r="10" fill={c.inner} opacity="0.72" />
      <circle cx="28" cy="43" r="10" fill={c.inner} opacity="0.6" />

      {/* Top highlight crown */}
      <circle cx="30" cy="25" r="6" fill={c.highlight} opacity={variant === 'blossom' ? '0.92' : '0.45'} />
      <circle cx="39" cy="22" r="4" fill={c.highlight} opacity={variant === 'blossom' ? '0.88' : '0.35'} />

      {variant === 'blossom' && (
        <>
          <circle cx="48" cy="31" r="3" fill="#FDE8EC" opacity="0.9" />
          <circle cx="24" cy="38" r="2.6" fill="#FBCFE8" opacity="0.88" />
          <circle cx="38" cy="37" r="2.2" fill="#FFF1F2" opacity="0.85" />
          <circle cx="52" cy="42" r="2" fill="#FCE7F3" opacity="0.8" />
        </>
      )}

      {/* Subtle center trunk hint */}
      <circle cx="40" cy="40" r="2.4" fill="rgba(62, 42, 24, 0.45)" />
    </svg>
  );
}

interface ShrubProps {
  size?: number;
  withFlowers?: boolean;
  className?: string;
}

export function GardenShrub({ size = 32, withFlowers = false, className = '' }: ShrubProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <circle cx="22" cy="23" r="13" fill="rgba(22, 46, 20, 0.24)" />
      <path
        d="M20 7 C26 6, 32 10, 33 16 C36 21, 34 28, 28 31 C24 34, 16 34, 12 30 C7 27, 6 20, 9 15 C11 10, 15 7, 20 7 Z"
        fill="#3B6E38"
      />
      <circle cx="17" cy="17" r="8" fill="#59944B" opacity="0.88" />
      <circle cx="24" cy="21" r="6" fill="#4D8442" opacity="0.72" />
      <circle cx="15" cy="14" r="3.5" fill="#7AB364" opacity="0.48" />
      {withFlowers && (
        <>
          <circle cx="14" cy="19" r="1.9" fill="#FEF3C7" />
          <circle cx="23" cy="14" r="1.7" fill="#FFFBEB" />
          <circle cx="25" cy="24" r="1.6" fill="#FDE68A" />
          <circle cx="18" cy="26" r="1.5" fill="#FFF7ED" />
        </>
      )}
    </svg>
  );
}

/**
 * Horizontal trimmed hedge strip framing the lawn edge around the parking lot.
 */
export function HedgeStrip({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-3 rounded-full shadow-sm ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 8px 6px, #6AA557 0 5px, transparent 5.5px), radial-gradient(circle at 22px 7px, #589147 0 5.5px, transparent 6px), linear-gradient(to bottom, #4C823F, #2E5929)',
        backgroundSize: '28px 12px, 28px 12px, 100% 100%',
      }}
      aria-hidden="true"
    />
  );
}

/**
 * Architectural stone walkway stepping tiles leading from the condominium entrance.
 */
export function SteppingPath({ count = 5 }: { count?: number }) {
  return (
    <div className="flex items-center gap-2 pointer-events-none" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="h-3.5 w-6 rounded-[3px] bg-[#E8E2D5] border border-[#C9C1B0] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_1px_2px_rgba(20,40,18,0.18)]"
        />
      ))}
    </div>
  );
}
