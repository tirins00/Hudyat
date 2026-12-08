import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell.jsx';
import ImportTypeTabs from '../components/coordinator/ImportTypeTabs.jsx';
import RosterCsvPanel from '../components/coordinator/RosterCsvPanel.jsx';
import ScheduleCsvPanel from '../components/coordinator/ScheduleCsvPanel.jsx';
import ErrorBanner from '../components/ui/ErrorBanner.jsx';
import PageStack from '../components/ui/PageStack.jsx';
import StatCard from '../components/ui/StatCard.jsx';
import { useAuth } from '../routes/authContext.js';
import {
  canViewTotalStudents,
  subscribeCampusStudentCount,
} from '../services/CampusRepository.js';
import {
  importRosterToFirestore,
  importSchedulesToFirestore,
  parseRosterCsv,
  parseScheduleCsv,
} from '../services/RosterImporter.js';

const TABS = Object.freeze({
  ROSTER: 'roster',
  SCHEDULES: 'schedules',
});

function RosterImportPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(TABS.ROSTER);

  const [rosterFileName, setRosterFileName] = useState('');
  const [rosterRows, setRosterRows] = useState([]);
  const [rosterErrors, setRosterErrors] = useState([]);
  const [isImportingRoster, setIsImportingRoster] = useState(false);
  const [rosterStatus, setRosterStatus] = useState('');
  const [rosterImportError, setRosterImportError] = useState('');

  const [scheduleFileName, setScheduleFileName] = useState('');
  const [scheduleRows, setScheduleRows] = useState([]);
  const [scheduleErrors, setScheduleErrors] = useState([]);
  const [isImportingSchedules, setIsImportingSchedules] = useState(false);
  const [scheduleStatus, setScheduleStatus] = useState('');
  const [scheduleImportError, setScheduleImportError] = useState('');

  const campusId = user?.campusId || '';
  const showTotalStudents = canViewTotalStudents(user?.role);
  const [studentCountState, setStudentCountState] = useState({
    campusId: '',
    count: null,
  });

  useEffect(() => {
    if (!showTotalStudents || !campusId) {
      return undefined;
    }
    return subscribeCampusStudentCount(campusId, (count) => {
      setStudentCountState({ campusId, count });
    });
  }, [showTotalStudents, campusId]);

  const totalStudentsCount =
    showTotalStudents && studentCountState.campusId === campusId
      ? studentCountState.count
      : null;

  async function handleRosterFileChange(event) {
    const file = event.target.files?.[0];
    setRosterStatus('');
    setRosterImportError('');

    if (!file) {
      setRosterFileName('');
      setRosterRows([]);
      setRosterErrors([]);
      return;
    }

    setRosterFileName(file.name);
    const text = await file.text();
    const result = parseRosterCsv(text);
    setRosterRows(result.rows);
    setRosterErrors(result.errors);
  }

  async function handleScheduleFileChange(event) {
    const file = event.target.files?.[0];
    setScheduleStatus('');
    setScheduleImportError('');

    if (!file) {
      setScheduleFileName('');
      setScheduleRows([]);
      setScheduleErrors([]);
      return;
    }

    setScheduleFileName(file.name);
    const text = await file.text();
    const result = parseScheduleCsv(text);
    setScheduleRows(result.rows);
    setScheduleErrors(result.errors);
  }

  async function handleImportRoster() {
    if (!campusId || rosterRows.length === 0 || rosterErrors.length > 0) {
      return;
    }

    setIsImportingRoster(true);
    setRosterStatus('');
    setRosterImportError('');

    try {
      const summary = await importRosterToFirestore({
        campusId,
        rows: rosterRows,
      });
      setRosterStatus(
        `Imported ${summary.sectionsCount} sections, ${summary.studentsCount} students, ${summary.enrollmentsCount} enrollments.`,
      );
    } catch (error) {
      console.error('Roster import failed:', error);
      setRosterImportError(
        error instanceof Error
          ? error.message
          : 'Failed to import roster data to Firestore.',
      );
    } finally {
      setIsImportingRoster(false);
    }
  }

  async function handleImportSchedules() {
    if (!campusId || scheduleRows.length === 0 || scheduleErrors.length > 0) {
      return;
    }

    setIsImportingSchedules(true);
    setScheduleStatus('');
    setScheduleImportError('');

    try {
      const summary = await importSchedulesToFirestore({
        campusId,
        rows: scheduleRows,
      });
      setScheduleStatus(
        `Imported ${summary.sectionsCount} sections, ${summary.slotsCount} schedule slots.`,
      );
    } catch (error) {
      console.error('Schedule import failed:', error);
      setScheduleImportError(
        error instanceof Error
          ? error.message
          : 'Failed to import class schedules to Firestore.',
      );
    } finally {
      setIsImportingSchedules(false);
    }
  }

  const canImportRoster =
    Boolean(campusId) &&
    rosterRows.length > 0 &&
    rosterErrors.length === 0 &&
    !isImportingRoster;

  const canImportSchedules =
    Boolean(campusId) &&
    scheduleRows.length > 0 &&
    scheduleErrors.length === 0 &&
    !isImportingSchedules;

  return (
    <AppShell
      title="Roster & Schedule Import"
      subtitle="Upload validated CSV files to populate sections, student enrollments, and class schedules."
    >
      <PageStack gap="lg">
        {!campusId && (
          <ErrorBanner message="No campus is assigned to your account. Contact your administrator before importing CSV files." />
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <ImportTypeTabs
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            tabs={TABS}
          />

          {showTotalStudents && campusId && (
            <div className="sm:min-w-52">
              <StatCard
                label="Total Students"
                value={totalStudentsCount ?? '—'}
                helper="Registered in Firestore"
              />
            </div>
          )}
        </div>

        {activeTab === TABS.ROSTER && (
          <RosterCsvPanel
            fileName={rosterFileName}
            rows={rosterRows}
            errors={rosterErrors}
            status={rosterStatus}
            importError={rosterImportError}
            isImporting={isImportingRoster}
            canImport={canImportRoster}
            onFileChange={handleRosterFileChange}
            onImport={handleImportRoster}
          />
        )}

        {activeTab === TABS.SCHEDULES && (
          <ScheduleCsvPanel
            fileName={scheduleFileName}
            rows={scheduleRows}
            errors={scheduleErrors}
            status={scheduleStatus}
            importError={scheduleImportError}
            isImporting={isImportingSchedules}
            canImport={canImportSchedules}
            onFileChange={handleScheduleFileChange}
            onImport={handleImportSchedules}
          />
        )}
      </PageStack>
    </AppShell>
  );
}

export default RosterImportPage;
