import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Header export & print actions for ReportPage.
 */
export default function ReportHeaderActions({
  onExportSummaryCsv,
  onExportCheckInsCsv,
  onPrint,
}) {
  return (
    <>
      <Button variant="secondary" onClick={onExportSummaryCsv}>
        <HudyatIcon name="download" className="h-4 w-4 shrink-0 text-[#0E7490]" />
        <span>Export Summary CSV</span>
      </Button>
      <Button variant="secondary" onClick={onExportCheckInsCsv}>
        <HudyatIcon name="download" className="h-4 w-4 shrink-0 text-[#0E7490]" />
        <span>Export Student List CSV</span>
      </Button>
      <Button variant="primary" onClick={onPrint}>
        <HudyatIcon name="print" className="h-4 w-4 shrink-0" />
        <span>Print / Save PDF</span>
      </Button>
    </>
  );
}
