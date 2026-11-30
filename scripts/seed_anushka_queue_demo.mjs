/**
 * Live demo seeder for Dr Anushka Liyanage's 10-patient online queue.
 *
 * Creates/replaces one ONLINE session and books patient1..patient10 as
 * separate patients so their appointment numbers are #1..#10 in strict order.
 * Every account is expected/created with the same demo password.
 *
 * Tokens and passwords are never printed or written to disk. Set
 * ADVANCE_ALL=true to call complete-and-advance nine times after seeding and
 * verify the queue reaches patient10.
 */
const BASE_URL =
  process.env.BASE_URL ||
  "https://evening-plains-20028-0ce7ee55df0f.herokuapp.com/api/v1";

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "Password@123";
const ADMIN_EMAIL =
  process.env.ADMIN_EMAIL || "admin@medichannel.demo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || DEMO_PASSWORD;
const DOCTOR_EMAIL =
  process.env.DOCTOR_EMAIL || "anushka.liyanage@medichannel.demo";
const DOCTOR_FIRST_NAME = "Anushka";
const DOCTOR_LAST_NAME = "Liyanage";

const SESSION_DATE = process.env.SESSION_DATE || "2026-12-01";
const START_TIME = process.env.START_TIME || "07:00:00";
const END_TIME = process.env.END_TIME || "11:00:00";
const PERIOD = process.env.PERIOD || "MORNING";
const MAX_APPOINTMENTS = Number(process.env.MAX_APPOINTMENTS || 10);
const PATIENT_COUNT = Number(process.env.PATIENT_COUNT || 10);
const ADVANCE_ALL = process.env.ADVANCE_ALL === "true";

function safeMessage(body) {
  if (body && typeof body === "object") {
    return String(
      body.message || body.error || body.detail || "Request was rejected."
    );
  }
  return "Request was rejected.";
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    const error = new Error(
      `${options.method || "GET"} ${path} -> HTTP ${response.status}: ${safeMessage(body)}`
    );
    error.status = response.status;
    error.body = body;
    throw error;
  }

  return body;
}

async function login(email, password) {
  const body = await api("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  if (!body || !body.accessToken) {
    throw new Error(`Login failed for ${email}.`);
  }
  return body.accessToken;
}

function patientEmail(number) {
  return `patient${number}@medichannel.demo`;
}

async function ensurePatientAccount(number, adminToken) {
  const email = patientEmail(number);
  try {
    return await login(email, DEMO_PASSWORD);
  } catch (error) {
    if (error.status !== 401 && error.status !== 404) throw error;
  }

  await api("/admin/users", {
    method: "POST",
    token: adminToken,
    body: {
      role: "CUSTOMER",
      email,
      password: DEMO_PASSWORD,
      confirmPassword: DEMO_PASSWORD,
      firstName: "Patient",
      lastName: String(number),
    },
  });
  return login(email, DEMO_PASSWORD);
}

async function ensurePatientProfile(number, token) {
  let existing = null;
  try {
    existing = await api("/patients/me", { token });
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  const payload = {
    firstName: "Patient",
    lastName: String(number),
    phone: `07712345${String(10 + number)}`,
    nic: `199${String(number).padStart(2, "0")}654321V`,
    dateOfBirth: `1990-01-${String(number).padStart(2, "0")}`,
    gender: number % 2 === 0 ? "FEMALE" : "MALE",
    address: "Lanka Care Hospital online consultation demo",
  };

  if (existing && existing.id) {
    await api("/patients/me", { method: "PUT", token, body: payload });
    return;
  }
  await api("/patients/me", { method: "POST", token, body: payload });
}

async function findDoctor() {
  const doctors = await api("/doctors");
  const list = Array.isArray(doctors) ? doctors : [];
  const byEmail = list.find(
    (doctor) =>
      String(doctor.email || "").toLowerCase() === DOCTOR_EMAIL.toLowerCase()
  );
  const byName = list.find(
    (doctor) =>
      `${doctor.firstName || ""} ${doctor.lastName || ""}`.trim().toLowerCase() ===
      `${DOCTOR_FIRST_NAME} ${DOCTOR_LAST_NAME}`.toLowerCase()
  );
  const doctor = byEmail || byName;
  if (!doctor || !doctor.doctorId) {
    throw new Error("Dr Anushka Liyanage was not found in the doctor roster.");
  }
  return doctor;
}

async function findActiveTargetSessions(doctorId) {
  const sessions = await api(
    `/sessions?doctorId=${encodeURIComponent(doctorId)}` +
      `&date=${encodeURIComponent(SESSION_DATE)}` +
      `&consultationType=ONLINE`
  );
  const list = Array.isArray(sessions) ? sessions : [];
  return list.filter(
    (session) =>
      session.startTime === START_TIME &&
      session.endTime === END_TIME &&
      session.status !== "CANCELLED" &&
      session.status !== "COMPLETED"
  );
}

async function createDedicatedSession(doctorId, feeLkr, adminToken, doctorToken) {
  for (const stale of await findActiveTargetSessions(doctorId)) {
    await api(`/sessions/${stale.sessionId}/cancel`, {
      method: "PATCH",
      token: adminToken,
      body: { reason: "Replaced by the dedicated 10-patient Anushka demo queue." },
    });
    console.log(`Cancelled stale session ${stale.sessionId}.`);
  }

  const created = await api("/sessions", {
    method: "POST",
    token: adminToken,
    body: {
      doctorId,
      roomId: null,
      sessionDate: SESSION_DATE,
      startTime: START_TIME,
      endTime: END_TIME,
      consultationType: "ONLINE",
      maxAppointments: MAX_APPOINTMENTS,
      minutesPerPatient: 5,
      feeLkr,
    },
  });

  await api(`/sessions/${created.sessionId}/start`, {
    method: "PATCH",
    token: doctorToken,
    body: {},
  });

  console.log(
    `Created demo session ${created.sessionId} for ${SESSION_DATE} ${START_TIME}-${END_TIME} (${MAX_APPOINTMENTS} places).`
  );
  return created.sessionId;
}

async function bookQueue(sessionId, doctorToken, patientTokens) {
  const appointments = [];

  for (let number = 1; number <= PATIENT_COUNT; number += 1) {
    const token = patientTokens[number - 1];
    const booked = await api("/appointments", {
      method: "POST",
      token,
      body: {
        sessionId,
        reason: `Online demo consultation for patient ${number}.`,
        period: PERIOD,
      },
    });

    if (booked.appointmentNumber !== number) {
      throw new Error(
        `Unexpected queue number ${booked.appointmentNumber} for patient${number}; expected ${number}.`
      );
    }

    await api(`/doctor/appointments/${booked.appointmentId}/accept`, {
      method: "PATCH",
      token: doctorToken,
      body: {},
    });
    await api(`/appointments/${booked.appointmentId}/payments`, {
      method: "POST",
      token,
      body: { method: "CARD" },
    });
    await api(`/appointments/${booked.appointmentId}/check-in`, {
      method: "PATCH",
      token,
      body: {},
    });

    appointments.push({
      number: booked.appointmentNumber,
      appointmentId: booked.appointmentId,
      patient: `patient${number}`,
    });
    console.log(`Booked #${booked.appointmentNumber} for patient${number} (accepted, paid, checked in).`);
  }

  return appointments;
}

async function advanceQueue(appointments, doctorToken) {
  let active = appointments[0];
  await api(`/doctor/appointments/${active.appointmentId}/start`, {
    method: "PATCH",
    token: doctorToken,
    body: {},
  });
  console.log(`Started consultation for #${active.number}.`);

  for (let index = 1; index < appointments.length; index += 1) {
    const result = await api(
      `/doctor/appointments/${active.appointmentId}/complete-and-advance`,
      { method: "PATCH", token: doctorToken, body: {} }
    );
    if (!result.next || !result.next.appointmentNumber) {
      throw new Error(
        `Next patient was not started after #${active.number}.`
      );
    }
    if (result.next.appointmentNumber !== index + 1) {
      throw new Error(
        `Chronological queue broken: expected #${index + 1}, got #${result.next.appointmentNumber}.`
      );
    }
    active = {
      number: result.next.appointmentNumber,
      appointmentId: result.next.appointmentId,
    };
    console.log(`Next patient advanced to #${active.number}.`);
  }
}

async function main() {
  console.log("Seeding the Anushka online queue demo (no tokens are logged)...");

  const adminToken = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const doctorToken = await login(DOCTOR_EMAIL, DEMO_PASSWORD);
  const doctor = await findDoctor();

  const profile = await api("/doctor/profile", { token: doctorToken });
  const feeLkr = Number(profile.consultationFee || 3500);
  if (!Number.isFinite(feeLkr) || feeLkr <= 0) {
    throw new Error("A valid consultation fee was not found for the doctor.");
  }

  const patientTokens = {};
  for (let number = 1; number <= PATIENT_COUNT; number += 1) {
    patientTokens[number] = await ensurePatientAccount(number, adminToken);
    await ensurePatientProfile(number, patientTokens[number]);
  }
  console.log(`Verified patient1..patient${PATIENT_COUNT} accounts and profiles.`);

  const mappedTokens = [];
  for (let number = 1; number <= PATIENT_COUNT; number += 1) {
    mappedTokens[number - 1] = patientTokens[number];
  }

  const sessionId = await createDedicatedSession(
    doctor.doctorId,
    feeLkr,
    adminToken,
    doctorToken
  );
  const appointments = await bookQueue(sessionId, doctorToken, mappedTokens);

  if (!ADVANCE_ALL) {
    const first = appointments[0];
    await api(`/doctor/appointments/${first.appointmentId}/start`, {
      method: "PATCH",
      token: doctorToken,
      body: {},
    });
    console.log(`Started consultation for #${first.number}.`);
  } else {
    await advanceQueue(appointments, doctorToken);
  }

  const queue = await api(`/doctor/sessions/${sessionId}/queue`, {
    token: doctorToken,
  });
  console.log(
    `Final queue: now serving #${queue.nowServing ?? "-"}, next #${queue.nextNumber ?? "-"}, status ${queue.status}.`
  );
  console.log(
    "Appointment map: " +
      appointments
        .map((appointment) => `${appointment.patient}=#${appointment.number}`)
        .join(", ")
  );
}

main().catch((error) => {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
});
