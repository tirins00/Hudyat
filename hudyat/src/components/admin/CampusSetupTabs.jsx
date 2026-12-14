/**
 * Section tab selector for CampusSetupPage (Overview, Buildings & Floor Plans, Map Graph).
 * Renders high-contrast segmented pill buttons inside a subtle bordered container.
 */
export default function CampusSetupTabs({
  tabs,
  activeTab,
  onSelectTab,
  buildingsCount,
  floorPlansCount,
  nodesCount,
  edgesCount,
}) {
  const items = [
    {
      id: tabs.OVERVIEW,
      step: '1',
      label: 'Campus, Policy & Audit',
    },
    {
      id: tabs.BUILDINGS,
      step: '2',
      label: `Buildings (${buildingsCount}) & Floor Plans (${floorPlansCount})`,
    },
    {
      id: tabs.GRAPH,
      step: '3',
      label: `Map Graph (${nodesCount} Nodes / ${edgesCount} Edges)`,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Campus setup sections"
      className="flex w-full flex-wrap sm:flex-nowrap items-stretch gap-2.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-2"
    >
      {items.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectTab(tab.id)}
            className={`inline-flex min-h-12 flex-1 shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-lg border px-4 py-2.5 text-sm sm:text-[15px] transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 ${
              isActive
                ? 'border-navy bg-navy font-semibold text-white shadow-sm'
                : 'border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 hover:border-slate-400'
            }`}
          >
            <span
              className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-bold tabular-nums hudyat-tabular ${
                isActive
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-900'
              }`}
            >
              {tab.step}.
            </span>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
