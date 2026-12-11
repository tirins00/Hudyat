import Button from '../ui/Button.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import HudyatLogo from '../ui/HudyatLogo.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

const SIGNAL_PLACARDS = Object.freeze([
  {
    code: '01',
    title: 'Drop. Cover. Hold.',
    detail: 'Take cover under a sturdy desk until shaking stops.',
    icon: 'shield',
    swatch: 'bg-[#F59E0B] text-[#111827]',
  },
  {
    code: '02',
    title: 'Evacuate Now.',
    detail: 'Use stairs only. Proceed to your assigned assembly zone.',
    icon: 'running',
    swatch: 'bg-[#C2410C] text-white',
  },
  {
    code: '03',
    title: 'Accounted & All Clear.',
    detail: 'Scan the assembly QR plaque to verify safe arrival.',
    icon: 'check-circle',
    swatch: 'bg-[#15803D] text-white',
  },
]);

/**
 * Architectural two-panel public-safety wayfinding sign-in plaque for HUDYAT.
 * Left/top panel establishes the physical campus broadcast signage vernacular;
 * right/bottom sheet provides calm, left-aligned authentication controls.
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
    <main className="min-h-screen hudyat-blueprint-canvas flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="w-full max-w-4xl overflow-hidden rounded-xl border-2 border-[#0B2545] bg-white shadow-[0_14px_36px_rgba(11,37,69,0.14)] grid grid-cols-1 lg:grid-cols-12">
        {/* Left Monumental Signal Pylon */}
        <section
          aria-label="HUDYAT safety signal overview"
          className="relative overflow-hidden hudyat-signal-grid lg:col-span-7 p-6 sm:p-8 lg:p-10 text-white flex flex-col justify-between gap-8"
        >
          {/* Crisp flat geometric broadcast signal arcs (zero blur/gradients) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 320"
            className="pointer-events-none absolute -top-12 -right-12 h-72 w-72 text-white/[0.07]"
            fill="none"
          >
            <circle cx="240" cy="80" r="64" stroke="currentColor" strokeWidth="10" />
            <circle cx="240" cy="80" r="118" stroke="currentColor" strokeWidth="10" />
            <circle cx="240" cy="80" r="172" stroke="currentColor" strokeWidth="10" />
          </svg>

          {/* Brand Identity Header */}
          <div className="relative space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#0B2545] shadow-xs">
                  <HudyatLogo className="h-8 w-8" />
                </span>
                <div>
                  <span
                    id="login-heading"
                    className="hudyat-display block text-2xl font-extrabold tracking-[0.16em] leading-none text-white"
                  >
                    HUDYAT
                  </span>
                  <span className="mt-1 block text-xs font-medium text-slate-300">
                    CIT-University Campus Safety Signal
                  </span>
                </div>
              </div>

              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#071931] px-3 py-1 text-xs font-semibold text-slate-200">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-[#15803D]"
                />
                <span>Standby</span>
              </span>
            </div>

            <div className="border-l-4 border-[#0E7490] pl-4 space-y-1.5 max-w-md">
              <h1 className="text-2xl sm:text-[28px] font-extrabold leading-tight tracking-tight text-white">
                Clear signals when every second counts.
              </h1>
              <p className="text-sm sm:text-base font-normal text-slate-300 leading-relaxed">
                Coordinated earthquake drill alerts, stair-only evacuation
                routing, and assembly QR headcount across campus.
              </p>
            </div>
          </div>

          {/* Physical Wall-Mounted Drill Signal Placards */}
          <div className="relative space-y-2.5">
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

        {/* Right Crisp Sign-In Sheet */}
        <section
          aria-labelledby="signin-sheet-title"
          className="lg:col-span-5 bg-white p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6"
        >
          <div className="space-y-6">
            <header className="space-y-1.5">
              <h2
                id="signin-sheet-title"
                className="text-2xl font-extrabold tracking-tight text-[#0F172A]"
              >
                Sign in
              </h2>
              <p className="text-sm font-normal text-[#475569]">
                Use your official{' '}
                <span className="font-semibold text-[#0B2545]">
                  @{allowedDomain}
                </span>{' '}
                campus account to open your drill role.
              </p>
            </header>

            <ErrorBanner message={errorMessage} />
            <StatusBanner tone="success" message={statusMessage} />

            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="campus-email"
                  className="block text-sm font-semibold text-[#0F172A] mb-1.5"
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
                  className="block text-sm font-semibold text-[#0F172A] mb-1.5"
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
                  className="min-h-14 text-base"
                >
                  {isSubmitting ? 'Signing in…' : 'Sign in to HUDYAT'}
                </Button>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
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

          <footer className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-xs text-[#475569] flex items-center gap-2.5">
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
