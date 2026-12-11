import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Header print action for QrSheet.
 */
export default function QrSheetHeaderActions({ printableCount, onPrint }) {
  return (
    <Button
      variant="primary"
      onClick={onPrint}
      disabled={printableCount === 0}
    >
      <HudyatIcon name="print" className="h-4 w-4 shrink-0" />
      <span className="tabular-nums hudyat-tabular">
        Print / Save PDF ({printableCount})
      </span>
    </Button>
  );
}
