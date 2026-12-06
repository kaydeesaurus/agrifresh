// M8 evidence, re-runnable: the profile, farm-detail and product-photo endpoints (Q41).
//   1. A signed-in user edits their own name, phone and email; a duplicate email is a field error.
//   2. A password change needs the current password, then the new one signs in; an admin can reset
//      another account's password through A7.
//   3. A farmer edits a farm they belong to and gets 404 on another farm.
//   4. A photo lands in public/images/products and becomes image_url.
// Every probe row and file is removed in the finally, so counts return to the seed baseline.
// Usage: npm run dev (in another shell), then  npm run profile:check
import { rm } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";
import { purgeCustomer } from "./fixtures.mjs";

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const DB = process.env.DB_NAME ?? "agrifresh";
const START_PASSWORD = "Password123!";
const NEW_PASSWORD = "Password456!";
const ADMIN_PASSWORD = "Password789!";

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};
const cookieOf = (res) => (res.headers.get("set-cookie") ?? "").split(";")[0];
const send = async (method, path, body, cookie) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await res.json().catch(() => null);
  return { status: res.status, payload, cookie: cookieOf(res) };
};

const root = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: DB,
  user: process.env.DB_SETUP_USER ?? "root",
  password: process.env.DB_SETUP_PASSWORD ?? "",
});

let customerId = null;
let productId = null;
let photoPath = null;
let farm = null;

try {
  // 1. Account details.
  const email = `profile-probe-${Date.now()}@example.test`;
  const registered = await send("POST", "/api/auth/register/customer", {
    email,
    password: START_PASSWORD,
    fullName: "Profile Probe",
    phone: "09170000000",
  });
  customerId = registered.payload?.user?.id ?? null;
  check("a throwaway customer is created and signed in", registered.status === 201 && customerId, `HTTP ${registered.status}`);
  let cookie = registered.cookie;

  const changed = await send(
    "PATCH",
    "/api/account",
    { fullName: "Profile Probe Jr", phone: "09171111111", email: `profile-probe-${Date.now()}@example.test` },
    cookie,
  );
  check(
    "A6 saves name, phone and email",
    changed.status === 200 &&
      changed.payload?.user?.fullName === "Profile Probe Jr" &&
      changed.payload?.user?.phone === "09171111111",
    `HTTP ${changed.status}`,
  );

  const duplicate = await send(
    "PATCH",
    "/api/account",
    { fullName: "Profile Probe Jr", phone: "09171111111", email: "customer0001@example.test" },
    cookie,
  );
  check(
    "a duplicate email is a field error",
    duplicate.status === 409 && duplicate.payload?.error?.fields?.email,
    `HTTP ${duplicate.status}`,
  );

  const wrong = await send(
    "PATCH",
    "/api/account",
    {
      fullName: "Profile Probe Jr",
      phone: "09171111111",
      email: changed.payload.user.email,
      currentPassword: "not-my-password",
      newPassword: NEW_PASSWORD,
    },
    cookie,
  );
  check(
    "a password change refuses a wrong current password",
    wrong.status === 400 && wrong.payload?.error?.fields?.currentPassword,
    `HTTP ${wrong.status}`,
  );

  const rotated = await send(
    "PATCH",
    "/api/account",
    {
      fullName: "Profile Probe Jr",
      phone: "09171111111",
      email: changed.payload.user.email,
      currentPassword: START_PASSWORD,
      newPassword: NEW_PASSWORD,
    },
    cookie,
  );
  check("a password change accepts the current password", rotated.status === 200, `HTTP ${rotated.status}`);

  const relogin = await send("POST", "/api/auth/login", {
    email: changed.payload.user.email,
    password: NEW_PASSWORD,
  });
  check("the new password signs in", relogin.status === 200, `HTTP ${relogin.status}`);
  cookie = relogin.cookie;

  // 2. Admin password reset (A7).
  const admin = await send("POST", "/api/auth/login", {
    email: "admin@agrifresh.test",
    password: START_PASSWORD,
  });
  const reset = await send(
    "PATCH",
    `/api/users/${customerId}`,
    {
      fullName: "Profile Probe Jr",
      phone: "09171111111",
      email: changed.payload.user.email,
      newPassword: ADMIN_PASSWORD,
    },
    admin.cookie,
  );
  check("A7 resets another account's password", reset.status === 200, `HTTP ${reset.status}`);
  const resetLogin = await send("POST", "/api/auth/login", {
    email: changed.payload.user.email,
    password: ADMIN_PASSWORD,
  });
  check("the reset password signs in", resetLogin.status === 200, `HTTP ${resetLogin.status}`);
  const shortReset = await send(
    "PATCH",
    `/api/users/${customerId}`,
    {
      fullName: "Profile Probe Jr",
      phone: "09171111111",
      email: changed.payload.user.email,
      newPassword: "short",
    },
    admin.cookie,
  );
  check(
    "A7 refuses a short password",
    shortReset.status === 400 && shortReset.payload?.error?.fields?.newPassword,
    `HTTP ${shortReset.status}`,
  );

  // 3. Farm details.
  const farmer = await send("POST", "/api/auth/login", {
    email: "farmer01@agrifresh.test",
    password: START_PASSWORD,
  });
  const session = await send("GET", "/api/auth/session", undefined, farmer.cookie);
  const farmId = session.payload?.farms?.[0]?.id;
  if (!farmId) throw new Error("farmer01 has no farm");
  const [[original]] = await root.query("SELECT name, address, phone FROM farms WHERE id = ?", [farmId]);
  farm = { id: farmId, ...original };

  const saved = await send(
    "PATCH",
    `/api/farms/${farmId}`,
    { name: `${original.name} Probe`, address: "Probe pickup address", phone: "09172222222" },
    farmer.cookie,
  );
  check(
    "F4 edits a farm the farmer belongs to",
    saved.status === 200 && saved.payload?.farm?.name === `${original.name} Probe`,
    `HTTP ${saved.status}`,
  );

  const [[other]] = await root.query(
    `SELECT id FROM farms WHERE id NOT IN
       (SELECT farm_id FROM farm_members WHERE user_id = (SELECT id FROM users WHERE email = 'farmer01@agrifresh.test'))
     ORDER BY id LIMIT 1`,
  );
  const foreign = await send(
    "PATCH",
    `/api/farms/${other.id}`,
    { name: "Nope", address: "Nope", phone: "Nope" },
    farmer.cookie,
  );
  check("another farm's id is 404", foreign.status === 404, `farm ${other.id} -> HTTP ${foreign.status}`);

  const invalid = await send(
    "PATCH",
    `/api/farms/${farmId}`,
    { name: "", address: "x", phone: "1" },
    farmer.cookie,
  );
  check(
    "an empty farm name is a field error",
    invalid.status === 400 && invalid.payload?.error?.fields?.name,
    `HTTP ${invalid.status}`,
  );

  // 4. Product photo.
  const created = await send(
    "POST",
    "/api/products",
    { farmId, name: `Photo Probe ${Date.now()}`, price: "1.00", unit: "kg", stockQty: 1 },
    farmer.cookie,
  );
  productId = created.payload?.id ?? null;
  check("a probe product is created", created.status === 201 && productId, `HTTP ${created.status}`);

  const form = new FormData();
  form.append(
    "photo",
    new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }),
    "probe.png",
  );
  const uploaded = await fetch(`${BASE}/api/products/${productId}/photo`, {
    method: "POST",
    headers: { cookie: farmer.cookie },
    body: form,
  });
  const photo = await uploaded.json().catch(() => null);
  photoPath = photo?.imageUrl ? path.join(process.cwd(), "public", photo.imageUrl) : null;
  check(
    "P3 stores the photo under /images/products",
    uploaded.status === 200 && photo?.imageUrl?.startsWith("/images/products/"),
    `HTTP ${uploaded.status} ${photo?.imageUrl ?? ""}`,
  );
  const [[stored]] = await root.query("SELECT image_url FROM products WHERE id = ?", [productId]);
  check("P3 points image_url at the upload", stored?.image_url === photo?.imageUrl, stored?.image_url);

  const rejectedForm = new FormData();
  rejectedForm.append("photo", new Blob(["text"], { type: "text/plain" }), "probe.txt");
  const rejected = await fetch(`${BASE}/api/products/${productId}/photo`, {
    method: "POST",
    headers: { cookie: farmer.cookie },
    body: rejectedForm,
  });
  check(
    "P3 refuses a non-image",
    rejected.status === 400 && (await rejected.json()).error?.fields?.photo,
    `HTTP ${rejected.status}`,
  );
} finally {
  if (farm) {
    await root.query("UPDATE farms SET name = ?, address = ?, phone = ? WHERE id = ?", [
      farm.name,
      farm.address,
      farm.phone,
      farm.id,
    ]);
  }
  if (photoPath) await rm(photoPath, { force: true });
  if (productId) await root.query("DELETE FROM products WHERE id = ?", [productId]);
  if (customerId) await purgeCustomer(root, customerId);
  await root.end();
}

if (failures > 0) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll checks passed.");
