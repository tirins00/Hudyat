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
      <PageStack gap="lg">
        {/* Account Information */}
        <Card title="Account" aria-label="Account information">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Name
                </dt>
                <dd className="mt-0.5 font-bold text-slate-950">
                  {user?.displayName || 'Signed-in User'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Email
                </dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {user?.email || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Role
                </dt>
                <dd className="mt-0.5">
                  <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-white">
                    {roleLabel}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Campus
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                  {user?.campusId || 'cit-u'}
                </dd>
              </div>
              {role === ROLES.STUDENT && studentNo && (
                <div>
                  <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Student No.
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                    {studentNo}
                  </dd>
                </div>
              )}
            </dl>

            {user && logout && (
              <div className="shrink-0 lg:hidden">
                <Button
                  variant="secondary"
                  data-logout-trigger="settings-account"
                  onClick={handleRequestLogout}
                  disabled={isLoggingOut}
                >
                  {isLoggingOut ? 'Logging out…' : 'Log out'}
                </Button>
              </div>
            )}
          </div>
        </Card>

        {/* Interface Preferences */}
        <Card title="Preferences" aria-label="Interface preferences">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0">
              <p
                id="pref-demo-label"
                className="text-sm font-extrabold text-slate-950"
              >
                Show Demo Mode Controls
              </p>
              <p
                id="pref-demo-desc"
                className="mt-0.5 text-xs font-medium text-slate-700"
              >
                Display Live Firestore / Demo Mode toggle buttons on
                operational screens (Headcount Board, Assisted Check-In,
                Check-In, and SOS). Off by default.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showDemoControls}
              aria-labelledby="pref-demo-label"
              aria-describedby="pref-demo-desc"
              onClick={() => setShowDemoControls(!showDemoControls)}
              className={`inline-flex min-h-12 min-w-28 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-extrabold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
                showDemoControls
                  ? 'border-slate-950 bg-slate-950 text-white'
                  : 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200'
              }`}
            >
              <span>{showDemoControls ? 'On' : 'Off'}</span>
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
              className="lg:hidden"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {ADMIN_SETUP_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex min-h-12 flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-slate-400 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
                  >
                    <div className="flex items-center gap-2.5 text-slate-950">
                      <NavIcon name={item.icon} className="h-5 w-5 shrink-0" />
                      <span className="text-sm font-extrabold">
                        {item.label}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700">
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
            >
              <div className="space-y-4">
                <StatusBanner tone="success" message={downloadStatus} />

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="secondary"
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
            subtitle="Quick links for classmate assistance and emergency alerts."
          >
            <div className="flex flex-wrap gap-3">
              <Button to="/student/assisted-check-in" variant="secondary">
                Check In a Classmate
              </Button>
              <Button to="/student/alert" variant="secondary">
                Emergency Alert Screen
              </Button>
              <Button to="/student/sos" variant="danger">
                Send SOS
              </Button>
            </div>
          </Card>
        )}

        {role === ROLES.COORDINATOR && (
          <Card
            title="Additional Operations Tools"
            subtitle="Secondary tools for drill coordination."
          >
            <div className="flex flex-wrap gap-3">
              <Button to="/coordinator/expected-list" variant="secondary">
                Expected List
              </Button>
              <Button to="/assisted-check-in" variant="secondary">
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
