// C8. One status chip for S6-S9. The word is the state; there is no colour-only signal (D-3).
export default function StatusChip({ status }) {
  return (
    <span className="chip-status" data-status={status}>
      {status}
    </span>
  );
}
