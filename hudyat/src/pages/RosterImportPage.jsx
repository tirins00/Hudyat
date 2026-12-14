import { useEffect, useMemo, useState } from 'react';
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
  parseClassMetadataFromFilename,
  parseRosterCsv,
  parseScheduleCsv,
} from '../services/RosterImporter.js';
import { ROLES } from '../types/models.js';

const TABS = Object.freeze({
  ROSTER: 'roster',
  SCHEDULES: 'schedules',
});

function RosterImportPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(TABS.ROSTER);

  const [rosterFileName, setRosterFileName] = useState('');
  const [rosterCsvText, setRosterCsvText] = useState('');
  const [rosterSubjectCode, setRosterSubjectCode] = useState('');
  const [rosterSectionCode, setRosterSectionCode] = useState('');
  const [rosterScheduleCode, setRosterScheduleCode] = useState('');
  const [isImportingRoster, setIsImportingRoster] = useState(false);
  const [rosterProgress, setRosterProgress] = useState(null);
  const [rosterSummary, setRosterSummary] = useState(null);
  const [rosterStatus, setRosterStatus] = useState('');
  const [rosterImportError, setRosterImportError] = useState('');

  const parsedRoster = useMemo(() => {
    if (!rosterCsvText) {
      return { rows: [], errors: [], hasSectionColumn: false };
    }
    return parseRosterCsv(rosterCsvText, {
      sectionCode: rosterSectionCode,
      subjectCode: rosterSubjectCode,
      scheduleCode: rosterScheduleCode,
    });
  }, [rosterCsvText, rosterSectionCode, rosterSubjectCode, rosterScheduleCode]);

  const rosterRows = parsedRoster.rows;
  const rosterErrors = parsedRoster.errors;
  const hasRosterSectionColumn = parsedRoster.hasSectionColumn;
  const needsRosterSectionCode = useMemo(
    () =>
      rosterRows.some(
        (row) =>
          (row.role || ROLES.STUDENT) === ROLES.STUDENT &&
          !String(row.sectionCode || row.sectionName || '').trim(),
      ),
    [rosterRows],
  );

  const [scheduleFileName, setScheduleFileName] = useState('');
  const [scheduleRows, setScheduleRows] = useState([]);
  const [scheduleErrors, setScheduleErrors] = useState([]);
  const [isImportingSchedules, setIsImportingSchedules] = useState(false);
  const [scheduleSummary, setScheduleSummary] = useState(null);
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
    setRosterSummary(null);
    setRosterProgress(null);
    setRosterImportError('');

    if (!file) {
      setRosterFileName('');
      setRosterCsvText('');
      return;
    }

    setRosterFileName(file.name);
    const extracted = parseClassMetadataFromFilename(file.name);
    if (
      extracted.subjectCode ||
      extracted.sectionCode ||
      extracted.scheduleCode
    ) {
      setRosterSubjectCode(extracted.subjectCode);
      setRosterSectionCode(extracted.sectionCode);
      setRosterScheduleCode(extracted.scheduleCode);
    }
    const text = await file.text();
    setRosterCsvText(text);
  }

  async function handleScheduleFileChange(event) {
    const file = event.target.files?.[0];
    setScheduleStatus('');
    setScheduleSummary(null);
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
    if (
      !campusId ||
      rosterRows.length === 0 ||
      rosterErrors.length > 0 ||
      needsRosterSectionCode
    ) {
      return;
    }

    setIsImportingRoster(true);
    setRosterStatus('');
    setRosterSummary(null);
    setRosterProgress(null);
    setRosterImportError('');

    try {
      const summary = await importRosterToFirestore({
        campusId,
        rows: rosterRows,
        sectionCode: rosterSectionCode,
        subjectCode: rosterSubjectCode,
        scheduleCode: rosterScheduleCode,
        onProgress: setRosterProgress,
      });
      setRosterSummary(summary);
      setRosterStatus(
        `Imported ${summary.sectionsCount} sections, ${summary.usersCount} user profiles (${summary.authCreatedCount} Auth created, ${summary.existingLinkedCount} existing linked/updated), and ${summary.enrollmentsCount} enrollments.`,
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
      setRosterProgress(null);
    }
  }

  async function handleImportSchedules() {
    if (!campusId || scheduleRows.length === 0 || scheduleErrors.length > 0) {
      return;
    }

    setIsImportingSchedules(true);
    setScheduleStatus('');
    setScheduleSummary(null);
    setScheduleImportError('');

    try {
      const summary = await importSchedulesToFirestore({
        campusId,
        rows: scheduleRows,
      });
      setScheduleSummary(summary);
      const teacherDetail =
        summary.teachersLinkedCount > 0
          ? `, linked ${summary.teachersLinkedCount} teacher(s)`
          : '';
      setScheduleStatus(
        `Imported ${summary.sectionsCount} sections, ${summary.slotsCount} schedule slots${teacherDetail}.`,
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
    !needsRosterSectionCode &&
    !isImportingRoster;

  const canImportSchedules =
    Boolean(campusId) &&
    scheduleRows.length > 0 &&
    scheduleErrors.length === 0 &&
    !isImportingSchedules;

  return (
    <AppShell
      title="Roster & Schedule Import"
      subtitle="Upload validated CSV files to populate sections, user accounts, student enrollments, and class schedules."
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
            hasSectionColumn={hasRosterSectionColumn}
            subjectCode={rosterSubjectCode}
            sectionCode={rosterSectionCode}
            scheduleCode={rosterScheduleCode}
            needsSectionCode={needsRosterSectionCode}
            onSubjectCodeChange={setRosterSubjectCode}
            onSectionCodeChange={setRosterSectionCode}
            onScheduleCodeChange={setRosterScheduleCode}
            status={rosterStatus}
            importProgress={rosterProgress}
            importSummary={rosterSummary}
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
            importSummary={scheduleSummary}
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
