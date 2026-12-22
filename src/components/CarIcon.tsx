interface CarIconProps {
  color: string;
  compact?: boolean;
  className?: string;
}

/**
 * Clean architectural top-down vehicle silhouette.
 * Designed to stay crisp at small sizes inside animated parking bays.
 */
export function CarIcon({ color, compact = false, className = '' }: CarIconProps) {
  const width = compact ? 34 : 44;
  const height = compact ? 60 : 76;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 44 76"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle ground shadow */}
      <rect x="4" y="5" width="36" height="68" rx="10" fill="rgba(15, 23, 42, 0.16)" />

      {/* Tires */}
      <rect x="2" y="13" width="4" height="12" rx="1.5" fill="#1E293B" />
      <rect x="38" y="13" width="4" height="12" rx="1.5" fill="#1E293B" />
      <rect x="2" y="50" width="4" height="12" rx="1.5" fill="#1E293B" />
      <rect x="38" y="50" width="4" height="12" rx="1.5" fill="#1E293B" />

      {/* Side mirrors */}
      <rect x="1.5" y="23" width="4" height="5" rx="2" fill={color} />
      <rect x="38.5" y="23" width="4" height="5" rx="2" fill={color} />

      {/* Main chassis */}
      <rect
        x="5"
        y="3"
        width="34"
        height="68"
        rx="10"
        fill={color}
        stroke="rgba(15, 23, 42, 0.25)"
        strokeWidth="1"
      />

      {/* Hood crease highlight */}
      <path d="M12 10 L32 10" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeLinecap="round" />

      {/* Front windshield */}
      <path
        d="M9.5 24 C10 19, 34 19, 34.5 24 L32.5 32 C27 30.8, 17 30.8, 11.5 32 Z"
        fill="#0F172A"
        fillOpacity="0.82"
      />
      <path
        d="M12.5 22.5 L20 21.5"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Roof panel */}
      <rect x="11" y="32" width="22" height="20" rx="3" fill={color} />
      <rect x="11.5" y="32.5" width="21" height="19" rx="2.5" fill="rgba(255,255,255,0.16)" />

      {/* Rear window */}
      <path
        d="M11.5 52 C17 53, 27 53, 32.5 52 L34 59 C30 61, 14 61, 10 59 Z"
        fill="#0F172A"
        fillOpacity="0.78"
      />

      {/* Headlights */}
      <rect x="9" y="4.5" width="7" height="2.4" rx="1.2" fill="#FEF9C3" />
      <rect x="28" y="4.5" width="7" height="2.4" rx="1.2" fill="#FEF9C3" />

      {/* Taillights */}
      <rect x="9" y="67.5" width="7" height="2.2" rx="1" fill="#FCA5A5" />
      <rect x="28" y="67.5" width="7" height="2.2" rx="1" fill="#FCA5A5" />
    </svg>
  );
}
