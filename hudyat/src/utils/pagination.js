export const DEFAULT_PAGE_SIZE = 15;

/**
 * Slices an array into a clamped 1-indexed page with range metadata.
 *
 * @template T
 * @param {T[]} items
 * @param {number} [page=1]
 * @param {number} [pageSize=15]
 */
export function paginateItems(
  items = [],
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
) {
  const list = Array.isArray(items) ? items : [];
  const normalizedSize =
    Number.isFinite(pageSize) && pageSize > 0
      ? Math.floor(pageSize)
      : DEFAULT_PAGE_SIZE;
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / normalizedSize));
  const currentPage = Math.min(Math.max(1, Math.floor(page || 1)), totalPages);
  const startIndex = (currentPage - 1) * normalizedSize;
  const endIndex = Math.min(startIndex + normalizedSize, totalItems);

  return {
    items: list.slice(startIndex, endIndex),
    currentPage,
    totalPages,
    totalItems,
    pageSize: normalizedSize,
    startItem: totalItems === 0 ? 0 : startIndex + 1,
    endItem: endIndex,
    hasPrevious: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}
