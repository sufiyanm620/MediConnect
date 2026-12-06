import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { slotKeyIndex } from "../lib/booking-slot.js";
import { admin, doctor, localStack, patient, read, requestTo, signIn } from "./local-stack.mjs";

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

      async function login(account, destination, view = page) {
        await view.locator('input[type="email"]').fill(account.email);
        await view.locator('input[type="password"]').fill(account.password);
        await view.getByRole("button", { name: "Login", exact: true }).click();
        await view.waitForURL(`${browserOrigin}${destination}`);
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
      const firstDevice = new Map((await authCookies()).map(({ name, value }) => [name, `${name}=${value}`]));
      const otherDevice = await browser.newContext();
      await otherDevice.route("**/*", (route) =>
        route.request().url().startsWith(`${browserOrigin}/`) ? route.continue() : route.abort());
      const otherPage = await otherDevice.newPage();
      await otherPage.goto(browserOrigin + "/login");
      await login(patient, "/appointments", otherPage);
      await otherPage.goto(browserOrigin + "/doctor/login");
      await login(doctor, "/doctor/dashboard", otherPage);
      const secondDeviceStillWorks = async (path) => {
        const result = await otherPage.evaluate((url) => fetch(url).then((response) => ({
          status: response.status, cache: response.headers.get("cache-control"),
        })), path);
        assert.equal(result.status, 200);
        assert.match(result.cache, /private, no-store/i);
      };

      await page.getByRole("button", { name: "Logout" }).click();
      await page.waitForURL(`${browserOrigin}/admin/login`);
      assert.deepEqual((await authCookies()).map(({ name }) => name).sort(), ["doctorToken", "patientToken"]);

      await page.goto(`${browserOrigin}/doctor/dashboard`);
      await page.getByRole("button", { name: "Logout" }).click();
      await page.waitForURL(`${browserOrigin}/doctor/login`);
      assert.deepEqual((await authCookies()).map(({ name }) => name), ["patientToken"]);
      await read(await requestTo(browserOrigin, "/api/doctors/me", { cookie: firstDevice.get("doctorToken") }), 401);
      await secondDeviceStillWorks("/api/doctors/me");

      await page.goto(`${browserOrigin}/my-appointments`);
      await page.getByRole("button", { name: "Open profile menu" }).hover();
      await page.getByRole("button", { name: "Logout" }).click();
      await page.waitForURL(`${browserOrigin}/login`);
      assert.deepEqual(await authCookies(), []);
      await read(await requestTo(browserOrigin, "/api/profile", { cookie: firstDevice.get("patientToken") }), 401);
      await secondDeviceStillWorks("/api/profile");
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
    await statusLabel("Listing approval pending").waitFor();
    await page.getByLabel("About").fill("Synthetic browser profile");
    await page.getByRole("button", { name: /save profile/i }).click();
    await page.locator(".form-status").getByText("Profile updated.", { exact: true }).waitFor();

    await page.goto(baseUrl + publicPath);
    await page.getByRole("heading", { name: "Doctor not found" }).waitFor();
    await signInBrowser("/admin/login", admin, "/admin/dashboard");
    await page.goto(baseUrl + "/admin/doctor-list");
    const card = page.locator(".doctor-admin-card").filter({ has: page.getByRole("heading", { name: fixture.name }) });
    await card.getByText("Listing approval pending", { exact: true }).waitFor();
    await trigger("Approve listing", card);
    await card.getByText("Listing approved by clinic admin", { exact: true }).waitFor();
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
    await statusLabel("Listing approved by clinic admin").waitFor();
    await statusLabel("Listing approval does not confirm a medical licence.").waitFor();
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

test("Chrome: dashboard appointment controls work at mobile and desktop widths", { timeout: 180000 }, async (t) => {
  const browser = await launchBrowser();
  const client = new MongoClient(stack.uri, { directConnection: true });
  const request = (path, options) => requestTo(baseUrl, path, options);
  try {
    const [doctorCookie, adminCookie] = await Promise.all([
      signIn(request, "/api/doctors/login", doctor, "doctorToken"),
      signIn(request, "/api/admin/login", admin, "adminToken"),
    ]);
    const db = client.db();
    const doctorRecord = await db.collection("doctors").findOne({ email: doctor.email }, { projection: { _id: 1 } });
    const user = await db.collection("users").findOne({ email: patient.email }, { projection: { _id: 1 } });
    const doctorId = String(doctorRecord._id);
    const date = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

    for (const [index, width] of [320, 375, 390, 430, 768, 1440].entries()) {
      await t.test(`${width}px`, async () => {
        const mobile = width < 900;
        const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile });
        await context.route("**/*", (route) =>
          route.request().url().startsWith(baseUrl + "/") ? route.continue() : route.abort());
        try {
          await context.addCookies([doctorCookie, adminCookie].map((cookie) => {
            const [name, value] = cookie.split("=");
            return { name, value, url: baseUrl, httpOnly: true, secure: true, sameSite: "Lax" };
          }));
          const fixtures = ["Doctor approve and complete", "Doctor reject", "Admin approve", "Admin reject"]
            .map((label, row) => ({
              name: `Synthetic ${label} ${width}`, userId: String(user._id), email: patient.email,
              doctor: doctor.name, doctorId, fees: "$50", status: "pending",
              date: date(20 + index), time: ["09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM"][row],
              createdAt: new Date(),
            }));
          const appointments = db.collection("appointments");
          const { insertedIds } = await appointments.insertMany(fixtures);
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          page.setDefaultTimeout(8000);
          const open = async (path, label, fixtureIndex) => {
            const role = path.split("/")[1];
            await page.goto(`${baseUrl}/${role}/dashboard`);
            const nav = page.getByRole("navigation", { name: `${role} dashboard`, exact: true });
            const appointmentsLink = nav.getByRole("link", { name: "Appointments", exact: true });
            if (mobile) await appointmentsLink.tap();
            else await appointmentsLink.click();
            await page.waitForURL(baseUrl + path);
            const table = page.getByRole("region", { name: label });
            await table.getByRole("row").filter({ hasText: fixtures[fixtureIndex].name }).waitFor();
            const labels = await nav.getByRole("link").evaluateAll((links) => links.map((link) => {
              const range = document.createRange();
              range.selectNodeContents(link.lastElementChild);
              const text = range.getBoundingClientRect();
              const bounds = link.getBoundingClientRect();
              return { label: link.textContent.trim(), left: bounds.left, right: bounds.right,
                textLeft: text.left, textRight: text.right, gap: getComputedStyle(link).columnGap };
            }));
            assert.deepEqual(await page.evaluate(() => ({
              viewport: document.documentElement.clientWidth,
              document: document.documentElement.scrollWidth,
            })), { viewport: width, document: width }, JSON.stringify({ role, labels }));
            const overflowed = labels.filter(({ left, right, textLeft, textRight }) => textLeft < left || textRight > right);
            assert.deepEqual(overflowed, [], `${role} sidebar labels must fit within their links`);
            if (mobile) {
              assert.ok(await table.evaluate((element) => getComputedStyle(element).overflowX === "auto" &&
                element.scrollWidth > element.clientWidth), `${role} table must still scroll internally`);
            }
            return table;
          };
          async function swipeToActions(table, firstAction) {
            await table.scrollIntoViewIfNeeded();
            const cdp = await context.newCDPSession(page);
            try {
              let moved = false;
              for (let attempt = 0; attempt < 10; attempt++) {
                const box = await table.boundingBox();
                const button = await firstAction.boundingBox();
                if (button.x + button.width <= box.x + box.width - 2 && button.x >= box.x + 2) return moved;
                const y = box.y + 32;
                const from = box.x + box.width - 18;
                const to = box.x + 18;
                const previous = await table.evaluate((node) => node.scrollLeft);
                await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] });
                for (let n = 1; n <= 8; n++) {
                  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from + (to - from) * n / 8, y }] });
                }
                await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
                const handle = await table.elementHandle();
                await page.waitForFunction(([node, last]) => node.scrollLeft > last, [handle, previous], { timeout: 3000 });
                moved = true;
              }
              assert.fail("The real swipe did not bring appointment actions into the scroll region");
            } finally { await cdp.detach(); }
          }
          async function transition(table, rowIndex, role, action, expected, input = "pointer") {
            const row = table.getByRole("row").filter({ hasText: fixtures[rowIndex].name });
            const button = row.getByRole("button", { name: action, exact: true });
            await button.waitFor();
            if (input === "keyboard") {
              await table.focus();
              for (let step = 0; step < 50 && !(await button.evaluate((node) => node === document.activeElement)); step++) {
                await page.keyboard.press("Tab");
              }
              assert.ok(await button.evaluate((node) => node === document.activeElement), "button must be reachable by Tab");
            }
            const saved = page.waitForResponse((response) => {
              const url = new URL(response.url());
              return url.pathname === "/api/appointments" && url.searchParams.get("scope") === role &&
                response.request().method() === "PATCH";
            });
            if (input === "keyboard") await page.keyboard.press("Enter");
            else if (mobile) await button.tap();
            else await button.click();
            const response = await saved;
            assert.equal(response.status(), 200);
            assert.equal((await response.json()).appointment.status, expected);
            assert.equal((await appointments.findOne({ _id: insertedIds[rowIndex] })).status, expected);
          }
          async function capture(role) {
            if (width === 390 && process.env.BROWSER_SCREENSHOT_DIR) {
              await page.evaluate(() => window.scrollTo(0, 0));
              await page.screenshot({ path: `${process.env.BROWSER_SCREENSHOT_DIR}/after-${role}-390.png`, animations: "disabled" });
            }
          }
          const doctorTable = await open("/doctor/appointments", "Doctor appointment table", 0);
          if (mobile) {
            assert.ok(await swipeToActions(doctorTable, doctorTable.getByRole("row").filter({ hasText: fixtures[0].name })
              .getByRole("button", { name: "Approve" })));
          }
          await capture("doctor");
          await transition(doctorTable, 0, "doctor", "Approve", "approved");
          await transition(doctorTable, 0, "doctor", "Complete", "completed", "keyboard");
          await transition(doctorTable, 1, "doctor", "Reject", "rejected");

          const adminTable = await open("/admin/appointments", "Admin appointment table", 2);
          if (mobile) {
            await swipeToActions(adminTable, adminTable.getByRole("row").filter({ hasText: fixtures[2].name })
              .getByRole("button", { name: "Approve" }));
          }
          await capture("admin");
          await transition(adminTable, 2, "admin", "Approve", "approved");
          await transition(adminTable, 3, "admin", "Reject", "rejected", "keyboard");
          assert.deepEqual(errors, []);
        } finally { await context.close(); }
      });
    }
  } finally {
    try { await browser.close(); } finally { await client.close(); }
  }
});

test("Chrome: old images load, private patient uploads are disabled, and doctor upload errors do not block edits", async () => {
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
    await page.getByText("New patient photos are unavailable.").waitFor();
    assert.equal(await page.locator('input[type="file"]').count(), 0);
    assert.equal(await page.getByLabel("Profile image URL").count(), 0);
    await page.getByLabel("Phone").fill("5550199");
    await page.getByRole("button", { name: "Save profile", exact: true }).click();
    await page.locator(".form-status.success").getByText("Profile updated.", { exact: true }).waitFor();

    await page.goto(baseUrl + "/doctor/login");
    await page.locator('input[type="email"]').fill(doctor.email);
    await page.locator('input[type="password"]').fill(doctor.password);
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await page.waitForURL(baseUrl + "/doctor/dashboard");
    await page.goto(baseUrl + "/doctors/profile");
    const input = page.locator('input[type="file"]');
    await input.setInputFiles({ name: "synthetic.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
    await page.getByRole("alert").getByText("Choose a JPEG, PNG, or WebP image up to 3 MiB.").waitFor();
    const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#336699" } }).png().toBuffer();
    await input.setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
    await page.getByRole("alert").getByText("Photo upload is unavailable. Please try again later.").waitFor();
    await page.getByLabel("About").fill("Synthetic doctor profile edit.");
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.locator(".form-status.success").getByText("Profile updated.", { exact: true }).waitFor();
  } finally {
    await browser.close();
  }
}, { timeout: 45000 });

test("Chrome: factual homepage and doctor profile; appointment feedback stays private", { timeout: 45000 }, async () => {
  const client = new MongoClient(stack.uri, { directConnection: true });
  const visitDate = "2025-02-15";
  try {
    const db = client.db();
    const [user, clinician] = await Promise.all([
      db.collection("users").findOne({ email: patient.email }, { projection: { _id: 1 } }),
      db.collection("doctors").findOne({ email: doctor.email }, { projection: { _id: 1 } }),
    ]);
    await db.collection("appointments").insertOne({
      userId: String(user._id), name: patient.name, email: patient.email, doctor: doctor.name,
      doctorId: String(clinician._id), date: visitDate, time: "11:30 AM", status: "completed", createdAt: new Date(),
    });
  } finally { await client.close(); }
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    await context.route("**/*", (route) =>
      route.request().url().startsWith(baseUrl + "/") ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(baseUrl + "/");
    await page.getByRole("heading", { name: "Doctor directory and appointment requests" }).waitFor();
    assert.doesNotMatch(await page.locator("main").innerText(),
      /AI-powered|AI assistant|96%|10k\+|Aisha Khan|Nikita Rao|trusted by care teams/i);
    await page.goto(baseUrl + "/login");
    await page.locator('input[type="email"]').fill(patient.email);
    await page.locator('input[type="password"]').fill(patient.password);
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await page.waitForURL(baseUrl + "/appointments");
    await page.goto(baseUrl + "/my-appointments");
    await page.getByRole("button", { name: "Completed", exact: true }).click();
    await page.locator(".appointment-row").filter({ hasText: visitDate }).getByRole("button", { name: "Details" }).click();
    const save = page.getByRole("button", { name: "Save private feedback" });
    assert.equal(await save.isDisabled(), true);
    await page.getByLabel("Rating", { exact: true }).selectOption("4");
    const privateText = "Synthetic private feedback about a demo visit.";
    await page.getByLabel("Private feedback (optional)", { exact: true }).fill(privateText);
    await save.click();
    await page.getByText("Private feedback saved.", { exact: true }).waitFor();
    await page.goto(baseUrl + "/doctors/smoke-doctor");
    await page.getByText("Listing approval does not confirm a medical licence.").waitFor();
    assert.doesNotMatch(await page.locator("main").innerText(), /patient reviews|average rating|synthetic private feedback/i);
  } finally { await browser.close(); }
});
