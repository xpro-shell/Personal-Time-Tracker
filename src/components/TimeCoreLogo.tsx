import React, { useId } from 'react';

interface TimeCoreLogoProps {
  size?: number;
  className?: string;
  /** Enables the intro assembly animation (line draw, core ignite, single orbital rotation) */
  animateAssembly?: boolean;
  /** True once the startup animation sequence has settled */
  settled?: boolean;
  /** Respects user's reduced-motion preference */
  reducedMotion?: boolean;
}

export const TimeCoreLogo: React.FC<TimeCoreLogoProps> = ({
  size = 96,
  className = '',
  animateAssembly = false,
  settled = true,
  reducedMotion = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `tc-emerald-${uid}`;
  const glowId = `tc-glow-${uid}`;

  const shouldAnimate = animateAssembly && !reducedMotion;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#34d399" stopOpacity={settled ? '0.32' : '0.45'} />
          <stop offset="55%" stopColor="#10b981" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#09090b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={gradId} x1="20%" y1="12%" x2="82%" y2="88%">
          <stop offset="0%" stopColor="#a7f3d0" />
          <stop offset="50%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      {/* Ambient Core Glow */}
      <circle
        cx="64"
        cy="64"
        r="54"
        fill={`url(#${glowId})`}
        className={shouldAnimate ? 'timecore-glow-fade' : ''}
      />

      {/* Orbital Ring (Progression) — performs one smooth rotation on intro assembly */}
      <g
        style={{ transformOrigin: '64px 64px' }}
        className={shouldAnimate ? 'timecore-orbit-once' : ''}
      >
        <circle
          cx="64"
          cy="64"
          r="50"
          stroke="#34d399"
          strokeOpacity="0.34"
          strokeWidth="1.5"
          strokeDasharray="10 6 58 6"
          strokeLinecap="round"
        />
        <circle
          cx="64"
          cy="64"
          r="43"
          stroke="#e4e4e7"
          strokeOpacity="0.1"
          strokeWidth="0.9"
        />
        {/* Progression Node on Orbit */}
        <circle cx="64" cy="14" r="2.75" fill="#6ee7b7" />
      </g>

      {/* Outer Achievement Diamond */}
      <polygon
        points="64,20 108,64 64,108 20,64"
        stroke="#e4e4e7"
        strokeOpacity="0.88"
        strokeWidth="2"
        strokeLinejoin="round"
        pathLength={100}
        className={shouldAnimate ? 'timecore-draw-diamond' : ''}
      />

      {/* Precision Hourglass Frame (Time) */}
      <path
        d="M42 36 H86 L64 64 L86 92 H42 L64 64 Z"
        fill="#10b981"
        fillOpacity="0.08"
        stroke={`url(#${gradId})`}
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        pathLength={100}
        className={shouldAnimate ? 'timecore-draw-hourglass' : ''}
      />

      {/* Subtle Axis Crosshairs */}
      <line
        x1="64"
        y1="19"
        x2="64"
        y2="29"
        stroke="#34d399"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <line
        x1="64"
        y1="99"
        x2="64"
        y2="109"
        stroke="#34d399"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Center Diamond Chamber & Luminous Emerald Core */}
      <g
        style={{ transformOrigin: '64px 64px' }}
        className={shouldAnimate ? 'timecore-core-ignite' : ''}
      >
        <polygon
          points="64,51 77,64 64,77 51,64"
          fill="#07090b"
          stroke="#6ee7b7"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <circle cx="64" cy="64" r="4.5" fill="#34d399" />
        <circle cx="64" cy="64" r="2" fill="#ecfdf5" />
      </g>
    </svg>
  );
};
