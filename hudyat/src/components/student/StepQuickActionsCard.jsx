import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Quick navigation actions shown below StepScreen for Student users,
 * featuring a persistent, guard-railed SOS trigger (#B91C1C) so accidental
 * stray taps never open or submit an emergency alert.
 */
export default function StepQuickActionsCard() {
  const navigate = useNavigate();
  const [sosArmed, setSosArmed] = useState(false);

  return (
    <Card
      aria-label="Other drill actions"
      title="Other Drill Actions"
      padding="compact"
      className="space-y-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Button to="/student/route" variant="secondary" fullWidth>
          <HudyatIcon name="pin" className="h-4 w-4 shrink-0 text-[#0E7490]" />
          <span>View Evacuation Route</span>
        </Button>

        <Button to="/student/assisted-check-in" variant="secondary" fullWidth>
          <HudyatIcon name="users" className="h-4 w-4 shrink-0 text-[#0B2545]" />
          <span>Check In a Classmate</span>
        </Button>

        {!sosArmed ? (
          <Button
            variant="danger"
            fullWidth
            onClick={() => setSosArmed(true)}
            aria-expanded={sosArmed}
          >
            <HudyatIcon name="sos-bell" className="h-4 w-4 shrink-0" />
            <span>Send SOS</span>
          </Button>
        ) : (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-1.5"
          >
            <Button
              variant="danger"
              size="sm"
              fullWidth
              onClick={() => navigate('/student/sos')}
            >
              <HudyatIcon name="sos-bell" className="h-4 w-4 shrink-0" />
              <span>Confirm SOS</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSosArmed(false)}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
