import Button from './Button.jsx';

/**
 * Accessible pagination bar rendered below paginated tables/lists whenever
 * total items exceed a single page.
 */
export default function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  startItem,
  endItem,
  onPageChange,
  itemLabel = 'items',
  ariaLabel = 'Table pagination',
}) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
    >
      <p className="text-xs font-semibold text-[#475569] tabular-nums hudyat-tabular">
        Showing {startItem}–{endItem} of {totalItems} {itemLabel} (Page{' '}
        {currentPage} of {totalPages})
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="min-h-12"
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="min-h-12"
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
