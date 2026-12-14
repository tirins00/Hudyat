import Button from '../ui/Button.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import HudyatLogo from '../ui/HudyatLogo.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

const DRILL_PHASES_KEY = Object.freeze([
  {
    code: 'dch',
    title: 'Drop, Cover, Hold',
    short: 'Drop & cover',
    detail: 'Get under a sturdy desk and hold on until the shaking stops.',
    icon: 'shield',
    swatch: 'bg-[#F59E0B] text-[#111827]',
  },
  {
    code: 'evacuate',
    title: 'Evacuate',
    short: 'Evacuate',
    detail: 'Stairs only. Walk to your assigned assembly area.',
    icon: 'running',
    swatch: 'bg-[#C2410C] text-white',
  },
  {
    code: 'clear',
    title: 'All clear',
    short: 'All clear',
    detail: 'Scan the assembly QR plaque so your teacher knows you are safe.',
    icon: 'check-circle',
    swatch: 'bg-[#15803D] text-white',
  },
]);

/**
 * Sign-in screen.
 * - Mobile (< lg): navy brand band, then the form full-bleed on white so the
 *   fields sit above the fold, with a compact phase key underneath.
 * - Desktop (`lg:`): full-height split. Navy panel carries the brand and the
 *   three drill phases as a reference key; the form sits on plain white.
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
    <main className="min-h-dvh bg-white pb-[var(--hudyat-sab)] pl-[var(--hudyat-sal)] pr-[var(--hudyat-sar)] lg:p-0 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel */}
      <section
        aria-label="HUDYAT overview"
        className="bg-navy text-white border-b-[3px] border-signal lg:border-b-0 lg:border-r-[3px] pt-[var(--hudyat-sat)] lg:pt-0 lg:flex lg:min-h-screen lg:flex-col lg:justify-between"
      >
        <div className="px-6 pt-8 pb-7 sm:px-10 lg:px-14 lg:pt-14">
          <div className="flex items-center gap-3">
            <HudyatLogo className="h-9 w-9 shrink-0 lg:h-10 lg:w-10" />
            <span
              id="login-heading"
              className="hudyat-display text-[26px] lg:text-[30px] font-bold leading-none tracking-[0.08em]"
            >
              HUDYAT
            </span>
          </div>
          <p className="mt-4 text-sm text-slate-300">
            <span className="hudyat-display text-base font-semibold text-white">
              hu·dyat
            </span>{' '}
            <span className="italic">n.</span> Filipino for a signal or cue.
          </p>

          <h1 className="hidden lg:block mt-14 max-w-md text-[48px] font-bold leading-[0.98]">
            Earthquake drills, coordinated across campus.
          </h1>
          <p className="hidden lg:block mt-4 max-w-md text-base leading-relaxed text-slate-300">
            Alerts reach every phone at once. Students follow stair-only routes
            and check in at their assembly area; teachers see who is still
            missing.
          </p>
        </div>

        <div className="hidden lg:block px-14 pb-14">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 font-sans">
            Drill phases
          </h2>
          <ol className="mt-3 divide-y divide-white/10 border-y border-white/10">
            {DRILL_PHASES_KEY.map((item) => (
              <li key={item.code} className="flex items-start gap-4 py-4">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${item.swatch}`}
                >
                  <HudyatIcon name={item.icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="hudyat-display text-lg font-semibold leading-tight">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-sm leading-snug text-slate-300">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-xs text-slate-400">
            Cebu Institute of Technology – University
          </p>
        </div>
      </section>

      {/* Sign-in */}
      <section
        aria-labelledby="signin-sheet-title"
        className="flex flex-col px-6 py-8 sm:px-10 lg:items-center lg:justify-center lg:py-14"
      >
        <div className="w-full max-w-sm mx-auto lg:mx-0">
          <header>
            <h2
              id="signin-sheet-title"
              className="text-[30px] font-bold leading-tight text-navy"
            >
              Sign in
            </h2>
            <p className="mt-1 text-[15px] text-slate-600">
              Use your{' '}
              <span className="font-semibold text-slate-900">
                @{allowedDomain}
              </span>{' '}
              campus account. You will land on the tools for your role.
            </p>
          </header>

          <div className="mt-7 space-y-4">
            <ErrorBanner message={errorMessage} />
            <StatusBanner tone="success" message={statusMessage} />

            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="campus-email"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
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
                  className="block text-sm font-medium text-slate-800 mb-1.5"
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
                  {isSubmitting ? 'Signing in…' : 'Sign in'}
                </Button>
              </div>
            </form>

          </div>

          <div className="mt-3 -ml-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onForgotPassword}
              disabled={busy}
              className="px-2 font-medium text-signal hover:text-navy underline underline-offset-4 decoration-signal/40"
            >
              {isResetting ? 'Sending reset link…' : 'Forgot password?'}
            </Button>
          </div>

          {/* Compact phase key for phones */}
          <div className="mt-10 border-t border-slate-200 pt-5 lg:hidden">
            <p className="text-xs font-medium text-slate-600">
              During a drill your screen will show
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              {DRILL_PHASES_KEY.map((item) => (
                <li
                  key={item.code}
                  className="inline-flex items-center gap-2 text-sm font-medium text-slate-800"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 items-center justify-center rounded ${item.swatch}`}
                  >
                    <HudyatIcon name={item.icon} className="h-3.5 w-3.5" />
                  </span>
                  {item.short}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
