import { Button } from "@/components/ui/button";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  disabled = false,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:gap-4">
      <Button
        type="button"
        variant="outline"
        onClick={() => onPageChange(Math.max(currentPage - 1, 1))}
        disabled={currentPage === 1 || disabled}
        className="px-3 sm:px-4"
      >
        ก่อนหน้า
      </Button>
      <span className="order-first w-full text-center text-xs font-medium text-slate-600 sm:order-none sm:w-auto sm:text-sm">
        หน้า {currentPage} จาก {totalPages}
      </span>
      <Button
        type="button"
        variant="outline"
        onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))}
        disabled={currentPage === totalPages || disabled}
        className="px-3 sm:px-4"
      >
        ถัดไป
      </Button>
    </div>
  );
}
