import Link from "next/link";

// C2. The staff shell. Links appear as their screens land; each page does its own sign-in
// redirect, so the shell holds no session state.
export default function StaffLayout({ children }) {
  return (
    <>
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "baseline",
          justifyContent: "space-between",
          borderBottom: "1px solid #d8e0d5",
          paddingBottom: 8,
          marginBottom: 16,
        }}
      >
        <nav style={{ display: "flex", gap: 12 }}>
          <Link href="/staff/legs">Legs</Link>
          <Link href="/staff/products">Products</Link>
          <Link href="/staff/slots">Slots</Link>
          <Link href="/staff/reports">Reports</Link>
          <Link href="/">Catalog</Link>
        </nav>
        <strong>AgriFresh ▸ Staff</strong>
      </header>
      {children}
    </>
  );
}
