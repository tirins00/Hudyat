import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Header action bar for CheckInScreen (SOS trigger + Demo/Live mode toggle).
 */
export default function CheckInHeaderActions({
  useDemoMode,
  showDemoControls = false,
  onOpenSos,
  onToggleMode,
}) {
  return (
    <>
      <Button variant="danger" onClick={onOpenSos}>
        <HudyatIcon name="sos-bell" className="h-4 w-4 shrink-0" />
        <span>SOS</span>
      </Button>
      {showDemoControls && (
        <Button variant="primary" onClick={onToggleMode}>
          {useDemoMode
            ? 'Mode: Demo (Switch to Live)'
            : 'Mode: Live Firestore (Switch to Demo)'}
        </Button>
      )}
    </>
  );
}
