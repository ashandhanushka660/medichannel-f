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
const CONFIG = readFileSync(
  new URL("../next.config.ts", import.meta.url),
  "utf8"
);

function section(view) {
  const start = HTML.indexOf(`<section data-view="${view}"`);
  assert.ok(start >= 0, `${view} section was not found`);
  const end = HTML.indexOf("<section data-view=", start + 1);
  return HTML.slice(start, end < 0 ? HTML.length : end);
}

function bootScript() {
  const start = HTML.indexOf("<script>");
  const end = HTML.indexOf("</script>", start);
  return HTML.slice(start, end);
}

test("pre-paint boot script filters role links before the first paint", () => {
  const boot = bootScript();
  assert.match(boot, /sessionStorage\.getItem\("mc_tab_user"\)/);
  assert.match(boot, /document\.querySelectorAll\("\[data-roles\]"\)\.forEach/);
  assert.match(boot, /raw\.indexOf\("GUEST"\)>=0/);
  assert.match(boot, /link\.hidden=/);
  assert.match(boot, /document\.querySelectorAll\("\[data-guest-only\]"\)\.forEach/);
  assert.match(boot, /item\.hidden=!!role/);

  // The role pass must complete before the nav is revealed and before the
  // app-ready flag that paints the views.
  assert.ok(
    boot.indexOf('dataset.navReady="true"') < boot.indexOf('dataset.appReady="true"'),
    "nav must be ready before app-ready"
  );
});

test("CSP hashes are still generated from the HTML inline scripts", () => {
  assert.match(CONFIG, /inlineScriptHashes/);
  assert.match(CONFIG, /<script\(\?\!\[\^>\]\*\\bsrc=\)/);
  assert.match(CONFIG, /createHash\("sha256"\)/);
});

test("CSS hides role and guest-only items until nav readiness", () => {
  assert.match(
    HTML,
    /body:not\(\[data-nav-ready="true"\]\) \[data-roles\],body:not\(\[data-nav-ready="true"\]\) \[data-guest-only\]\{visibility:hidden!important\}/
  );
  assert.match(HTML, /<body data-app-ready="true">/);
});

test("render applies authoritative roles then reveals the navigation", () => {
  const rolesPass = APP.indexOf('document.querySelectorAll("[data-roles]")');
  const navReady = APP.indexOf('document.body.dataset.navReady = "true"');
  assert.ok(rolesPass >= 0 && navReady > rolesPass, "render must reveal nav after role filtering");
  assert.match(APP, /function hydrateDismissibleNotices\(\)/);
});

test("guest directory shows a large red permanent Welcome Guest banner above the hero", () => {
  const doctors = section("doctors");
  const banner = doctors.indexOf("Welcome Guest");
  const hero = doctors.indexOf('aria-labelledby="directory-heading"');
  assert.ok(banner >= 0 && hero > banner, "banner must appear above the directory hero");

  const bannerMarkup = doctors.slice(Math.max(0, banner - 500), banner + 400);
  assert.match(bannerMarkup, /data-guest-only class="[^"]*border-2 border-rose-300 bg-rose-50/);
  assert.match(bannerMarkup, /text-3xl font-extrabold text-rose-800">Welcome Guest/);
  assert.doesNotMatch(bannerMarkup, /data-dismissible-notice/);
  assert.doesNotMatch(bannerMarkup, /pr-9/);
  assert.match(bannerMarkup, /You’re browsing the hospital doctor directory\. Log in to book a session\./);
});

test("staff accounts and doctor patient list carry their informational notices", () => {
  const admin = section("admin");
  assert.match(admin, /data-dismissible-notice="admin-staff-accounts"/);
  assert.match(
    admin,
    /you can edit, deactivate, reset password and delete accounts here\./
  );

  const doctor = section("doctor");
  assert.match(doctor, /data-dismissible-notice="doctor-patient-list"/);
  assert.match(
    doctor,
    /you can view the patients’ sessions and accept or decline them\./
  );
});
