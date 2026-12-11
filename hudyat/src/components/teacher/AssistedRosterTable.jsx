import { useState } from 'react';
import { isVerifiedCheckIn } from '../../services/HeadcountService.js';
import { DEFAULT_PAGE_SIZE, paginateItems } from '../../utils/pagination.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import HudyatIcon from '../ui/HudyatIcon.jsx';
import PaginationBar from '../ui/PaginationBar.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Search-first student check-in status table for AssistedCheckInPage with
 * pagination (max 15 per page), one-tap teacher mark-present, peer submission,
 * and peer verification actions.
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
        className="text-center py-8 px-6 space-y-2.5"
      >
        <div
          aria-hidden="true"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0B2545]/10 text-[#0B2545]"
        >
          <HudyatIcon name="users" className="h-6 w-6" />
        </div>
        <p className="text-base font-bold text-[#0F172A]">
          Search by student name or student number to check in a student
        </p>
        <p className="text-base sm:text-sm font-normal text-[#475569]">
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
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#475569] tabular-nums hudyat-tabular">
          {pagination.totalPages > 1
            ? `Showing ${pagination.startItem}–${pagination.endItem} of ${pagination.totalItems} matching students`
            : `${pagination.totalItems} matching ${pagination.totalItems === 1 ? 'student' : 'students'}`}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
              <th scope="col" className="py-3.5 px-4 text-xs font-bold">
                Name
              </th>
              <th scope="col" className="py-3.5 px-4 text-xs font-bold">
                Status
              </th>
              <th scope="col" className="py-3.5 px-4 text-xs font-bold">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A]">
            {pagination.items.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="py-6 px-4 text-center text-sm font-medium text-[#475569]"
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
                  <tr key={student.uid} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-4">
                      <p className="text-base sm:text-sm font-bold text-[#0F172A]">
                        {student.displayName}
                      </p>
                      {studentIdText && (
                        <p className="text-xs font-mono font-medium text-[#475569] tabular-nums">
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

                    <td className="py-2.5 px-4">
                      {!checkIn ? (
                        canVerifyOrMarkPresent ? (
                          <Button
                            variant="success"
                            size="sm"
                            onClick={() => void onMarkPresent(student)}
                          >
                            <HudyatIcon
                              name="check-circle"
                              className="h-4 w-4 shrink-0"
                            />
                            <span>Mark present</span>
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
                          <span className="text-xs font-semibold text-[#92400E]">
                            Awaiting teacher verification
                          </span>
                        )
                      ) : (
                        <span className="text-xs font-semibold text-[#15803D]">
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
