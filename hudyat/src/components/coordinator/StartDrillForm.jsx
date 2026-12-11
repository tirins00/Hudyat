import { DRILL_SCENARIOS } from '../../types/models.js';
import Button from '../ui/Button.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';

/**
 * Form for launching a new campus earthquake drill (starts in Drop, Cover & Hold).
 */
export default function StartDrillForm({
  title,
  onTitleChange,
  campusId,
  onCampusIdChange,
  dchDurationSec,
  onDchDurationChange,
  scenario,
  onScenarioChange,
  busy,
  onSubmit,
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-4"
    >
      <p className="text-sm font-bold text-[#0B2545]">
        Launch New Drill (Starts in Drop, Cover &amp; Hold)
      </p>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className="block md:col-span-2">
          <span className="block text-xs font-semibold text-[#334155] mb-1">
            Title
          </span>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="CIT-U Campus Earthquake Drill"
            className="hudyat-input"
            required
          />
        </label>

        <label className="block">
          <span className="block text-xs font-semibold text-[#334155] mb-1">
            Campus ID
          </span>
          <input
            type="text"
            value={campusId}
            onChange={(e) => onCampusIdChange(e.target.value)}
            className="hudyat-input"
          />
        </label>

        <label className="block">
          <span className="block text-xs font-semibold text-[#334155] mb-1">
            DCH Duration (sec)
          </span>
          <input
            type="number"
            min={10}
            max={300}
            value={dchDurationSec}
            onChange={(e) => onDchDurationChange(e.target.value)}
            className="hudyat-input tabular-nums hudyat-tabular"
          />
        </label>
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
        <label className="flex items-center gap-2.5 text-sm font-semibold text-[#0F172A]">
          <span>Scenario:</span>
          <select
            value={scenario}
            onChange={(e) => onScenarioChange(e.target.value)}
            className="hudyat-input w-auto font-semibold"
          >
            <option value={DRILL_SCENARIOS.NORMAL}>Normal</option>
            <option value={DRILL_SCENARIOS.BLOCKED_EXIT}>Blocked Exit</option>
          </select>
        </label>

        <Button type="submit" variant="dch" disabled={busy}>
          <HudyatIcon name="shield" className="h-4 w-4 shrink-0" />
          <span>Start Drill Now</span>
        </Button>
      </div>
    </form>
  );
}
