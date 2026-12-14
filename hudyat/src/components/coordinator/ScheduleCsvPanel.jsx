import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import StatusBanner from '../ui/StatusBanner.jsx';

const CSV_PREVIEW_LIMIT = 15;

/**
 * CSV upload, validation error list, capped preview table (first 15 rows),
 * and Firestore import action for class schedule slots.
 */
export default function ScheduleCsvPanel({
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
      id="panel-schedules"
      role="tabpanel"
      aria-labelledby="tab-schedules"
      className="space-y-6"
    >
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          2. Class Schedules CSV
        </h2>
        <p className="mt-1 text-sm font-normal text-slate-600">
          Required columns:{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-navy">
            sectionName, day, start, end, roomId
          </code>{' '}
          (days: MON–SAT, 24-hour HH:MM)
        </p>
      </div>

      <div>
        <label
          htmlFor="schedule-csv-upload"
          className="block text-sm font-semibold text-slate-900 mb-2"
        >
          Select Class Schedules CSV file
        </label>
        <input
          id="schedule-csv-upload"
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
                      <th className="px-3 py-2.5 text-xs font-semibold">Section</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Day</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Start</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">End</th>
                      <th className="px-3 py-2.5 text-xs font-semibold">Room ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {previewRows.map((row, idx) => (
                      <tr
                        key={`${row.sectionName}-${row.day}-${row.start}-${idx}`}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          {row.sectionName}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700">
                          {row.day}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-600 tabular-nums hudyat-tabular">
                          {row.start}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-600 tabular-nums hudyat-tabular">
                          {row.end}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-navy">
                          {row.roomId}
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
