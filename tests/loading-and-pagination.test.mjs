import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

const APP = read("public/mediclinic-app.js");
const HTML = read("public/mediclinic-system.html");
const NOTICES = read("src/app/notices/page.tsx");
const AUDIT = read("src/app/admin/audit-logs/page.tsx");
const APPOINTMENTS = read("src/app/appointments/page.tsx");
const DOCTORS = read("src/components/doctors/doctor-search.tsx");
const SPINNER = read("src/components/common/loading-indicator.tsx");
const CSS = read("src/app/globals.css");

test("static app shows a turning circular wheel with loading text", () => {
  assert.match(APP, /function spinnerNode\(small\)/);
  assert.match(APP, /function loadingNode\(message, small\)/);
  assert.match(APP, /setLoadingStatus\(status, "Loading available sessions…"\)/);
  assert.match(HTML, /\.mc-spinner\{[^}]*border-radius:50%;animation:app-spin/);
});

test("static lists and paged requests use 25 records per page", () => {
  assert.match(APP, /const pageSize = 25;/);
  assert.match(APP, /size: 25,/);
  assert.match(APP, /pageSize: 25,/)
  assert.doesNotMatch(APP, /const pageSize = (?:5|6|10);/);
  assert.doesNotMatch(APP, /size: (?:5|6|10),/);
});

test("static post-load status reports Loaded or No data only when empty", () => {
  assert.match(APP, /function setLoadedStatus\(node, count, noun, emptyMessage, prefix\)/);
  assert.match(APP, /"No data — "/);
  assert.match(APP, /"Loaded " \+ total \+ " " \+ noun/);
});

test("Next.js lists request 25 records per page", () => {
  assert.match(NOTICES, /const PAGE_SIZE = 25;/);
  assert.match(AUDIT, /const PAGE_SIZE = 25;/);
  assert.match(APPOINTMENTS, /const APPOINTMENT_PAGE_SIZE = 25;/);
  assert.match(DOCTORS, /const PAGE_SIZE = 25;/);
});

test("Next.js loading and empty states use the shared spinner and status", () => {
  assert.match(SPINNER, /className=\{small \? "mc-spinner mc-spinner-sm" : "mc-spinner"\}/);
  assert.match(CSS, /@keyframes mc-spin/);
  assert.match(NOTICES, /<LoadingIndicator label="Loading notices\.\.\." \/>/);
  assert.match(NOTICES, /<DataStatus[\s\S]*count=\{notices\.length\}/);
  assert.match(DOCTORS, /<LoadingIndicator label="Loading doctors\.\.\." \/>/);
  assert.match(AUDIT, /<DataStatus[\s\S]*count=\{logs\.length\}/);
});

test("every in-progress static status renders the circular wheel", () => {
  assert.match(APP, /const LOADING_TEXT = \/\^\(\?:loading\|creating\|saving\|publishing/);
  assert.match(APP, /if \(!isError && LOADING_TEXT\.test\(next\)\) \{/);
  assert.doesNotMatch(APP, /textContent = "Loading[^"]*…"/);
  assert.match(HTML, /\.mc-global-loading,\.mc-route-loading\{position:fixed/);
});

test("static app shows route transitions and a global request wheel", () => {
  assert.match(APP, /function installGlobalLoadingIndicator\(\)/);
  assert.match(APP, /window\.fetch = function \(\.\.\.args\)/);
  assert.match(APP, /installGlobalLoadingIndicator\(\);/);
  assert.match(APP, /function setRouteLoading\(title\)/);
  assert.match(APP, /setRouteLoading\(view\.dataset\.title \|\| "page"\)/);
  assert.match(APP, /requestAnimationFrame\(\(\) => setRouteLoading\(null\)\)/);
});

test("initial static placeholders already contain a wheel", () => {
  for (const label of [
    "Loading hospital doctors…",
    "Loading sessions…",
    "Loading available sessions…",
    "Loading today’s appointments…",
    "Loading audit log…",
  ]) {
    const index = HTML.indexOf(label);
    assert.notEqual(index, -1, `missing placeholder: ${label}`);
    const before = HTML.slice(Math.max(0, index - 200), index);
    assert.match(before, /mc-spinner/, `placeholder without wheel: ${label}`);
  }
});

test("Next.js root route fallback and global request wheel exist", () => {
  const ROUTE = read("src/app/loading.tsx");
  const GLOBAL = read("src/components/common/global-loading.tsx");
  const LAYOUT = read("src/app/layout.tsx");
  const API = read("src/lib/api.ts");

  assert.match(ROUTE, /export default function Loading\(\)/);
  assert.match(ROUTE, /<LoadingIndicator label="Loading page…" \/>/);
  assert.match(GLOBAL, /"use client"/);
  assert.match(GLOBAL, /mc:request-start/);
  assert.match(GLOBAL, /<Spinner small \/>/);
  assert.match(LAYOUT, /<GlobalLoading \/>/);
  assert.match(API, /window\.dispatchEvent\(new Event\("mc:request-start"\)\)/);
  assert.match(API, /window\.dispatchEvent\(new Event\("mc:request-end"\)\)/);
});
