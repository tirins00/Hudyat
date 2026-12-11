import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Header actions bar for DrillDashboard.
 */
export default function DrillHeaderActions() {
  return (
    <>
      <Button to="/alert" variant="evacuate">
        <HudyatIcon name="warning" className="h-4 w-4 shrink-0" />
        <span>Visual Alert Screen</span>
      </Button>
      <Button to="/steps" variant="secondary">
        <HudyatIcon name="check-circle" className="h-4 w-4 shrink-0 text-[#0E7490]" />
        <span>Step Confirmation</span>
      </Button>
    </>
  );
}
