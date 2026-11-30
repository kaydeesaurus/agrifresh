"use client";

// A form post to the logout route returns 204, which leaves the browser on the stale page.
// This clears the cookie through the same route, then reloads.
export default function SignOut() {
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }
  return <button type="button" onClick={signOut}>Sign out</button>;
}
