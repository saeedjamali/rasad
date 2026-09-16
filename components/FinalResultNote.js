import { REVIEW_RESULT_USER_MESSAGE, STATUSES } from "@/lib/constants";
import { requestResultDest, requestResultNote, requestResultTransferType } from "@/lib/requestDisplay";

export default function FinalResultNote({ item, logs, showProcessMessage = true }) {
  if (!item || item.status !== STATUSES.REVIEW_RESULT) return null;
  const note = requestResultNote(item, logs);
  const dest = requestResultDest(item);
  const transferType = requestResultTransferType(item);
  const showApprovedMessage = showProcessMessage && item.result === "approved";
  if (!showApprovedMessage && !note && !dest && !transferType) return null;
  return (
    <div className="space-y-2">
      {showApprovedMessage ? <p className="text-sm">{REVIEW_RESULT_USER_MESSAGE}</p> : null}
      {note || dest || transferType ? (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm text-sky-950 space-y-2">
          {dest ? (
            <div>
              <div className="text-xs font-bold text-sky-900 mb-1">مقصد نهایی منتقل شده</div>
              <div>{dest}</div>
            </div>
          ) : null}
          {transferType ? (
            <div>
              <div className="text-xs font-bold text-sky-900 mb-1">نوع انتقال</div>
              <div>{transferType}</div>
            </div>
          ) : null}
          {note ? (
            <div className="whitespace-pre-wrap">
              <div className="text-xs font-bold text-sky-900 mb-1">توضیحات بررسی نهایی</div>
              {note}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
