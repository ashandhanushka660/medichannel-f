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

test("global messages can be dismissed with a close button", () => {
  const block = APP.match(/function setAppMessage\(message, tone\) \{([\s\S]*?)\n  \}/);
  assert.ok(block, "setAppMessage was not found");
  assert.match(block[1], /aria-label", "Dismiss message"/);
  assert.match(block[1], /addEventListener\("click", \(\) => setAppMessage\(""\)\)/);
  assert.match(HTML, /id="app-session-warning"/);
});

test("multi-tab notice no longer tells users to use Incognito", () => {
  assert.doesNotMatch(APP, /Incognito/i);
  assert.doesNotMatch(APP, /session cookie was replaced/i);
});

test("chat errors are dismissible and offer a retry", () => {
  const block = APP.match(/function showChatNotice\(message, actions\) \{([\s\S]*?)\n  \}/);
  assert.ok(block, "showChatNotice was not found");
  assert.match(block[1], /aria-label", "Dismiss message"/);
  assert.match(block[1], /card\.remove\(\)/);
  assert.match(APP, /chatActionButton\("Retry"/);
});

test("a locked consultation room refreshes server status once before failing", () => {
  assert.match(APP, /async function refreshConsultationStatus/);
  assert.match(APP, /MC\.myAppointment\(appointmentId\)/);
  assert.match(APP, /MC\.doctorAppointments\(\{\}\)/);
  assert.match(APP, /locked && !settings\.retried/);
  assert.match(
    APP,
    /return loadChatHistory\(appointmentId, \{\s*retried: true,\s*force: true,\s*\}\);/
  );
});

test("locked and completed rooms never show the generic consultation error", () => {
  assert.match(APP, /function renderConsultWaiting\(appointment\)/);
  assert.match(APP, /!\["IN_CONSULTATION", "COMPLETED"\]\.includes\(current\.status\)/);
  assert.match(APP, /renderConsultWaiting\(current \|\| \{ appointmentId \}\)/);
  assert.doesNotMatch(
    APP,
    /message \+ " The doctor opens the room by starting the consultation/
  );
});

test("the consultation picker opens active rooms before closed transcripts", () => {
  assert.match(APP, /IN_CONSULTATION: 0,/);
  assert.match(APP, /COMPLETED: 3,/);
  assert.match(APP, /priority\[a\.status\] \?\? 9/);
});

test("consultation rooms keep ascending date and queue-number order", () => {
  assert.match(
    APP,
    /String\(a\.sessionDate \|\| ""\)\.localeCompare\(\s*String\(b\.sessionDate \|\| ""\)\s*\)/
  );
  assert.match(
    APP,
    /a\.startTime \|\| a\.sessionStartTime \|\| ""/
  );
  assert.match(APP, /\(a\.appointmentNumber \|\| 0\) - \(b\.appointmentNumber \|\| 0\)/);
});

test("both roles have a visible refresh button in the consultation view", () => {
  const consultIndex = HTML.indexOf('data-view="consult"');
  const refreshIndex = HTML.indexOf("data-consult-refresh");
  assert.ok(consultIndex >= 0 && refreshIndex > consultIndex);
  assert.match(HTML, /data-consult-refresh[\s\S]{0,240}>Refresh</);
  assert.match(APP, /async function refreshConsultationRoom/);
  assert.match(APP, /querySelector\("\[data-consult-refresh\]"\)/);
  assert.match(APP, /void refreshConsultationRoom\(\)/);
  assert.match(APP, /button\.disabled = true/);
  assert.match(APP, /await loadConsultationPicker\(\)/);
  assert.doesNotMatch(APP, /chatActionButton\("Refresh consultation status"/);
});

test("doctors get a next-patient action in the consultation window", () => {
  const consultIndex = HTML.indexOf('data-view="consult"');
  const nextIndex = HTML.indexOf("data-doctor-next-consult");
  assert.ok(consultIndex >= 0 && nextIndex > consultIndex);
  assert.match(
    HTML,
    /data-doctor-next-consult[\s\S]{0,320}data-doctor-next-label>Next patient<\/span>/
  );
  assert.match(
    HTML,
    /data-doctor-next-spinner[^>]*class="mc-spinner mc-spinner-light"[^>]*hidden/
  );
  assert.match(APP, /querySelector\("\[data-doctor-next-consult\]"\)/);
  assert.match(APP, /nextBtn\.hidden = !\(S && S\.role === "DOCTOR"\)/);
  assert.match(APP, /nextBtn\.disabled = !canAdvance/);
  assert.match(APP, /MC\.completeAndAdvance\(\s*appointment\.appointmentId\s*\)/);
});

test("the next-patient action stays in the doctor's toolbar after advancing", () => {
  assert.match(APP, /nextBtn\.hidden = !\(S && S\.role === "DOCTOR"\)/);
  assert.match(
    APP,
    /state\.consult\.appointment\.status === "IN_CONSULTATION"/
  );
  assert.match(APP, /state\.consult\.requestedId = result\.next\.appointmentId/);
  assert.match(APP, /state\.consult\.appointmentId = result\.next\.appointmentId/);
  assert.match(APP, /await refreshConsultationRoom\(\)/);
});

test("the next-patient action shows a loading wheel during the transition", () => {
  assert.match(
    APP,
    /const nextSpinner = nextBtn\.querySelector\("\[data-doctor-next-spinner\]"\)/
  );
  assert.match(APP, /const setNextLoading = \(loading\) => \{/);
  assert.match(APP, /if \(nextSpinner\) nextSpinner\.hidden = !loading/);
  assert.match(
    APP,
    /nextBtn\.setAttribute\("aria-busy", loading \? "true" : "false"\)/
  );
  assert.match(APP, /nextBtn\.disabled = true;\s*setNextLoading\(true\);/);
  assert.match(APP, /setNextLoading\(false\);\s*nextBtn\.disabled = !\(/);
  assert.match(HTML, /\.mc-spinner-light\{/);
});

test("stale status events cannot overwrite the newly opened consultation room", () => {
  assert.match(APP, /const eventId = String\(payload\.appointmentId \|\| id\)/);
  assert.match(APP, /const openId = String\(state\.consult\.appointment\.appointmentId \|\| id\)/);
  assert.match(APP, /if \(eventId !== openId\) return;/);
});

test("the next patient is opened in the same consultation window", () => {
  assert.match(APP, /state\.consult\.requestedId = result\.next\.appointmentId/);
  assert.match(APP, /state\.consult\.appointmentId = result\.next\.appointmentId/);
  assert.match(APP, /await refreshConsultationRoom\(\)/);
  assert.match(APP, /result\.paymentRequired/);
});

test("doctors still get a start action beside the locked chat message", () => {
  assert.match(APP, /id = "consult-room-control"/);
  assert.match(APP, /chatActionButton\("Start consultation"/);
});

test("booked and closed rooms never send unauthorised chat subscriptions", () => {
  const block = APP.match(/function subscribeConsultation\(appointment\) \{([\s\S]*?)\n  \}/);
  assert.ok(block, "subscribeConsultation was not found");
  const guard = block[1].indexOf('if (appointment.status !== "IN_CONSULTATION")');
  const firstTopic = block[1].indexOf('"/topic/appointments/" + id + "/chat"');
  assert.ok(guard >= 0, "missing non-active status guard");
  assert.ok(firstTopic >= 0, "missing chat topic");
  assert.ok(guard < firstTopic, "chat topics are subscribed before the status guard");
  assert.match(APP, /function startConsultationStatusPolling\(appointmentId\)/);
  assert.match(APP, /function stopConsultationStatusPolling\(\)/);
});

test("browser cache is busted after asset changes", () => {
  assert.match(HTML, /mediclinic-app(?:\.min)?\.js\?v=20261130d/);
  assert.match(HTML, /mediclinic-api\.js\?v=20261130d/);
});
