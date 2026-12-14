/**
 * Tab selector for switching between Roster CSV and Class Schedules CSV import panels.
 */
export default function ImportTypeTabs({ activeTab, onSelectTab, tabs }) {
  return (
    <div
      role="tablist"
      aria-label="CSV import types"
      className="flex w-full gap-6 overflow-x-auto border-b border-slate-200"
    >
      <button
        type="button"
        role="tab"
        id="tab-roster"
        aria-selected={activeTab === tabs.ROSTER}
        aria-controls="panel-roster"
        className={`relative -mb-px inline-flex min-h-12 shrink-0 items-center whitespace-nowrap border-b-2 px-1 text-[15px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
          activeTab === tabs.ROSTER
            ? 'border-signal font-semibold text-navy'
            : 'border-transparent font-medium text-slate-600 hover:text-navy hover:border-slate-300'
        }`}
        onClick={() => onSelectTab(tabs.ROSTER)}
      >
        1. Roster &amp; Enrollments CSV
      </button>

      <button
        type="button"
        role="tab"
        id="tab-schedules"
        aria-selected={activeTab === tabs.SCHEDULES}
        aria-controls="panel-schedules"
        className={`relative -mb-px inline-flex min-h-12 shrink-0 items-center whitespace-nowrap border-b-2 px-1 text-[15px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
          activeTab === tabs.SCHEDULES
            ? 'border-signal font-semibold text-navy'
            : 'border-transparent font-medium text-slate-600 hover:text-navy hover:border-slate-300'
        }`}
        onClick={() => onSelectTab(tabs.SCHEDULES)}
      >
        2. Class Schedules CSV
      </button>
    </div>
  );
}
