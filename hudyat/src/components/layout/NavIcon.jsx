import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Standardized filled navigation icon library for HUDYAT.
 * Uses crisp Material-Symbols-style filled shapes aligned with HudyatIcon.
 */
export default function NavIcon({ name, className = 'h-5 w-5' }) {
  const filled = {
    className,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    'aria-hidden': 'true',
  };

  switch (name) {
    case 'home':
      return (
        <svg {...filled}>
          <path d="M12 3 3 10.5V21h6v-6h6v6h6V10.5L12 3Z" />
        </svg>
      );
    case 'alert':
      return <HudyatIcon name="warning" className={className} />;
    case 'route':
      return <HudyatIcon name="pin" className={className} />;
    case 'checkin':
      return <HudyatIcon name="check-circle" className={className} />;
    case 'sos':
      return <HudyatIcon name="sos-bell" className={className} />;
    case 'users':
      return <HudyatIcon name="users" className={className} />;
    case 'clipboard':
      return (
        <svg {...filled}>
          <path d="M9 2h6v2h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3V2Zm1 2v2h4V4h-4Zm-2 7v2h8v-2H8Zm0 4v2h6v-2H8Z" />
        </svg>
      );
    case 'list':
      return (
        <svg {...filled}>
          <path d="M4 5h3v3H4V5Zm5 0h11v3H9V5ZM4 10.5h3v3H4v-3Zm5 0h11v3H9v-3ZM4 16h3v3H4v-3Zm5 0h11v3H9v-3Z" />
        </svg>
      );
    case 'upload':
      return (
        <svg {...filled}>
          <path d="M12 3 6.5 8.5l1.4 1.4L11 6.8V16h2V6.8l3.1 3.1 1.4-1.4L12 3ZM4 18h16v2H4v-2Z" />
        </svg>
      );
    case 'drills':
      return <HudyatIcon name="shield" className={className} />;
    case 'chart':
      return (
        <svg {...filled}>
          <path d="M4 19h16v2H4v-2Zm2-7h3v6H6v-6Zm5-5h3v11h-3V7Zm5 3h3v8h-3v-8Z" />
        </svg>
      );
    case 'building':
      return <HudyatIcon name="building" className={className} />;
    case 'qr':
      return <HudyatIcon name="qr" className={className} />;
    case 'logout':
      return (
        <svg {...filled}>
          <path d="M4 3h8v2H6v14h6v2H4V3Zm11.6 4.6L20 12l-4.4 4.4-1.4-1.4 2-2H9v-2h7.2l-2-2 1.4-1.4Z" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...filled}>
          <path d="m19.4 13.5.1-1.5-.1-1.5 2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-2.6-1.5L14 2h-4l-.4 2.9a7.6 7.6 0 0 0-2.6 1.5l-2.4-.9-2 3.4 2 1.6-.1 1.5.1 1.5-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 2.6 1.5L10 22h4l.4-2.9a7.6 7.6 0 0 0 2.6-1.5l2.4.9 2-3.4-2-1.6ZM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" />
        </svg>
      );
    case 'chevron-left':
      return (
        <svg {...filled}>
          <path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12l4.6-4.6Z" />
        </svg>
      );
    case 'chevron-right':
      return (
        <svg {...filled}>
          <path d="M8.6 7.4 10 6l6 6-6 6-1.4-1.4L13.2 12 8.6 7.4Z" />
        </svg>
      );
    case 'download':
      return <HudyatIcon name="download" className={className} />;
    default:
      return <HudyatIcon name={name} className={className} />;
  }
}
