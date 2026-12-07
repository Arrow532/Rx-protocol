import React from 'react';

export type EmptyArtworkKind =
  | 'protocols'
  | 'drugs'
  | 'guidelines'
  | 'search'
  | 'departments'
  | 'specialties';

interface EmptyStateArtworkProps {
  kind: EmptyArtworkKind;
  accentClass?: string;
}

/**
 * Bespoke minimalist geometric line-art empty-state illustrations.
 * Pure inline SVG (zero blur, zero raster overhead) matching the Homepage aesthetic.
 */
export const EmptyStateArtwork: React.FC<EmptyStateArtworkProps> = ({
  kind,
  accentClass = 'text-sky-500 dark:text-sky-400',
}) => {
  if (kind === 'protocols') {
    return (
      <svg
        viewBox="0 0 112 72"
        fill="none"
        aria-hidden="true"
        className="w-[104px] h-[68px] mx-auto zero-gravity-float"
      >
        {/* Back monograph card */}
        <rect
          x="18"
          y="16"
          width="54"
          height="46"
          rx="10"
          className="fill-[var(--bg-secondary)]/55 stroke-[var(--separator-strong)]"
          strokeWidth="1.2"
          transform="rotate(-5 45 39)"
        />
        {/* Front clinical monograph card */}
        <rect
          x="32"
          y="12"
          width="58"
          height="50"
          rx="11"
          className="fill-[var(--bg-surface)] stroke-[var(--separator-strong)]"
          strokeWidth="1.3"
        />
        {/* Accent Rx dot + heading */}
        <rect
          x="42"
          y="22"
          width="10"
          height="10"
          rx="3.5"
          className={`fill-current opacity-20 ${accentClass}`}
        />
        <path
          d="M45 27h4M47 25v4"
          className={`stroke-current ${accentClass}`}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M57 25h22M57 30h14"
          className="stroke-[var(--text-tertiary)]"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.6"
        />
        {/* Structured protocol lines */}
        <path
          d="M42 40h38M42 46.5h32M42 53h22"
          className="stroke-[var(--text-tertiary)]"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.4"
        />
      </svg>
    );
  }

  if (kind === 'drugs') {
    return (
      <svg
        viewBox="0 0 112 72"
        fill="none"
        aria-hidden="true"
        className="w-[104px] h-[68px] mx-auto zero-gravity-float"
      >
        <rect
          x="18"
          y="16"
          width="76"
          height="42"
          rx="12"
          className="fill-[var(--bg-surface)] stroke-[var(--separator-strong)]"
          strokeWidth="1.3"
        />
        {/* Capsule icon */}
        <g transform="translate(30 27) rotate(-35 9 9)">
          <rect
            x="2"
            y="4"
            width="16"
            height="8.5"
            rx="4.25"
            className="stroke-[var(--text-secondary)]"
            strokeWidth="1.35"
            opacity="0.7"
          />
          <path
            d="M10 4v8.5"
            className="stroke-[var(--text-secondary)]"
            strokeWidth="1.3"
            opacity="0.6"
          />
          <rect
            x="10"
            y="4.6"
            width="7.4"
            height="7.3"
            rx="3.4"
            className={`fill-current opacity-25 ${accentClass}`}
          />
        </g>
        {/* Formulary rows */}
        <path
          d="M54 31h28M54 38h20M54 45h14"
          className="stroke-[var(--text-tertiary)]"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
        <circle
          cx="82"
          cy="45"
          r="2.5"
          className={`fill-current opacity-70 ${accentClass}`}
        />
      </svg>
    );
  }

  if (kind === 'guidelines') {
    return (
      <svg
        viewBox="0 0 112 72"
        fill="none"
        aria-hidden="true"
        className="w-[104px] h-[68px] mx-auto zero-gravity-float"
      >
        {/* Document outline */}
        <path
          d="M35 12h29l15 15v33a6 6 0 01-6 6H35a6 6 0 01-6-6V18a6 6 0 016-6z"
          className="fill-[var(--bg-surface)] stroke-[var(--separator-strong)]"
          strokeWidth="1.3"
        />
        {/* Corner fold */}
        <path
          d="M64 12v11a4 4 0 004 4h11"
          className="stroke-[var(--separator-strong)]"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        {/* Bookmark ribbon */}
        <path
          d="M41 12v16l4-2.8 4 2.8V12"
          className={`fill-current opacity-20 stroke-current ${accentClass}`}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        {/* Document text lines */}
        <path
          d="M39 38h30M39 45h24M39 52h17"
          className="stroke-[var(--text-tertiary)]"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.5"
        />
      </svg>
    );
  }

  if (kind === 'departments') {
    return (
      <svg
        viewBox="0 0 112 72"
        fill="none"
        aria-hidden="true"
        className="w-[104px] h-[68px] mx-auto zero-gravity-float"
      >
        <path
          d="M22 22a6 6 0 016-6h17l6 6h33a6 6 0 016 6v26a6 6 0 01-6 6H28a6 6 0 01-6-6V22z"
          className="fill-[var(--bg-surface)] stroke-[var(--separator-strong)]"
          strokeWidth="1.3"
        />
        <rect
          x="32"
          y="31"
          width="19"
          height="19"
          rx="5.5"
          className={`fill-current opacity-15 stroke-current ${accentClass}`}
          strokeWidth="1.25"
        />
        <path
          d="M60 36h20M60 42.5h14"
          className="stroke-[var(--text-tertiary)]"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>
    );
  }

  if (kind === 'specialties') {
    return (
      <svg
        viewBox="0 0 112 72"
        fill="none"
        aria-hidden="true"
        className="w-[104px] h-[68px] mx-auto zero-gravity-float"
      >
        <path
          d="M56 14L86 28L56 42L26 28L56 14Z"
          className={`fill-current opacity-12 stroke-current ${accentClass}`}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d="M28 38.5L56 51.5L84 38.5"
          className="stroke-[var(--text-secondary)]"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.55"
        />
        <path
          d="M32 48.5L56 59.5L80 48.5"
          className="stroke-[var(--text-tertiary)]"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.38"
        />
      </svg>
    );
  }

  // 'search'
  return (
    <svg
      viewBox="0 0 112 72"
      fill="none"
      aria-hidden="true"
      className="w-[104px] h-[68px] mx-auto zero-gravity-float"
    >
      <rect
        x="18"
        y="14"
        width="76"
        height="46"
        rx="12"
        className="fill-[var(--bg-surface)] stroke-[var(--separator-strong)]"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <circle
        cx="53"
        cy="35"
        r="12"
        className={`fill-current opacity-12 stroke-current ${accentClass}`}
        strokeWidth="1.5"
      />
      <path
        d="M62 44l8 8"
        className={`stroke-current ${accentClass}`}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M48 35h10"
        className="stroke-[var(--text-tertiary)]"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.6"
      />
    </svg>
  );
};
