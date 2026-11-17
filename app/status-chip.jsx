// One status chip for S6-S9. The word is the state; there is no colour-only signal (D-3).
export default function StatusChip({ status }) {
  return (
    <span
      style={{
        border: "1px solid #8fa58a",
        borderRadius: 999,
        padding: "0 8px",
        fontSize: "0.85em",
        textTransform: "capitalize",
        whiteSpace: "nowrap",
      }}
    >
      {status}
    </span>
  );
}
