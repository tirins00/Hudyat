import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

const CSV_PREVIEW_LIMIT = 15;

/**
 * CSV upload, validation error list, capped preview table (first 15 rows),
 * and Firestore import action for student rosters and section enrollments.
 */
export default function RosterCsvPanel({
  fileName,
  rows,
  errors,
  status,
  importError,
  isImporting,
  canImport,
  onFileChange,
  onImport,
  previewLimit = CSV_PREVIEW_LIMIT,
}) {
  const previewRows = rows.slice(0, previewLimit);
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
          Required columns:{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-navy">
            studentNo, name, email, sectionName
          </code>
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

      <StatusBanner tone="success" message={status} />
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
              <h3 className="text-xs font-bold text-slate-600 mb-2 tabular-nums hudyat-tabular">
                Preview — Showing {previewRows.length} of {rows.length} rows
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2.5 text-xs font-semibold">
                        Student No
                      </th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Name</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Email</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Section</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {previewRows.map((row, idx) => (
                      <tr
                        key={`${row.studentNo}-${row.sectionName}-${idx}`}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                          {row.studentNo}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {row.name}
                        </td>
                        <td className="px-3 py-2.5 font-normal text-slate-600">
                          {row.email}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-navy">
                          {row.sectionName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="pt-2">
        <Button variant="primary" onClick={onImport} disabled={!canImport}>
          {isImporting ? 'Importing to Firestore…' : 'Import to Firestore'}
        </Button>
      </div>
    </Card>
  );
}
