import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "agrifresh_session";
const MAX_AGE = 60 * 60 * 24 * 7;
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET ?? "");

export async function createSession(user) {
  const token = await new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function readSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return { id: Number(payload.sub), role: payload.role };
  } catch {
    return null;
  }
}

// shortcut: the token is stateless, so signing out drops the cookie but does not revoke it --
// a copied token stays valid until it expires. Add a session/denylist table if that matters.
export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
