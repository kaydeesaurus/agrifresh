import Link from "next/link";
import { currentUser } from "@/lib/auth";
import SignOut from "./sign-out";

// Placeholder landing for M2: it proves the session is readable server-side. The catalog
// takes this slot in M3.
export default async function Home() {
  const user = await currentUser();
  return (
    <main>
      <h1>AgriFresh</h1>
      {user ? (
        <>
          <p>
            Signed in as <strong>{user.full_name}</strong> ({user.role}
            {user.farms?.length ? `, farms ${user.farms.map((f) => f.name).join(", ")}` : ""}).
          </p>
          <SignOut />
        </>
      ) : (
        <p>
          <Link href="/login">Sign in</Link> or <Link href="/register">create an account</Link>.
        </p>
      )}
    </main>
  );
}
