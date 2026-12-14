import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Header actions bar for DrillDashboard.
 */
export default function DrillHeaderActions() {
  return (
    <>
      <Button to="/alert" variant="secondary">
        <HudyatIcon name="warning" className="h-4 w-4 shrink-0 text-signal" />
        <span>Alert Screen</span>
      </Button>
      <Button to="/steps" variant="secondary">
        <HudyatIcon name="check-circle" className="h-4 w-4 shrink-0 text-signal" />
        <span>Step Confirmation</span>
      </Button>
    </>
  );
}
