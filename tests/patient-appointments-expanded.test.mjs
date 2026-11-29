import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const APP = readFileSync(
  new URL("../public/mediclinic-app.js", import.meta.url),
  "utf8"
);
const HTML = readFileSync(
  new URL("../public/mediclinic-system.html", import.meta.url),
  "utf8"
);

function section(view) {
  const start = HTML.indexOf(`<section data-view="${view}"`);
  assert.ok(start >= 0, `${view} section was not found`);
  const end = HTML.indexOf("<section data-view=", start + 1);
  return HTML.slice(start, end < 0 ? HTML.length : end);
}

test("live queue circle is solid red through a custom class and inline style", () => {
  assert.match(
    HTML,
    /\.mc-live-queue-circle\{background-color:#ff0000!important;border-color:#ff0000!important;color:#fff!important\}/
  );
  assert.match(APP, /function renderQueueStripInto\(strip, patientNumber, liveNumber\)/);
  assert.match(APP, /mc-live-queue-circle/);
  assert.match(APP, /background-color:#ff0000;border-color:#ff0000;color:#fff/);
  assert.doesNotMatch(APP, /bg-rose-500/);
  assert.match(
    HTML,
    /\.mc-patient-queue-circle\{background-color:#2563eb!important/
  );
});

test("miniature queue strips use the same solid red live circle", () => {
  const start = APP.indexOf("function miniQueueStripHTML(liveNumber, emphasis = false) {");
  const end = APP.indexOf("\n  function ", start + 1);
  const fn = APP.slice(start, end < 0 ? APP.length : end);
  assert.match(fn, /mc-live-queue-circle/);
  assert.match(fn, /style="background-color:#ff0000;border-color:#ff0000;color:#fff"/);
  assert.doesNotMatch(fn, /bg-rose-500/);
});

test("appointment records are rendered first, directly under the heading", () => {
  const appointments = section("appointments");
  const heading = appointments.indexOf("Your visits, past and upcoming");
  const records = appointments.indexOf("data-appointments-list");
  const notice = appointments.indexOf('data-dismissible-notice="appointments-clear-history"');
  const help = appointments.indexOf("You can cancel an unpaid appointment until three hours");
  assert.ok(heading >= 0 && records > heading, "records must follow the heading");
  assert.ok(notice > records, "clear-history notice must sit below the records");
  assert.ok(help > records, "help text must sit below the records");
  assert.doesNotMatch(appointments, /<table class="rt">/);
  assert.match(appointments, /data-appointments-list class="grid gap-3"/);
});

test("appointments render expanded full-detail cards", () => {
  const start = APP.indexOf("function renderAppointments(list) {");
  const end = APP.indexOf("function actionButton(label, tone, name, id) {", start);
  const fn = APP.slice(start, end);
  assert.match(fn, /document\.querySelector\("\[data-appointments-list\]"\)/);
  assert.match(fn, /el\(\s*"article",/);
  assert.match(fn, /const pageSize = 20;/);
  for (const label of [
    "Booking ref ",
    "Queue number",
    "Session date",
    "Start time",
    "Allocated slot",
    "Booked at",
    "Visit type",
    "Payment",
    "Visit timeline",
    "Reason for visit",
  ]) {
    assert.ok(fn.includes(`"${label}"`) || fn.includes(`"${label.trim()}"`), `missing detail: ${label}`);
  }
  assert.match(fn, /appointment\.cancellationReason/);
  assert.match(fn, /appointment\.status === "NO_SHOW"/);
  assert.match(fn, /renderAppointmentsPagination\(allItems\.length\)/);
});

test("only active appointment records show a live queue strip", () => {
  const start = APP.indexOf("function renderAppointments(list) {");
  const end = APP.indexOf("function actionButton(label, tone, name, id) {", start);
  const fn = APP.slice(start, end);
  assert.match(fn, /if \(isActiveAppointment\(appointment\)\) \{/);
  assert.match(fn, /strip\.dataset\.appointmentQueueStrip = "";/);
  assert.match(fn, /strip\.dataset\.queueStrip = "";/);
  assert.match(fn, /renderQueueStripInto\(strip, appointment\.appointmentNumber, live\)/);
  const guard = fn.indexOf("if (isActiveAppointment(appointment)) {");
  const strip = fn.indexOf("strip.dataset.appointmentQueueStrip");
  assert.ok(guard >= 0 && strip > guard, "queue strip must be inside the active guard");
});

test("poll and WS updates refresh per-record queue strips", () => {
  assert.match(
    APP,
    /state\.sessionQueues\[current\.sessionId\] = \{\s*nowServing: summary\.nowServing,/
  );
  assert.match(APP, /cached\.nowServing = liveNumber;/);
  assert.equal((APP.match(/updateAppointmentQueueStrips\(liveNumber\);/g) || []).length, 2);
});

test("informational notices are dismissible for the tab session only", () => {
  const tagged = HTML.match(/data-dismissible-notice="[^"]+"/g) || [];
  assert.deepEqual(
    tagged.sort(),
    [
      'data-dismissible-notice="admin-staff-accounts"',
      'data-dismissible-notice="appointments-clear-history"',
      'data-dismissible-notice="booking-queue-info"',
      'data-dismissible-notice="consult-readonly"',
      'data-dismissible-notice="doctor-clear-history"',
      'data-dismissible-notice="doctor-patient-list"',
      'data-dismissible-notice="manager-create-password"',
    ].sort()
  );
  assert.match(section("admin"), /data-dismissible-notice="admin-staff-accounts"/);

  assert.match(APP, /function hydrateDismissibleNotices\(\)/);
  assert.match(APP, /"mc_notice_dismissed_" \+ key/);
  assert.match(APP, /setAttribute\("aria-label", "Dismiss message"\)/);
  assert.match(APP, /sessionStorage\.getItem\(storageKey\)/);
  assert.match(APP, /sessionStorage\.setItem\(storageKey, "1"\)/);
  assert.match(APP, /setupPublicScrollReveals\(\);\s*hydrateDismissibleNotices\(\);/);
  assert.doesNotMatch(APP, /ensureNoticesNav/);
});
