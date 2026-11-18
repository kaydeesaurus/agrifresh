// M2 evidence, re-runnable: role separation, the farm-scope refusal, the injection test.
// Usage: npm run dev   (in another shell), then  npm run auth:check
// Every write it attempts is refused, so row counts stay put.
const BASE = process.env.APP_URL ?? "http://localhost:3000";
const CUSTOMER = { email: "customer0001@example.test", password: "Password123!" };
const FARMER = { email: "farmer01@agrifresh.test", password: "Password123!" };

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};

const post = (path, body, cookie) =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body ?? {}),
  });

const get = (path, cookie) => fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {} });
const setCookie = (res) => (res.headers.get("set-cookie") ?? "").split(";")[0];

// 1. Injection: the payload is data, never SQL (FR-70, NFR-03).
const injected = await post("/api/auth/login", { email: "' OR 1=1 --", password: "x" });
check("injection in email is rejected", injected.status === 401, `HTTP ${injected.status}`);

// 2. Unknown email and wrong password are indistinguishable (FR-02).
const unknown = await post("/api/auth/login", { email: "nobody@example.test", password: "whatever" });
const wrong = await post("/api/auth/login", { email: CUSTOMER.email, password: "wrong-password" });
const [a, b] = [await unknown.json(), await wrong.json()];
check("unknown email is 401", unknown.status === 401);
check("wrong password is 401", wrong.status === 401);
check("both bodies are identical", JSON.stringify(a) === JSON.stringify(b), a.error?.code);

// 3. No session means no access.
const anonymous = await get("/api/auth/session");
check("session without a cookie is 401", anonymous.status === 401);

// 4. Customer signs in and reads their own session.
const asCustomer = await post("/api/auth/login", CUSTOMER);
const customerCookie = setCookie(asCustomer);
check("customer signs in", asCustomer.status === 200);
const session = await (await get("/api/auth/session", customerCookie)).json();
check("session reports the customer role", session.user?.role === "customer", session.user?.role);

// 5. App layer: a customer may not create a slot (farmer/admin endpoint).
const refused = await post(
  "/api/slots",
  { farmId: 1, type: "delivery", slotDate: "2030-01-01", startTime: "09:00", endTime: "12:00", capacity: 5, fee: 0 },
  customerCookie,
);
const refusedBody = await refused.json();
check("customer is refused at the app layer", refused.status === 403 && refusedBody.error?.code === "FORBIDDEN", `${refused.status} ${refusedBody.error?.code}`);

// 6. Farmer reaches the same endpoint but the body is validated.
const asFarmer = await post("/api/auth/login", FARMER);
const farmerCookie = setCookie(asFarmer);
check("farmer signs in", asFarmer.status === 200);
const invalid = await post("/api/slots", { farmId: 1, type: "delivery", slotDate: "tomorrow" }, farmerCookie);
check("farmer gets field errors, not a 403", invalid.status === 400, `HTTP ${invalid.status}`);

// 7. A5 hands the client farm id + name pairs, and another farm's id is 404 -- never 403, and
// nothing is written (FR-04). The id is chosen from the list, so a seed change cannot make this
// probe create a slot.
const farmerSession = await (await get("/api/auth/session", farmerCookie)).json();
check(
  "A5 lists the farmer's farms with names",
  farmerSession.farms?.length > 0 && farmerSession.farms.every((f) => f.id && f.name),
  JSON.stringify(farmerSession.farms),
);
const mine = new Set((farmerSession.farms ?? []).map((f) => f.id));
const otherFarm = Array.from({ length: 10 }, (_, i) => i + 1).find((id) => !mine.has(id));
const foreign = await post(
  "/api/slots",
  { farmId: otherFarm, type: "pickup", slotDate: "2031-01-01", startTime: "09:00", endTime: "12:00", capacity: 5, fee: 0 },
  farmerCookie,
);
check("another farm's id is 404", foreign.status === 404, `farm ${otherFarm} -> HTTP ${foreign.status}`);

// 8. S12 (Q38) sits behind the same gate: a customer is sent to their orders, and a farmer's page
// names only the farms that farmer belongs to.
const page = (path, cookie) => fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
const farmerPage = await page("/staff/slots", farmerCookie);
const farmerHtml = await farmerPage.text();
const farmerFarms = (farmerSession.farms ?? []).map((f) => f.name);
check(
  "S12 renders for the farmer with their own farms",
  farmerPage.status === 200 && farmerFarms.length > 0 && farmerFarms.every((name) => farmerHtml.includes(name)),
  `HTTP ${farmerPage.status}, farms ${farmerFarms.join(", ")}`,
);
const customerPage = await page("/staff/slots", customerCookie);
check(
  "S12 sends a customer to their orders",
  customerPage.status === 307 && customerPage.headers.get("location") === "/orders",
  `${customerPage.status} ${customerPage.headers.get("location")}`,
);

// 9. Signing out clears the cookie (A4). The token is stateless, so a copy taken before
// logout stays valid until it expires -- that is the documented trade-off, not a bug.
const out = await post("/api/auth/logout", {}, customerCookie);
check("logout is 204", out.status === 204);
const cleared = out.headers.get("set-cookie") ?? "";
check(
  "logout clears the session cookie",
  cleared.startsWith("agrifresh_session=;") && /expires=thu, 01 jan 1970/i.test(cleared),
  cleared,
);

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
