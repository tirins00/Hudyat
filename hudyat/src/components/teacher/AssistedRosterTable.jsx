import { useState } from 'react';
import { isVerifiedCheckIn } from '../../services/HeadcountService.js';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import PaginationBar from '../ui/PaginationBar.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Search-first student check-in status table for AssistedCheckInPage with
 * pagination (max 15 per page), teacher mark-present, peer submission, and
 * peer verification actions.
 */
export default function AssistedRosterTable({
  students = [],
  hasSearchQuery = true,
  pageSize = DEFAULT_PAGE_SIZE,
  page: controlledPage,
  onPageChange,
  checkInByStudent,
  canVerifyOrMarkPresent,
  onMarkPresent,
  onSubmitPeerCheckIn,
  onConfirmPeer,
  onRejectPeer,
}) {
  const [uncontrolledPage, setUncontrolledPage] = useState(1);
  const currentPageInput = controlledPage ?? uncontrolledPage;
  const handlePageChange = onPageChange ?? setUncontrolledPage;

  if (!hasSearchQuery) {
    return (
      <Card
        aria-label="Search prompt"
        className="text-center py-8 px-6 space-y-2"
      >
        <p className="text-base font-extrabold text-slate-950">
          Search by student name or student number to check in a student
        </p>
        <p className="text-sm font-medium text-slate-700">
          Enter a name or student ID above to display matching records.
        </p>
      </Card>
    );
  }

  const pagination = paginateItems(students, currentPageInput, pageSize);

  return (
    <Card
      aria-label="Student check-in status table"
      padding="none"
      className="overflow-hidden"
    >
      {students.length > 0 && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700">
          {pagination.totalPages > 1
            ? `Showing ${pagination.startItem}–${pagination.endItem} of ${pagination.totalItems} matching students`
            : `${pagination.totalItems} matching ${pagination.totalItems === 1 ? 'student' : 'students'}`}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Name
              </th>
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Status
              </th>
              <th
                scope="col"
                className="py-3.5 px-4 text-xs font-extrabold uppercase tracking-wider"
              >
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-900">
            {pagination.items.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="py-6 px-4 text-center text-sm font-medium text-slate-700"
                >
                  No matching students found in campus roster.
                </td>
              </tr>
            ) : (
              pagination.items.map((student) => {
                const checkIn = checkInByStudent.get(student.uid);
                const verified = isVerifiedCheckIn(checkIn);
                const isPendingPeer = Boolean(
                  checkIn && checkIn.method === 'peer' && !verified,
                );
                const studentIdText =
                  student.studentNumber || student.studentNo || '';

                return (
                  <tr key={student.uid} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <p className="text-sm font-bold text-slate-950">
                        {student.displayName}
                      </p>
                      {studentIdText && (
                        <p className="text-xs font-medium text-slate-600">
                          {studentIdText}
                        </p>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {verified ? (
                        <StatusBadge status="safe">
                          Accounted ({checkIn?.method})
                        </StatusBadge>
                      ) : isPendingPeer ? (
                        <StatusBadge status="pending">
                          Pending (peer)
                        </StatusBadge>
                      ) : (
                        <StatusBadge status="danger">Unaccounted</StatusBadge>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {!checkIn ? (
                        canVerifyOrMarkPresent ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => void onMarkPresent(student)}
                          >
                            Mark present
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => void onSubmitPeerCheckIn(student)}
                          >
                            Check in (Peer)
                          </Button>
                        )
                      ) : isPendingPeer ? (
                        canVerifyOrMarkPresent ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="success"
                              size="sm"
                              onClick={() => void onConfirmPeer(student)}
                            >
                              Confirm
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => void onRejectPeer(student)}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-amber-900">
                            Awaiting teacher verification
                          </span>
                        )
                      ) : (
                        <span className="text-xs font-semibold text-slate-600">
                          Verified
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        currentPage={pagination.currentPage}
        totalPages={pagination.totalPages}
        totalItems={pagination.totalItems}
        startItem={pagination.startItem}
        endItem={pagination.endItem}
        onPageChange={handlePageChange}
        itemLabel="students"
        ariaLabel="Assisted check-in results pagination"
      />
    </Card>
  );
}
