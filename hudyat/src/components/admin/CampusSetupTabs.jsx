/**
 * Section tab selector for CampusSetupPage (Overview, Buildings & Floor Plans, Map Graph).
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
    { id: tabs.OVERVIEW, label: '1. Campus, Policy & Audit' },
    {
      id: tabs.BUILDINGS,
      label: `2. Buildings (${buildingsCount}) & Floor Plans (${floorPlansCount})`,
    },
    {
      id: tabs.GRAPH,
      label: `3. Map Graph (${nodesCount} Nodes / ${edgesCount} Edges)`,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Campus setup sections"
      className="flex w-full gap-6 overflow-x-auto border-b border-slate-200"
    >
      {items.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => onSelectTab(tab.id)}
          className={`relative -mb-px inline-flex min-h-12 shrink-0 items-center whitespace-nowrap border-b-2 px-1 text-[15px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
            activeTab === tab.id
              ? 'border-signal font-semibold text-navy'
              : 'border-transparent font-medium text-slate-600 hover:text-navy hover:border-slate-300'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
