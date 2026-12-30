import { useId } from 'react';

/** LifeTrack brand mark — a gradient "Pulse" tile with a heartbeat track. */
export default function LogoMark({
  size = 28,
  className = 'logo-icon',
}: {
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const tile = `ltTile-${uid}`;
  const glow = `ltGlow-${uid}`;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="LifeTrack"
    >
      <defs>
        <linearGradient id={tile} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06b6d4" />
          <stop offset="52%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
        <radialGradient id={glow} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(15 11) rotate(48) scale(34)">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#${tile})`} />
      <rect x="2" y="2" width="44" height="44" rx="13" fill={`url(#${glow})`} />
      <path
        d="M8.5 26.5h7.2l3.6-9.2 6 18.4 4.2-13 2.3 3.8h8.5"
        stroke="#ffffff"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="39.6" cy="26.5" r="2.4" fill="#fde68a" />
    </svg>
  );
}
