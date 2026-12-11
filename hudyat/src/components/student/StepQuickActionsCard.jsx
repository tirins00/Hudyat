import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Quick navigation actions shown below StepScreen for Student users.
 * On mobile (< lg), omits the redundant "Evacuation Route" button (already
 * pinned in MobileBottomNav) and pairs Classmate Check-In with the guard-railed
 * SOS trigger on one clean row.
 */
export default function StepQuickActionsCard() {
  const navigate = useNavigate();
  const [sosArmed, setSosArmed] = useState(false);

  return (
    <Card
      aria-label="Other drill actions"
      padding="compact"
      className="space-y-2.5"
    >
      <p className="text-xs font-bold text-[#475569]">Quick Drill Actions</p>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
        <Button
          to="/student/route"
          variant="secondary"
          fullWidth
          className="hidden lg:inline-flex"
        >
          <HudyatIcon name="pin" className="h-4 w-4 shrink-0 text-[#0E7490]" />
          <span>View Evacuation Route</span>
        </Button>

        <Button
          to="/student/assisted-check-in"
          variant="secondary"
          fullWidth
          className="px-3 text-sm"
        >
          <HudyatIcon name="users" className="h-4 w-4 shrink-0 text-[#0B2545]" />
          <span className="truncate">Classmate</span>
        </Button>

        {!sosArmed ? (
          <Button
            variant="danger"
            fullWidth
            onClick={() => setSosArmed(true)}
            aria-expanded={sosArmed}
            className="px-3 text-sm"
          >
            <HudyatIcon name="sos-bell" className="h-4 w-4 shrink-0" />
            <span>Send SOS</span>
          </Button>
        ) : (
          <div
            role="alert"
            className="col-span-2 lg:col-span-1 flex items-center gap-2 rounded-xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-1.5"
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
