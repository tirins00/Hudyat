/**
 * Official HUDYAT flat, single-color emblem:
 * Bold architectural "H" paired with three short broadcast signal waves radiating
 * from its right flank — engineered for sharp legibility down to 24px.
 */
export default function HudyatLogo({
  className = 'h-8 w-8',
  title = 'HUDYAT',
  decorative = true,
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative ? 'true' : undefined}
      fill="none"
    >
      {/* Bold geometric H */}
      <path
        d="M6 10h6v11h10V10h6v28h-6V27H12v11H6V10Z"
        fill="currentColor"
      />
      {/* Three short concentric broadcast signal waves */}
      <path
        d="M32 19.5a6.5 6.5 0 0 1 0 9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M36.5 15.5a11.5 11.5 0 0 1 0 17"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M41 11.5a16.5 16.5 0 0 1 0 25"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
