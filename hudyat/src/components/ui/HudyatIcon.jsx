/**
 * Standardized filled public-safety icon primitives for HUDYAT.
 * Covers the official core set: shield, running, pin, qr, users, warning,
 * check-circle, sos-bell, plus essential operational cues (clock, sound, mute,
 * stairs, building, download, print, search, close).
 */
export default function HudyatIcon({ name, className = 'h-5 w-5' }) {
  const base = {
    className,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    'aria-hidden': 'true',
  };

  switch (name) {
    case 'shield':
      return (
        <svg {...base}>
          <path d="M12 2 4 5.2v5.9c0 5.1 3.4 9.8 8 11 4.6-1.2 8-5.9 8-11V5.2L12 2Zm-1.1 13.7L7.4 12.2l1.4-1.4 2.1 2.1 4.4-4.4 1.4 1.4-5.8 5.8Z" />
        </svg>
      );
    case 'running':
      return (
        <svg {...base}>
          <circle cx="14.5" cy="4.5" r="2.2" />
          <path d="M9.8 8.9 7 11.7l1.5 1.5 2-2 1.8.8-2.6 5.4-4.2-.8-.4 2.1 5.6 1.1c.6.1 1.2-.2 1.5-.7l1.7-3.4 2.2 2v4.3h2.2v-5.3c0-.6-.3-1.2-.7-1.6l-2.3-2 .9-2.2 2.1 1.3h3.2V10h-2.5l-2.9-1.9c-.8-.5-1.8-.6-2.7-.3l-2.6 1.1Z" />
        </svg>
      );
    case 'pin':
      return (
        <svg {...base}>
          <path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.3 7.5 12.5 7.5 12.5s7.5-7.2 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 10.2a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" />
        </svg>
      );
    case 'qr':
      return (
        <svg {...base}>
          <path d="M3 3h7v7H3V3Zm2 2v3h3V5H5Zm9-2h7v7h-7V3Zm2 2v3h3V5h-3ZM3 14h7v7H3v-7Zm2 2v3h3v-3H5Zm9-2h3v3h-3v-3Zm4 0h3v3h-3v-3Zm-4 4h3v3h-3v-3Zm4 0h3v3h-3v-3Z" />
        </svg>
      );
    case 'users':
      return (
        <svg {...base}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5V21h-13v-1.5Z" />
          <circle cx="16.5" cy="9" r="2.7" />
          <path d="M16.5 13.5c2.6 0 5 1.6 5 4.2V21h-4.5v-1.6c0-2-.9-3.7-2.3-4.9.6-.6 1.2-1 1.8-1Z" />
        </svg>
      );
    case 'warning':
      return (
        <svg {...base}>
          <path d="M12 2.5 1.8 20.5h20.4L12 2.5Zm-1 6.7h2v5.3h-2V9.2Zm0 7.1h2v2h-2v-2Z" />
        </svg>
      );
    case 'check-circle':
      return (
        <svg {...base}>
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 14.3-4-4 1.5-1.5 2.5 2.5 5.4-5.4 1.5 1.5-6.9 6.9Z" />
        </svg>
      );
    case 'sos-bell':
      return (
        <svg {...base}>
          <path d="M12 2a2 2 0 0 0-2 2v.4A6.5 6.5 0 0 0 5.5 10.7V16l-2 2v1h17v-1l-2-2v-5.3A6.5 6.5 0 0 0 14 4.4V4a2 2 0 0 0-2-2Zm0 20a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Z" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...base}>
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 10.6 3.5 2.1-1 1.7L11 13.7V7h2v5.6Z" />
        </svg>
      );
    case 'sound':
      return (
        <svg {...base}>
          <path d="M3 9v6h4l5 4V5L7 9H3Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Zm-2.5-8.8v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z" />
        </svg>
      );
    case 'mute':
      return (
        <svg {...base}>
          <path d="M3 9v6h4l5 4V5L7 9H3Zm13.1 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4-2.7-2.7Z" />
        </svg>
      );
    case 'building':
      return (
        <svg {...base}>
          <path d="M4 21V3h16v18h-6v-4h-4v4H4Zm4-14v2h2V7H8Zm6 0v2h2V7h-2Zm-6 4v2h2v-2H8Zm6 0v2h2v-2h-2Z" />
        </svg>
      );
    case 'stairs':
      return (
        <svg {...base}>
          <path d="M19 5h-5v4h-4v4H6v4H3v2h5v-4h4v-4h4V7h3V5Z" />
        </svg>
      );
    case 'inactive':
      return (
        <svg {...base}>
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-4 9h8v2H8v-2Z" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...base}>
          <path d="M9.5 4 7.8 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.8L14.5 4h-5ZM12 17a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z" />
        </svg>
      );
    case 'download':
      return (
        <svg {...base}>
          <path d="M11 3h2v9.2l3.1-3.1 1.4 1.4L12 16 6.5 10.5l1.4-1.4L11 12.2V3ZM4 18h16v2H4v-2Z" />
        </svg>
      );
    case 'print':
      return (
        <svg {...base}>
          <path d="M7 3h10v4H7V3Zm11 5H6a3 3 0 0 0-3 3v5h4v5h10v-5h4v-5a3 3 0 0 0-3-3Zm-3 11H9v-5h6v5Z" />
        </svg>
      );
    default:
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
  }
}
