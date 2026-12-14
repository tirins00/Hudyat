import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

const CSV_PREVIEW_LIMIT = 15;

/**
 * CSV upload, file-level Subject/Section/Schedule class-assignment bar,
 * validation error list, capped preview table (first 15 rows), live Auth
 * provisioning progress, summary counts, and Firestore import action for
 * student/teacher rosters and section enrollments.
 */
export default function RosterCsvPanel({
  fileName,
  rows,
  errors,
  hasSectionColumn = false,
  subjectCode = '',
  sectionCode = '',
  scheduleCode = '',
  needsSectionCode = false,
  onSubjectCodeChange,
  onSectionCodeChange,
  onScheduleCodeChange,
  status,
  importProgress = null,
  importSummary = null,
  importError,
  isImporting,
  canImport,
  onFileChange,
  onImport,
  previewLimit = CSV_PREVIEW_LIMIT,
}) {
  const previewRows = rows.slice(0, previewLimit);
  const progressPercent =
    importProgress && importProgress.total > 0
      ? Math.min(
          100,
          Math.round((importProgress.processed / importProgress.total) * 100),
        )
      : 0;

  const distinctSections = new Set(
    rows
      .map((row) => String(row.sectionCode || row.sectionName || '').trim())
      .filter(Boolean),
  );
  const showSectionColumn = distinctSections.size > 1;

  const trimmedSubject = String(subjectCode || '').trim();
  const trimmedSection =
    String(sectionCode || '').trim() ||
    (distinctSections.size === 1 ? Array.from(distinctSections)[0] : '');
  const trimmedSchedule = String(scheduleCode || '').trim();

  const classMetadataParts = [];
  if (trimmedSubject) {
    classMetadataParts.push(`Subject: ${trimmedSubject}`);
  }
  if (trimmedSection) {
    classMetadataParts.push(`Section: ${trimmedSection}`);
  }
  if (trimmedSchedule) {
    classMetadataParts.push(`Schedule: ${trimmedSchedule}`);
  }
  const classMetadataBadgeText = classMetadataParts.join(' • ');

  return (
    <Card
      id="panel-roster"
      role="tabpanel"
      aria-labelledby="tab-roster"
      className="space-y-6"
    >
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          1. Roster &amp; Enrollments CSV
        </h2>
        <p className="mt-1 text-sm font-normal text-slate-600">
          Columns:{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-navy">
            email, displayName, role, studentNo, password
          </code>
          . Subject, Section, and Schedule Code are set once for the entire
          class roster file (legacy per-row{' '}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-700">
            sectionCode
          </code>{' '}
          /{' '}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-700">
            sectionName
          </code>{' '}
          is still supported; passwords with 6+ characters provision Firebase
          Auth accounts without signing you out).
        </p>
      </div>

      <div>
        <label
          htmlFor="roster-csv-upload"
          className="block text-sm font-semibold text-slate-900 mb-2"
        >
          Select Roster CSV file
        </label>
        <input
          id="roster-csv-upload"
          type="file"
          accept=".csv,text/csv"
          onChange={onFileChange}
          className="block w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-navy file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-navy-soft cursor-pointer"
        />
      </div>

      <div
        aria-label="Class assignment metadata"
        className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Class Assignment (Applies to Entire Roster File)
          </p>
          <p className="text-xs font-normal text-slate-600">
            Auto-filled from filenames like{' '}
            <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-slate-700">
              CSIT342_BSIT-3A_SCHED-3A.csv
            </code>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="roster-subject-code"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Subject Code
            </label>
            <input
              id="roster-subject-code"
              type="text"
              value={subjectCode}
              onChange={(event) => onSubjectCodeChange?.(event.target.value)}
              placeholder="CSIT342"
              disabled={isImporting}
              className="block w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/15"
            />
          </div>

          <div>
            <label
              htmlFor="roster-section-code"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Section Code{' '}
              {!hasSectionColumn && (
                <span className="text-signal font-semibold">(required)</span>
              )}
            </label>
            <input
              id="roster-section-code"
              type="text"
              value={sectionCode}
              onChange={(event) => onSectionCodeChange?.(event.target.value)}
              placeholder="CSIT342-BSIT-3A"
              required={!hasSectionColumn}
              aria-invalid={Boolean(fileName && needsSectionCode)}
              disabled={isImporting}
              className={`block w-full min-h-12 rounded-xl border bg-white px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/15 ${
                fileName && needsSectionCode
                  ? 'border-signal'
                  : 'border-slate-300'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="roster-schedule-code"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Schedule Code
            </label>
            <input
              id="roster-schedule-code"
              type="text"
              value={scheduleCode}
              onChange={(event) => onScheduleCodeChange?.(event.target.value)}
              placeholder="SCHED-3A"
              disabled={isImporting}
              className="block w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/15"
            />
          </div>
        </div>

        {fileName && needsSectionCode && (
          <p role="alert" className="text-xs font-semibold text-signal">
            Enter a Section Code above to assign this class roster before
            importing.
          </p>
        )}
      </div>

      {isImporting && importProgress && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
            <span>
              {importProgress.stage === 'auth'
                ? `Provisioning Firebase Auth accounts (${importProgress.processed} of ${importProgress.total})…`
                : importProgress.stage === 'firestore'
                  ? 'Writing sections, profiles, and enrollments to Firestore…'
                  : 'Looking up existing user records…'}
            </span>
            {importProgress.stage === 'auth' && (
              <span className="tabular-nums hudyat-tabular text-navy">
                {progressPercent}%
              </span>
            )}
          </div>
          {importProgress.stage === 'auth' && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-signal transition-[width] duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
          {importProgress.email && (
            <p className="text-xs font-medium text-slate-600 truncate">
              Processing: {importProgress.email}
            </p>
          )}
        </div>
      )}

      <StatusBanner tone="success" message={status} />

      {importSummary && (
        <div
          aria-label="Roster import summary"
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="flex flex-wrap items-center gap-2.5 text-sm font-semibold text-slate-900">
            <StatusBadge status="safe" className="tabular-nums hudyat-tabular">
              Auth Created: {importSummary.authCreatedCount ?? 0}
            </StatusBadge>
            <StatusBadge
              status="default"
              className="tabular-nums hudyat-tabular"
            >
              Existing Linked/Updated: {importSummary.existingLinkedCount ?? 0}
            </StatusBadge>
            <StatusBadge
              status={
                (importSummary.errors?.length ?? 0) > 0 ? 'danger' : 'safe'
              }
              className="tabular-nums hudyat-tabular"
            >
              Errors: {importSummary.errors?.length ?? 0}
            </StatusBadge>
          </div>

          {Array.isArray(importSummary.errors) &&
            importSummary.errors.length > 0 && (
              <ErrorBanner title="Some rows could not be provisioned:">
                <ul className="mt-2 list-disc pl-5 space-y-1 text-sm font-medium">
                  {importSummary.errors.map((err, idx) => (
                    <li key={`${err.email}-${idx}`}>
                      <strong>{err.email}:</strong> {err.message}
                    </li>
                  ))}
                </ul>
              </ErrorBanner>
            )}
        </div>
      )}

      <ErrorBanner message={importError} />

      {fileName && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">
            <span>File: {fileName}</span>
            <StatusBadge status="safe" className="tabular-nums hudyat-tabular">
              Valid rows: {rows.length}
            </StatusBadge>
            <StatusBadge
              status={errors.length > 0 ? 'danger' : 'safe'}
              className="tabular-nums hudyat-tabular"
            >
              Errors: {errors.length}
            </StatusBadge>
          </div>

          {errors.length > 0 && (
            <ErrorBanner title="Fix the following CSV errors before importing:">
              <ul className="mt-2 list-disc pl-5 space-y-1 text-sm font-medium">
                {errors.map((err, idx) => (
                  <li key={`${err.rowNumber}-${idx}`}>
                    <strong>Row {err.rowNumber}:</strong> {err.message}
                  </li>
                ))}
              </ul>
            </ErrorBanner>
          )}

          {rows.length > 0 && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold text-slate-600 tabular-nums hudyat-tabular">
                  Preview — Showing {previewRows.length} of {rows.length} rows
                </h3>
                {classMetadataBadgeText && (
                  <StatusBadge
                    status="default"
                    className="font-mono text-xs text-navy"
                  >
                    {classMetadataBadgeText}
                  </StatusBadge>
                )}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2.5 text-xs font-semibold">
                        Student No
                      </th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Name</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Email</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Role</th>
                      {showSectionColumn && (
                        <th className="px-3 py-2.5 text-xs font-semibold">
                          Section
                        </th>
                      )}
                      <th className="px-3 py-2.5 text-xs font-semibold">Auth</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {previewRows.map((row, idx) => {
                      const displayName = row.displayName || row.name || '—';
                      const sectionLabel =
                        row.sectionCode || row.sectionName || '—';
                      const roleLabel = row.role || 'student';
                      const hasPassword = Boolean(row.password);
                      return (
                        <tr
                          key={`${row.email}-${sectionLabel}-${idx}`}
                          className="hover:bg-slate-50"
                        >
                          <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                            {row.studentNo || '—'}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {displayName}
                          </td>
                          <td className="px-3 py-2.5 font-normal text-slate-600">
                            {row.email}
                          </td>
                          <td className="px-3 py-2.5 font-medium capitalize text-slate-700">
                            {roleLabel}
                          </td>
                          {showSectionColumn && (
                            <td className="px-3 py-2.5 font-semibold text-navy">
                              {sectionLabel}
                            </td>
                          )}
                          <td className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                            {hasPassword ? 'Provision Auth' : 'Firestore only'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="pt-2">
        <Button variant="primary" onClick={onImport} disabled={!canImport}>
          {isImporting ? 'Importing & Provisioning…' : 'Import to Firestore'}
        </Button>
      </div>
    </Card>
  );
}
