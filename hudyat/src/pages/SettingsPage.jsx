import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { ROLE_DISPLAY_NAMES } from '../components/layout/NavConfig.js';
import NavIcon from '../components/layout/NavIcon.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import LogoutConfirmModal from '../components/ui/LogoutConfirmModal.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatusBanner from '../components/ui/StatusBanner.jsx';
import { usePreferences } from '../context/preferencesStore.js';
import { useLogoutConfirm } from '../hooks/useLogoutConfirm.js';
import { useAuth } from '../routes/authContext.js';
import {
  SAMPLE_ROSTER_CSV,
  SAMPLE_SCHEDULE_CSV,
} from '../services/RosterImporter.js';
import { ROLES } from '../types/models.js';

function downloadCsvFile(filename, content) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function getInitials(name, email) {
  const source = String(name || email || 'HU').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const ADMIN_SETUP_LINKS = Object.freeze([
  {
    to: '/admin/campus-setup',
    label: 'Campus Setup',
    description: 'Configure campus buildings, floor nodes, edges, and policies.',
    icon: 'building',
  },
  {
    to: '/admin/roster-import',
    label: 'Roster Import',
    description: 'Upload validated student rosters and class schedules.',
    icon: 'upload',
  },
  {
    to: '/admin/qr-sheet',
    label: 'QR Sheets',
    description: 'Generate and print assembly area QR check-in sheets.',
    icon: 'qr',
  },
]);

export function SettingsPage() {
  const { user, logout } = useAuth();
  const { showDemoControls, setShowDemoControls } = usePreferences();
  const navigate = useNavigate();

  const [downloadStatus, setDownloadStatus] = useState('');
  const handleLoggedOut = useCallback(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  const {
    isOpen: isLogoutModalOpen,
    isLoggingOut,
    requestLogout: handleRequestLogout,
    cancelLogout: handleCancelLogout,
    confirmLogout: handleConfirmLogout,
  } = useLogoutConfirm({
    logout,
    onLoggedOut: handleLoggedOut,
  });

  const role = user?.role || ROLES.STUDENT;
  const roleLabel = ROLE_DISPLAY_NAMES[role] || String(role);
  const studentNo = user?.studentNo || user?.studentNumber || '';
  const userEmail = user?.email || user?.displayName || null;
  const initials = getInitials(user?.displayName, user?.email);

  function handleDownloadTemplate(filename, content, label) {
    downloadCsvFile(filename, content);
    setDownloadStatus(`Downloaded ${label} (${filename}).`);
  }

  return (
    <AppShell
      title="Settings"
      subtitle="Manage your account details, interface preferences, and role utilities."
      maxWidth="max-w-4xl"
    >
      <PageStack gap="md">
        {/* Compact Account Profile Card */}
        <Card title="Account" aria-label="Account information" padding="compact">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="hudyat-display flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B2545] text-sm font-extrabold text-white"
                >
                  {initials}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-extrabold text-[#0F172A] truncate">
                      {user?.displayName || 'Signed-in User'}
                    </p>
                    <span className="inline-flex items-center rounded-full bg-[#0B2545] px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
                      {roleLabel}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-[#475569] truncate">
                    {user?.email || '—'}
                  </p>
                </div>
              </div>

              {user && logout && (
                <div className="shrink-0 lg:hidden">
                  <Button
                    variant="secondary"
                    size="sm"
                    data-logout-trigger="settings-account"
                    onClick={handleRequestLogout}
                    disabled={isLoggingOut}
                  >
                    {isLoggingOut ? 'Logging out…' : 'Log out'}
                  </Button>
                </div>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm">
              <div>
                <dt className="text-[11px] font-bold text-[#475569]">Campus</dt>
                <dd className="mt-0.5 font-mono text-xs sm:text-sm font-bold text-[#0F172A]">
                  {user?.campusId || 'cit-u'}
                </dd>
              </div>
              {role === ROLES.STUDENT && studentNo ? (
                <div>
                  <dt className="text-[11px] font-bold text-[#475569]">
                    Student No.
                  </dt>
                  <dd className="mt-0.5 font-mono text-xs sm:text-sm font-bold text-[#0F172A] tabular-nums">
                    {studentNo}
                  </dd>
                </div>
              ) : (
                <div>
                  <dt className="text-[11px] font-bold text-[#475569]">Role</dt>
                  <dd className="mt-0.5 text-xs sm:text-sm font-bold text-[#0F172A]">
                    {roleLabel}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </Card>

        {/* Interface Preferences with Compact Inline Switch */}
        <Card title="Preferences" aria-label="Interface preferences" padding="compact">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p
                id="pref-demo-label"
                className="text-sm font-bold text-[#0F172A]"
              >
                Show Demo Mode Controls
              </p>
              <p
                id="pref-demo-desc"
                className="mt-0.5 text-xs font-normal text-[#475569]"
              >
                Show Live / Demo mode toggles on operational screens. Off by
                default.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showDemoControls}
              aria-labelledby="pref-demo-label"
              aria-describedby="pref-demo-desc"
              onClick={() => setShowDemoControls(!showDemoControls)}
              className={`inline-flex min-h-12 min-w-[78px] shrink-0 items-center justify-between gap-2 rounded-full border-2 px-2.5 text-xs font-extrabold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490] ${
                showDemoControls
                  ? 'border-[#0E7490] bg-[#0E7490] text-white'
                  : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-5 w-5 rounded-full transition-transform ${
                  showDemoControls
                    ? 'translate-x-0.5 bg-white order-2'
                    : 'bg-[#64748B] order-1'
                }`}
              />
              <span className={showDemoControls ? 'order-1 pl-1' : 'order-2 pr-1'}>
                {showDemoControls ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </Card>

        {/* Admin-Only Campus Tools & Templates */}
        {role === ROLES.ADMIN && (
          <>
            <Card
              title="Campus Admin"
              subtitle="Direct links to campus configuration and roster management tools."
              aria-label="Campus Admin links"
              padding="compact"
              className="lg:hidden"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {ADMIN_SETUP_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex min-h-12 flex-col justify-between gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 text-left transition hover:border-[#0E7490] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490]"
                  >
                    <div className="flex items-center gap-2 text-[#0B2545]">
                      <NavIcon
                        name={item.icon}
                        className="h-5 w-5 shrink-0 text-[#0E7490]"
                      />
                      <span className="text-sm font-bold">{item.label}</span>
                    </div>
                    <p className="text-xs font-normal text-[#475569]">
                      {item.description}
                    </p>
                  </Link>
                ))}
              </div>
            </Card>

            <Card
              title="Templates & Utilities"
              subtitle="Download standardized CSV templates for roster and class schedule imports."
              aria-label="Admin templates and utilities"
              padding="compact"
            >
              <div className="space-y-3">
                <StatusBanner tone="success" message={downloadStatus} />

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      handleDownloadTemplate(
                        'hudyat-sample-roster.csv',
                        SAMPLE_ROSTER_CSV,
                        'Sample Roster CSV',
                      )
                    }
                  >
                    <NavIcon name="download" className="h-4 w-4 shrink-0" />
                    <span>Download Sample Roster CSV</span>
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      handleDownloadTemplate(
                        'hudyat-sample-schedules.csv',
                        SAMPLE_SCHEDULE_CSV,
                        'Sample Schedule CSV',
                      )
                    }
                  >
                    <NavIcon name="download" className="h-4 w-4 shrink-0" />
                    <span>Download Sample Schedule CSV</span>
                  </Button>
                </div>
              </div>
            </Card>
          </>
        )}

        {/* Secondary Role Shortcuts */}
        {role === ROLES.STUDENT && (
          <Card
            title="Additional Drill Actions"
            padding="compact"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Button to="/student/assisted-check-in" variant="secondary" size="sm" fullWidth>
                Check In a Classmate
              </Button>
              <Button to="/student/alert" variant="secondary" size="sm" fullWidth>
                Emergency Alert Screen
              </Button>
              <Button to="/student/sos" variant="danger" size="sm" fullWidth>
                Send SOS
              </Button>
            </div>
          </Card>
        )}

        {role === ROLES.COORDINATOR && (
          <Card title="Additional Operations Tools" padding="compact">
            <div className="flex flex-wrap gap-2.5">
              <Button to="/coordinator/expected-list" variant="secondary" size="sm">
                Expected List
              </Button>
              <Button to="/assisted-check-in" variant="secondary" size="sm">
                Assisted Check-In
              </Button>
            </div>
          </Card>
        )}
      </PageStack>

      <LogoutConfirmModal
        open={isLogoutModalOpen}
        onCancel={handleCancelLogout}
        onConfirm={handleConfirmLogout}
        isLoggingOut={isLoggingOut}
        userEmail={userEmail}
      />
    </AppShell>
  );
}

export default SettingsPage;
