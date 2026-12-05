import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { slotKeyIndex } from "../lib/booking-slot.js";
import { admin, doctor, localStack, patient, read, requestTo } from "./local-stack.mjs";

let stack;
let baseUrl;

function launchBrowser() {
  return chromium.launch({
    headless: true,
    ...(process.env.BROWSER_EXECUTABLE_PATH && { executablePath: process.env.BROWSER_EXECUTABLE_PATH }),
  });
}

before(async () => {
  stack = await localStack({ instances: 1 });
  [{ url: baseUrl }] = stack.apps;
  await read(await requestTo(baseUrl, "/api/users", { method: "POST", body: patient }), 201);
  const client = new MongoClient(stack.uri, { directConnection: true });
  try {
    await client.db().collection("appointments").createIndex({ bookingSlotKey: 1 }, slotKeyIndex);
    await client.db().collection("doctors").insertMany([
      { name: doctor.name, email: doctor.email, password: await bcrypt.hash(doctor.password, 10), slug: "smoke-doctor",
        specialization: "General physician", fees: "$50", availability: "Available", image: "/doctor.png" },
      ...Array.from({ length: 40 }, (_, index) => ({
        name: `Dr. Synthetic Page ${index}`, slug: `synthetic-page-${index}`, specialization: "Synthetic Specialty",
        fees: "$50", image: index === 0 ? "/imagegroup.avif" : "/doctor.png", createdAt: new Date("2024-01-01"),
      })),
    ]);
  } finally { await client.close(); }
}, { timeout: 60000 });

after(() => stack?.close());

for (const hostname of ["127.0.0.1", "localhost"]) {
  test(`Chrome ${hostname}: booking, verified role cookies, safe redirects, and logout`, async () => {
    const browser = await launchBrowser();
    try {
      const origin = new URL(baseUrl);
      origin.hostname = hostname;
      const browserOrigin = origin.origin;
      const context = await browser.newContext();
      await context.route("**/*", (route) =>
        route.request().url().startsWith(`${browserOrigin}/`) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.addInitScript(() => {
        localStorage.setItem("doctorToken", "old-doctor");
        sessionStorage.setItem("adminToken", "old-admin");
        localStorage.setItem("theme", "dark");
      });
      const bookingPath = "/doctors/smoke-doctor/book";
      await page.goto(`${browserOrigin}/doctors/smoke-doctor`);
      await page.getByRole("link", { name: "Book an appointment", exact: true }).click();
      await page.waitForURL((url) => url.origin === browserOrigin && url.pathname === "/login");
      assert.equal(new URL(page.url()).searchParams.get("next"), bookingPath);

      const booking = `${bookingPath}?from=directory`;
      await page.goto(`${browserOrigin}${booking}`);
      const loginUrl = new URL(page.url());
      assert.equal(loginUrl.origin, browserOrigin);
      assert.equal(loginUrl.pathname, "/login");
      assert.equal(loginUrl.searchParams.get("next"), booking);

      async function login(account, destination) {
        await page.locator('input[type="email"]').fill(account.email);
        await page.locator('input[type="password"]').fill(account.password);
        await page.getByRole("button", { name: "Login", exact: true }).click();
        await page.waitForURL(`${browserOrigin}${destination}`);
      }
      await login(patient, booking);
      await page.getByRole("heading", { name: "Reserve Visit" }).waitFor();
      await page.getByRole("button", { name: "Book Appointment", exact: true }).click();
      await page.getByLabel("Full Name").fill(patient.name);
      await page.getByLabel("Email").fill(patient.email);
      await page.getByLabel("Reason").fill("Browser booking fixture");
      const dateChoices = page.locator("form .slot-scroll").first().getByRole("button");
      let releaseOld;
      let markHeld;
      let held = false;
      let targetDate;
      const oldRequestHeld = new Promise((resolve) => { markHeld = resolve; });
      const oldResponseGate = new Promise((resolve) => { releaseOld = resolve; });
      await page.route((url) => url.origin === browserOrigin && url.pathname === "/api/appointments" &&
        Boolean(url.searchParams.get("slotDate")), async (route) => {
        const date = new URL(route.request().url()).searchParams.get("slotDate");
        if (!held) {
          held = true;
          markHeld();
          await oldResponseGate;
          await route.fulfill({ json: { date, clinicDate: date, slots: [], elapsedSlots: [], bookedSlots: [] } })
            .catch(() => null);
        } else {
          targetDate = date;
          await route.continue();
        }
      });
      await dateChoices.nth(3).click();
      await oldRequestHeld;
      await dateChoices.nth(hostname === "localhost" ? 2 : 1).click();
      const slot = hostname === "localhost" ? "10:00 AM" : "09:30 AM";
      await page.getByRole("button", { name: slot, exact: true }).waitFor();
      releaseOld();
      await page.getByRole("button", { name: slot, exact: true }).click();
      const bookingResponse = page.waitForResponse((response) =>
        response.url().endsWith("/api/appointments?scope=patient") &&
        response.request().method() === "POST");
      await page.getByRole("button", { name: "Confirm appointment", exact: true }).click();
      const booked = await bookingResponse;
      assert.equal(booked.status(), 201);
      assert.equal(booked.request().postDataJSON().date, targetDate);
      await page.locator(".form-status.success").getByText("Appointment booked successfully.").waitFor();

      await page.goto(`${browserOrigin}/doctor/login`);
      await login(doctor, "/doctor/dashboard");
      const outside = encodeURIComponent("https://outside.example.test");
      await page.goto(`${browserOrigin}/admin/login?next=${outside}`);
      await login(admin, "/admin/dashboard");
      await page.waitForFunction(() => !localStorage.getItem("doctorToken") && !sessionStorage.getItem("adminToken"));
      assert.deepEqual(await page.evaluate(() => ({
        local: Object.keys(localStorage).sort(),
        session: Object.keys(sessionStorage).sort(),
        readableAuth: /(?:patient|doctor|admin)Token=/.test(document.cookie),
      })), { local: ["theme"], session: [], readableAuth: false });
      const authCookies = () => context.cookies().then((cookies) =>
        cookies.filter(({ name }) => /^(patient|doctor|admin)Token$/.test(name)));
      const expected = ["adminToken", "doctorToken", "patientToken"];
      assert.deepEqual((await authCookies()).map(({ name }) => name).sort(), expected);
      assert.equal((await authCookies()).every(({ httpOnly, secure }) => httpOnly && secure), true);

      await page.getByRole("button", { name: "Logout" }).click();
      await page.waitForURL(`${browserOrigin}/admin/login`);
      assert.deepEqual((await authCookies()).map(({ name }) => name).sort(), ["doctorToken", "patientToken"]);

      await page.goto(`${browserOrigin}/doctor/dashboard`);
      await page.getByRole("button", { name: "Logout" }).click();
      await page.waitForURL(`${browserOrigin}/doctor/login`);
      assert.deepEqual((await authCookies()).map(({ name }) => name), ["patientToken"]);

      await page.goto(`${browserOrigin}/my-appointments`);
      await page.getByRole("button", { name: "Open profile menu" }).hover();
      await page.getByRole("button", { name: "Logout" }).click();
      await page.waitForURL(`${browserOrigin}/login`);
      assert.deepEqual(await authCookies(), []);
    } finally {
      await browser.close();
    }
  }, { timeout: 45000 });
}

test("Chrome: pending profile, admin approval, booking, suspension and appointment review", async () => {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    await context.route("**/*", (route) =>
      route.request().url().startsWith(baseUrl + "/") ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const fixture = { name: "Browser Lifecycle Doctor", email: "browser-lifecycle@example.test", password: doctor.password };
    const publicPath = "/doctors/browser-lifecycle-doctor";
    const statusLabel = (text) => page.getByText(text, { exact: true });
    const trigger = async (action, card) => {
      await card.getByRole("button", { name: action, exact: true }).click();
      await card.getByLabel("Reason for " + action.toLowerCase()).fill("Synthetic Chrome fixture: " + action.toLowerCase());
      await card.getByRole("button", { name: "Confirm " + action.toLowerCase(), exact: true }).click();
    };
    const signInBrowser = async (path, credentials, destination) => {
      await page.goto(baseUrl + path);
      await page.locator('input[type="email"]').fill(credentials.email);
      await page.locator('input[type="password"]').fill(credentials.password);
      await page.getByRole("button", { name: "Login", exact: true }).click();
      await page.waitForURL(baseUrl + destination);
    };

    await page.goto(baseUrl + "/doctors/smoke-doctor");
    await statusLabel("Verification not recorded").waitFor();
    await page.goto(baseUrl + "/doctor/signup");
    await page.getByLabel("Full name").fill(fixture.name);
    await page.getByLabel("Email").fill(fixture.email);
    await page.getByLabel("Password").fill(fixture.password);
    await page.getByRole("button", { name: "Create doctor account" }).click();
    await page.waitForURL(baseUrl + "/doctors/profile");
    await statusLabel("Pending verification").waitFor();
    await page.getByLabel("About").fill("Synthetic browser profile");
    await page.getByRole("button", { name: /save profile/i }).click();
    await page.locator(".form-status").getByText("Profile updated.", { exact: true }).waitFor();

    await page.goto(baseUrl + publicPath);
    await page.getByRole("heading", { name: "Doctor not found" }).waitFor();
    await signInBrowser("/admin/login", admin, "/admin/dashboard");
    await page.goto(baseUrl + "/admin/doctor-list");
    const card = page.locator(".doctor-admin-card").filter({ has: page.getByRole("heading", { name: fixture.name }) });
    await card.getByText("Pending verification", { exact: true }).waitFor();
    await trigger("Verify", card);
    await card.getByText("Approved by clinic admin", { exact: true }).waitFor();
    const toggle = async (state) => {
      const [response] = await Promise.all([
        page.waitForResponse((res) => /^\/api\/doctors\/[0-9a-f]+$/.test(new URL(res.url()).pathname) &&
          res.request().method() === "PATCH"),
        card.getByRole("checkbox", { name: "Available", exact: true }).click(),
      ]);
      assert.equal(response.status(), 200);
      await card.getByRole("checkbox", { name: "Available", exact: true, checked: state }).waitFor();
    };
    await toggle(false);
    await page.goto(baseUrl + publicPath);
    await statusLabel("Approved by clinic admin").waitFor();
    await statusLabel("Not available for booking.").waitFor();
    await page.goto(baseUrl + "/admin/doctor-list");
    await toggle(true);

    const bookPath = publicPath + "/book";
    await signInBrowser("/login?next=" + encodeURIComponent(bookPath), patient, bookPath);
    await page.getByRole("button", { name: "Book Appointment", exact: true }).click();
    await page.getByLabel("Full Name").fill(patient.name);
    await page.getByLabel("Email").fill(patient.email);
    await page.getByLabel("Reason").fill("Synthetic lifecycle visit");
    const [slotResponse] = await Promise.all([
      page.waitForResponse((res) => {
        const target = new URL(res.url());
        return target.pathname === "/api/appointments" && Boolean(target.searchParams.get("slotDate"));
      }),
      page.locator("form .slot-scroll").first().getByRole("button").nth(1).click(),
    ]);
    const availability = await slotResponse.json();
    assert.equal(slotResponse.status(), 200, availability.error);
    const open = availability.slots.filter((time) => !availability.bookedSlots.includes(time) && !availability.elapsedSlots.includes(time));
    assert.ok(open.length, `Synthetic appointment ${availability.date} had no open slots`);
    await page.locator(".slot-group-list button").filter({ hasText: new RegExp("^" + open[0] + "$") }).click();
    await page.getByRole("button", { name: "Confirm appointment", exact: true }).click();
    await page.locator(".form-status.success").getByText("Appointment booked successfully.").waitFor();

    await page.goto(baseUrl + "/admin/doctor-list");
    await trigger("Suspend", card);
    await card.getByText("Account: suspended", { exact: true }).waitFor();
    const role = await page.evaluate(() => fetch("/api/auth/session?role=doctor").then((res) => res.json()));
    assert.deepEqual(role, { role: null });
    await card.getByRole("link", { name: "View appointments" }).click();
    await page.getByRole("heading", { name: "Doctor Appointments" }).waitFor();
    await page.getByRole("row").filter({ hasText: fixture.name }).getByText(patient.name, { exact: true }).waitFor();

    await page.goto(baseUrl + publicPath);
    await page.getByRole("heading", { name: "Doctor not found" }).waitFor();
    await page.goto(baseUrl + "/doctors/profile");
    await page.waitForURL((url) => url.pathname === "/doctor/login");
    await page.locator('input[type="email"]').fill(fixture.email);
    await page.locator('input[type="password"]').fill(fixture.password);
    const denied = page.waitForResponse((res) => new URL(res.url()).pathname === "/api/doctors/login");
    await page.getByRole("button", { name: "Login", exact: true }).click();
    assert.equal((await denied).status(), 401);

    await page.goto(baseUrl + "/admin/doctor-list");
    await trigger("Reinstate", card);
    await card.getByText("Account: active", { exact: true }).waitFor();
    await signInBrowser("/doctor/login", fixture, "/doctor/dashboard");
  } finally {
    await browser.close();
  }
}, { timeout: 90000 });

test("Chrome: doctor search keeps filters and navigates distinct pages", async () => {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    await context.route("**/*", (route) => route.request().url().startsWith(baseUrl + "/") ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(baseUrl + "/doctors");
    await page.getByLabel("Search doctors").fill("Synthetic Page");
    await page.getByRole("button", { name: "Synthetic Specialty", exact: true }).click();
    const cards = page.locator(".doctor-card h3");
    await page.getByRole("heading", { name: /Dr\. Synthetic Page/ }).first().waitFor();
    const first = new Set(await cards.allTextContents());
    assert.equal(first.size, 18);
    await page.getByRole("button", { name: "Next page", exact: true }).click();
    await page.getByText("Page 2", { exact: true }).waitFor();
    await cards.first().waitFor();
    assert.ok((await cards.allTextContents()).every((name) => !first.has(name)));
    await page.getByRole("button", { name: "Previous page", exact: true }).click();
    await cards.first().waitFor();
    assert.deepEqual(new Set(await cards.allTextContents()), first);
    await page.getByLabel("Search doctors").fill("No matching synthetic clinician");
    await page.getByText("No doctors match your filters.", { exact: true }).waitFor();
  } finally {
    await browser.close();
  }
}, { timeout: 45000 });

test("Chrome: old profile images load and offline photo upload errors do not block editing", async () => {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    await context.route("**/*", (route) => route.request().url().startsWith(baseUrl + "/") ? route.continue() : route.abort());
    const page = await context.newPage();
    const reads = [];
    page.on("request", (entry) => {
      const url = new URL(entry.url());
      if (/^\/api\/(doctors|appointments)(\/|$)/.test(url.pathname)) reads.push(url.pathname + url.search);
    });
    await page.goto(baseUrl + "/doctors/synthetic-page-0");
    await page.getByRole("heading", { name: "Dr. Synthetic Page 0" }).waitFor();
    await page.waitForFunction(() => document.querySelector(".profile-photo-panel img")?.naturalWidth > 0);
    assert.deepEqual(reads, ["/api/doctors/synthetic-page-0?details=1"]);
    await page.goto(baseUrl + "/login");
    await page.locator('input[type="email"]').fill(patient.email);
    await page.locator('input[type="password"]').fill(patient.password);
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await page.waitForURL(baseUrl + "/appointments");
    await page.goto(baseUrl + "/profile");
    const input = page.locator('input[type="file"]');
    await input.setInputFiles({ name: "synthetic.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
    await page.getByRole("alert").getByText("Choose a JPEG, PNG, or WebP image up to 3 MiB.").waitFor();
    const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#336699" } }).png().toBuffer();
    await input.setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
    await page.getByRole("alert").getByText("Photo upload is unavailable. Please try again later.").waitFor();
    await page.getByLabel("Phone").fill("5550199");
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.locator(".form-status.success").getByText("Profile updated.", { exact: true }).waitFor();
  } finally {
    await browser.close();
  }
}, { timeout: 45000 });
