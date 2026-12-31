import type { CSSProperties } from 'react';

export type IconName =
  | 'grid' | 'insights' | 'chaos' | 'emotions' | 'principles'
  | 'achievements' | 'correlations' | 'settings'
  | 'heart' | 'activity' | 'calendar' | 'clock' | 'archive'
  | 'note' | 'trendUp' | 'trendDown' | 'minus' | 'sparkles'
  | 'flame' | 'alert' | 'check' | 'search' | 'ruler'
  | 'target' | 'compass' | 'lightbulb' | 'refresh' | 'download'
  | 'bot' | 'trophy' | 'medal' | 'sword' | 'shield' | 'bolt'
  | 'folder' | 'chart' | 'arrowRight' | 'info' | 'layers';

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/** Small consistent SVG icon set (stroke = currentColor) used across views. */
export default function Icon({ name, size = 16, className, style }: IconProps) {
  const p = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: className ? `ui-icon ${className}` : 'ui-icon',
    style,
    'aria-hidden': true,
    focusable: 'false' as const,
  };
  switch (name) {
    case 'grid':
      return (
        <svg {...p}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'insights':
      return (
        <svg {...p}>
          <path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" />
          <path d="M2 20h20" />
        </svg>
      );
    case 'chaos':
      return (
        <svg {...p}>
          <path d="M3.5 17a9 9 0 1 1 17 0" />
          <path d="M12 14l4-4" />
          <circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'emotions':
      return (
        <svg {...p}>
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" />
        </svg>
      );
    case 'principles':
      return (
        <svg {...p}>
          <path d="M8 6h13M8 12h13M8 18h13" />
          <path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17" />
        </svg>
      );
    case 'achievements':
    case 'trophy':
      return (
        <svg {...p}>
          <path d="M8 21h8M12 17v4" />
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
          <path d="M7 6H4a2 2 0 0 0 2 3h1M17 6h3a2 2 0 0 1-2 3h-1" />
        </svg>
      );
    case 'correlations':
      return (
        <svg {...p}>
          <circle cx="5" cy="12" r="2" />
          <circle cx="19" cy="5" r="2" />
          <circle cx="19" cy="19" r="2" />
          <path d="M6.8 11.2l10.4-5.4M6.8 12.8l10.4 5.4" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
        </svg>
      );
    case 'heart':
      return (
        <svg {...p}>
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" />
        </svg>
      );
    case 'activity':
      return (
        <svg {...p}>
          <path d="M3 12h4l2.5-7 4 14 2.5-7H21" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'archive':
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="4" rx="1" />
          <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
        </svg>
      );
    case 'note':
      return (
        <svg {...p}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
    case 'trendUp':
      return (
        <svg {...p}>
          <path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" />
        </svg>
      );
    case 'trendDown':
      return (
        <svg {...p}>
          <path d="M3 7l6 6 4-4 8 8" /><path d="M15 17h6v-6" />
        </svg>
      );
    case 'minus':
      return (
        <svg {...p}>
          <path d="M5 12h14" />
        </svg>
      );
    case 'sparkles':
      return (
        <svg {...p}>
          <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z" />
          <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
        </svg>
      );
    case 'flame':
      return (
        <svg {...p}>
          <path d="M12 22c4 0 6.5-2.7 6.5-6.2 0-2.4-1.2-4.4-3-6.1-.4 1.2-1.1 2-2 2.6.2-2.6-1-5.3-3.5-7.3.2 2.9-.7 5-2.6 7C6 13.4 5.5 14.9 5.5 16c0 3.4 2.6 6 6.5 6z" />
        </svg>
      );
    case 'alert':
      return (
        <svg {...p}>
          <path d="M10.3 3.6L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0z" />
          <path d="M12 9v4M12 17h.01" />
        </svg>
      );
    case 'check':
      return (
        <svg {...p}>
          <path d="M20 6L9 17l-5-5" />
        </svg>
      );
    case 'search':
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
      );
    case 'ruler':
      return (
        <svg {...p}>
          <path d="M4 14.5L14.5 4l5.5 5.5L9.5 20z" />
          <path d="M8 11l2 2M11 8l2 2M14 5l2 2" />
        </svg>
      );
    case 'target':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'compass':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
        </svg>
      );
    case 'lightbulb':
      return (
        <svg {...p}>
          <path d="M9 18h6M10 22h4" />
          <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...p}>
          <path d="M21 12a9 9 0 1 1-2.6-6.4" />
          <path d="M21 4v5h-5" />
        </svg>
      );
    case 'download':
      return (
        <svg {...p}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="M7 10l5 5 5-5M12 15V3" />
        </svg>
      );
    case 'bot':
      return (
        <svg {...p}>
          <rect x="4" y="8" width="16" height="12" rx="3" />
          <path d="M12 8V4M9 4h6M9 13h.01M15 13h.01M9 17h6" />
        </svg>
      );
    case 'medal':
      return (
        <svg {...p}>
          <circle cx="12" cy="15" r="5" />
          <path d="M8.5 10.5L6 3h4l2 5 2-5h4l-2.5 7.5" />
        </svg>
      );
    case 'sword':
      return (
        <svg {...p}>
          <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
          <path d="M13 19l6-6M16 16l4 4M19 21l2-2" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...p}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case 'bolt':
      return (
        <svg {...p}>
          <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...p}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...p}>
          <path d="M4 20V10M10 20V4M16 20v-7M2 20h20" />
        </svg>
      );
    case 'arrowRight':
      return (
        <svg {...p}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case 'info':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
      );
    case 'layers':
      return (
        <svg {...p}>
          <path d="M12 2l9 5-9 5-9-5 9-5z" />
          <path d="M3 12l9 5 9-5M3 17l9 5 9-5" />
        </svg>
      );
    default:
      return null;
  }
}
