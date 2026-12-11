import Button from '../ui/Button.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import HudyatLogo from '../ui/HudyatLogo.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

const SIGNAL_PLACARDS = Object.freeze([
  {
    code: '01',
    title: 'Drop. Cover. Hold.',
    short: 'Drop & Cover',
    detail: 'Take cover under a sturdy desk until shaking stops.',
    icon: 'shield',
    swatch: 'bg-[#F59E0B] text-[#111827]',
  },
  {
    code: '02',
    title: 'Evacuate Now.',
    short: 'Evacuate',
    detail: 'Use stairs only. Proceed to your assigned assembly zone.',
    icon: 'running',
    swatch: 'bg-[#C2410C] text-white',
  },
  {
    code: '03',
    title: 'Accounted & All Clear.',
    short: 'All Clear',
    detail: 'Scan the assembly QR plaque to verify safe arrival.',
    icon: 'check-circle',
    swatch: 'bg-[#15803D] text-white',
  },
]);

/**
 * Architectural wayfinding sign-in plaque for HUDYAT.
 * - Mobile (< lg): Compact Navy top signal bar + 3-pill strip so the sign-in
 *   form sits immediately above the fold without clutter.
 * - Desktop (`lg:`): Monumental two-panel split plaque with full drill placards.
 */
export default function LoginFormCard({
  emailInputRef,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  allowedDomain,
  errorMessage,
  statusMessage,
  isSubmitting,
  isResetting,
  onSubmit,
  onForgotPassword,
}) {
  const busy = isSubmitting || isResetting;

  return (
    <main className="min-h-screen hudyat-blueprint-canvas flex items-center justify-center px-3.5 py-6 sm:px-6 sm:py-12">
      <div className="w-full max-w-md lg:max-w-4xl overflow-hidden rounded-xl border-2 border-[#0B2545] bg-white shadow-[0_14px_36px_rgba(11,37,69,0.14)] grid grid-cols-1 lg:grid-cols-12">
        {/* Left/Top Signal Pylon — Compressed on mobile, monumental on desktop */}
        <section
          aria-label="HUDYAT safety signal overview"
          className="relative overflow-hidden hudyat-signal-grid lg:col-span-7 px-5 py-5 sm:p-8 lg:p-10 text-white flex flex-col justify-between gap-4 lg:gap-8"
        >
          {/* Crisp flat geometric broadcast signal arcs */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 320"
            className="pointer-events-none absolute -top-14 -right-14 h-52 w-52 lg:h-72 lg:w-72 text-white/[0.07]"
            fill="none"
          >
            <circle cx="240" cy="80" r="64" stroke="currentColor" strokeWidth="10" />
            <circle cx="240" cy="80" r="118" stroke="currentColor" strokeWidth="10" />
            <circle cx="240" cy="80" r="172" stroke="currentColor" strokeWidth="10" />
          </svg>

          {/* Brand Identity Header */}
          <div className="relative space-y-3 lg:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 sm:gap-3">
                <span className="flex h-10 w-10 lg:h-12 lg:w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B2545] shadow-xs">
                  <HudyatLogo className="h-7 w-7 lg:h-8 lg:w-8" />
                </span>
                <div>
                  <span
                    id="login-heading"
                    className="hudyat-display block text-xl lg:text-2xl font-extrabold tracking-[0.16em] leading-none text-white"
                  >
                    HUDYAT
                  </span>
                  <span className="mt-0.5 block text-xs font-medium text-slate-300">
                    CIT-University Safety Signal
                  </span>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#071931] px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-[#15803D]"
                />
                <span>Standby</span>
              </span>
            </div>

            {/* Desktop Hero Headline (hidden on mobile to keep Sign-In above fold) */}
            <div className="hidden lg:block border-l-4 border-[#0E7490] pl-4 space-y-1.5 max-w-md">
              <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-white">
                Clear signals when every second counts.
              </h1>
              <p className="text-base font-normal text-slate-300 leading-relaxed">
                Coordinated earthquake drill alerts, stair-only evacuation
                routing, and assembly QR headcount across campus.
              </p>
            </div>
          </div>

          {/* Mobile Compact 3-Signal Strip (< lg) */}
          <div className="relative grid grid-cols-3 gap-1.5 lg:hidden">
            {SIGNAL_PLACARDS.map((item) => (
              <div
                key={item.code}
                className={`flex items-center justify-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${item.swatch}`}
              >
                <HudyatIcon name={item.icon} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.short}</span>
              </div>
            ))}
          </div>

          {/* Desktop Detailed Wall-Mounted Drill Signal Placards (`lg:`+) */}
          <div className="relative hidden lg:block space-y-2.5">
            <p className="text-xs font-semibold text-slate-300">
              Standardized campus drill phases
            </p>
            <ol className="space-y-2">
              {SIGNAL_PLACARDS.map((item) => (
                <li
                  key={item.code}
                  className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#071931]/85 p-3"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.swatch}`}
                    aria-hidden="true"
                  >
                    <HudyatIcon name={item.icon} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-bold text-[#38BDF8] tabular-nums hudyat-tabular">
                        {item.code}
                      </span>
                      <span className="hudyat-display text-sm font-bold text-white">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-xs font-normal text-slate-300 leading-snug mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Right/Bottom Crisp Sign-In Sheet */}
        <section
          aria-labelledby="signin-sheet-title"
          className="lg:col-span-5 bg-white p-5 sm:p-8 lg:p-9 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4 sm:space-y-6">
            <header className="space-y-1">
              <h2
                id="signin-sheet-title"
                className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]"
              >
                Sign in
              </h2>
              <p className="text-sm font-normal text-[#475569]">
                Use your{' '}
                <span className="font-semibold text-[#0B2545]">
                  @{allowedDomain}
                </span>{' '}
                campus account.
              </p>
            </header>

            <ErrorBanner message={errorMessage} />
            <StatusBanner tone="success" message={statusMessage} />

            <form onSubmit={onSubmit} noValidate className="space-y-3.5 sm:space-y-4">
              <div>
                <label
                  htmlFor="campus-email"
                  className="block text-sm font-semibold text-[#0F172A] mb-1"
                >
                  Campus email
                </label>
                <input
                  ref={emailInputRef}
                  id="campus-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => onEmailChange(event.target.value)}
                  placeholder={`name@${allowedDomain}`}
                  disabled={busy}
                  className="hudyat-input text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="campus-password"
                  className="block text-sm font-semibold text-[#0F172A] mb-1"
                >
                  Password
                </label>
                <input
                  id="campus-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => onPasswordChange(event.target.value)}
                  placeholder="Enter your password"
                  disabled={busy}
                  className="hudyat-input text-base"
                />
              </div>

              <div className="pt-1">
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  disabled={busy}
                  className="min-h-13 text-base"
                >
                  {isSubmitting ? 'Signing in…' : 'Sign in to HUDYAT'}
                </Button>
              </div>
            </form>

            <div className="flex items-center justify-center lg:justify-start border-t border-[#E2E8F0] pt-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={onForgotPassword}
                disabled={busy}
                className="px-2 text-[#0E7490] hover:text-[#0B2545] underline underline-offset-4"
              >
                {isResetting ? 'Sending reset link…' : 'Forgot password?'}
              </Button>
            </div>
          </div>

          <footer className="hidden lg:flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-xs text-[#475569] items-center gap-2.5">
            <HudyatIcon
              name="shield"
              className="h-4 w-4 shrink-0 text-[#0E7490]"
            />
            <span>
              Student, Teacher, Coordinator &amp; Admin portals route
              automatically after sign-in.
            </span>
          </footer>
        </section>
      </div>
    </main>
  );
}
