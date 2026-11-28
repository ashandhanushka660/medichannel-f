"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Workspace from "@/components/common/workspace";
import Pagination from "@/components/common/pagination";
import PaymentDialog from "@/components/common/payment-dialog";
import {
  DataStatus,
  LoadingIndicator,
  Spinner,
} from "@/components/common/loading-indicator";
import { apiRequest } from "@/lib/api";

type Session = {
  sessionId: string;
  doctorName: string;
  specialisation: string;
  sessionDate: string;
  startTime: string;
  consultationType: "PHYSICAL" | "ONLINE";
  roomNumber: string | null;
  remainingAppointments: number;
  feeLkr: number;
  status: string;
};

type Appointment = {
  appointmentId: string;
  bookingReference: string;
  sessionId: string;
  appointmentNumber: number;
  sessionDate: string;
  sessionStartTime: string;
  estimatedConsultationTime: string | null;
  status: string;
  paymentStatus: string;
  consultationFeeLkr: number;
  doctorName: string;
  specialisation: string;
  consultationType: "PHYSICAL" | "ONLINE";
  roomNumber: string | null;
};

const APPOINTMENT_PAGE_SIZE = 25;

function canCancel(appointment: Appointment) {
  if (!appointment.sessionDate) return false;
  const start = new Date(
    `${appointment.sessionDate}T${appointment.sessionStartTime || "00:00"}:00`
  );
  return !Number.isNaN(start.getTime()) && Date.now() < start.getTime() - 3 * 60 * 60 * 1000;
}

function periodForStart(startTime: string) {
  const start = String(startTime || "").slice(0, 5);
  if (start === "07:00") return "MORNING";
  if (start === "13:00") return "EVENING";
  return "";
}

function isClinicBreakNow() {
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  return clock >= "11:00" && clock < "13:00";
}

export default function AppointmentsPage() {
  const router = useRouter();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [period, setPeriod] = useState("");
  const [reason, setReason] = useState("");
  const [today, setToday] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [appointmentPage, setAppointmentPage] = useState(0);
  const [paymentAppointment, setPaymentAppointment] = useState<Appointment | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const fetchAppData = useCallback(
    (signal?: AbortSignal) =>
      Promise.all([
        apiRequest<Appointment[]>("appointments/me", { signal }),
        apiRequest<Session[]>("sessions", { signal }),
      ]),
    []
  );

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [appointmentRows, sessionRows] = await fetchAppData();
      setAppointments(appointmentRows);
      setAppointmentPage(0);
      setSessions(sessionRows);
      setToday(new Date().toISOString().slice(0, 10));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load appointments.");
    } finally {
      setLoading(false);
    }
  }, [fetchAppData]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetchAppData(controller.signal)
      .then(([appointmentRows, sessionRows]) => {
        if (!active) return;
        setAppointments(appointmentRows);
        setAppointmentPage(0);
        setSessions(sessionRows);
        setToday(new Date().toISOString().slice(0, 10));
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Unable to load appointments.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [fetchAppData]);

  const availableSessions = useMemo(() => {
    if (!today) return [];
    return sessions.filter(
      (session) =>
        session.sessionDate >= today &&
        session.remainingAppointments > 0 &&
        ["OPEN", "SCHEDULED"].includes(session.status)
    );
  }, [sessions, today]);

  const completedCount = appointments.filter(
    (appointment) => appointment.status === "COMPLETED"
  ).length;
  const pendingPaymentCount = appointments.filter(
    (appointment) => appointment.paymentStatus === "PENDING"
  ).length;
  const appointmentTotalPages = Math.ceil(
    appointments.length / APPOINTMENT_PAGE_SIZE
  );
  const currentAppointmentPage = Math.min(
    appointmentPage,
    Math.max(appointmentTotalPages - 1, 0)
  );
  const visibleAppointments = appointments.slice(
    currentAppointmentPage * APPOINTMENT_PAGE_SIZE,
    (currentAppointmentPage + 1) * APPOINTMENT_PAGE_SIZE
  );

  async function bookAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const selectedSession = sessions.find((item) => item.sessionId === sessionId);

    if (!period) {
      setError("Please choose Morning or Evening for this booking.");
      setSaving(false);
      return;
    }
    if (period !== periodForStart(selectedSession?.startTime || "")) {
      setError("The selected period does not match this session.");
      setSaving(false);
      return;
    }
    if (isClinicBreakNow()) {
      setError("No appointment numbers are issued during the 11:00–13:00 break.");
      setSaving(false);
      return;
    }

    setSaving(true);
    try {
      const created = await apiRequest<Appointment>("appointments", {
        method: "POST",
        body: JSON.stringify({ sessionId, reason, period }),
      });
      setMessage(`Appointment booked: ${created.bookingReference}`);
      setReason("");
      setPeriod("");
      setSessionId("");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to book appointment.");
    } finally {
      setSaving(false);
    }
  }

  async function openConsultation(appointment: Appointment) {
    setError("");
    setMessage("");
    setJoiningId(appointment.appointmentId);
    try {
      // Records the join (audit + notification) before opening the room.
      await apiRequest(
        `appointments/${appointment.appointmentId}/consultation/join`,
        { method: "POST" }
      );
      router.push(
        `/mediclinic-system.html#consult-${appointment.appointmentId}`
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to open consultation."
      );
    } finally {
      setJoiningId(null);
    }
  }

  async function updateAppointment(
    appointmentId: string,
    action: "cancel" | "check-in"
  ) {
    setError("");
    setMessage("");
    try {
      const reason =
        action === "cancel"
          ? window.prompt("Reason for cancellation", "Cancelled by patient")
          : null;
      if (action === "cancel" && reason === null) return;

      await apiRequest<Appointment>(`appointments/${appointmentId}/${action}`, {
        method: "PATCH",
        body: reason === null ? undefined : JSON.stringify({ reason }),
      });
      setMessage(action === "cancel" ? "Appointment cancelled." : "Check-in completed.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update appointment.");
    }
  }

  return (
    <Workspace
      role="patient"
      title="My Appointments"
      description="Book and manage your hospital appointments."
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-slate-500">Appointments</p><p className="mt-2 text-2xl font-bold">{appointments.length}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Completed</p><p className="mt-2 text-2xl font-bold">{completedCount}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Pending payments</p><p className="mt-2 text-2xl font-bold">{pendingPaymentCount}</p></div>
      </div>

      <section className="card mt-6">
        <h2 className="text-lg font-bold">Book an Appointment</h2>
        <form onSubmit={bookAppointment} className="mt-4 grid gap-4">
          <label className="text-sm font-medium">
            Available session
            <select
              className="field"
              value={sessionId}
              onChange={(event) => {
                const nextId = event.target.value;
                setSessionId(nextId);
                setPeriod(
                  periodForStart(
                    sessions.find((item) => item.sessionId === nextId)?.startTime || ""
                  )
                );
              }}
              required
              disabled={availableSessions.length === 0}
            >
              <option value="">Select a session</option>
              {availableSessions.map((session) => (
                <option key={session.sessionId} value={session.sessionId}>
                  {session.doctorName} · {session.specialisation} · {session.sessionDate} {session.startTime} · {session.consultationType} · LKR {session.feeLkr}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Time period
            <select
              className="field"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              required
            >
              <option value="">Choose a period</option>
              <option value="MORNING">Morning · 07:00 – 11:00</option>
              <option value="EVENING">Evening · 13:00 – 15:00</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            Reason for visit
            <textarea
              className="field min-h-24"
              maxLength={2000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </label>
          <button className="primary-button sm:w-fit" disabled={saving || !sessionId || !period || isClinicBreakNow()}>
            {saving ? (
              <>
                <Spinner small /> Booking...
              </>
            ) : (
              "Book appointment"
            )}
          </button>
        </form>
        {!loading && !error && (
          <DataStatus
            count={availableSessions.length}
            noun="available sessions"
            className="mt-3 text-sm text-slate-500"
            emptyMessage="No future sessions with availability were returned by the backend."
          />
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-bold">Appointment History</h2>
        {loading && (
          <p className="muted">
            <LoadingIndicator label="Loading appointments..." />
          </p>
        )}
        {!loading && !error && (
          <DataStatus
            count={appointments.length}
            noun={appointments.length === 1 ? "appointment" : "appointments"}
            className="card text-slate-500"
            emptyMessage="No appointments were returned for your account."
          />
        )}
        <div className="grid gap-4">
          {visibleAppointments.map((appointment) => (
            <article className="card" key={appointment.appointmentId}>
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h3 className="font-bold">{appointment.doctorName}</h3>
                  <p className="text-sm text-blue-700">{appointment.specialisation}</p>
                  <p className="mt-2 text-sm text-slate-600">
                    {appointment.sessionDate} at {appointment.sessionStartTime}
                    {appointment.roomNumber ? ` · Room ${appointment.roomNumber}` : " · Online"}
                  </p>
                </div>
                <div className="text-sm">
                  <p>Ref: {appointment.bookingReference}</p>
                  <p>Appointment no. {appointment.appointmentNumber}</p>
                  <p>Status: {appointment.status}</p>
                  <p>Payment: {appointment.paymentStatus}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                {appointment.paymentStatus === "PENDING" &&
                  ["BOOKED", "ARRIVED"].includes(appointment.status) && (
                    <button
                      className="secondary-button"
                      onClick={() => setPaymentAppointment(appointment)}
                    >
                      Pay now
                    </button>
                  )}
                {appointment.consultationType === "PHYSICAL" &&
                  appointment.status === "BOOKED" &&
                  appointment.paymentStatus === "PAID" && (
                    <button className="secondary-button" onClick={() => void updateAppointment(appointment.appointmentId, "check-in")}>
                      Check in
                    </button>
                  )}
                {appointment.status === "BOOKED" &&
                  appointment.paymentStatus === "PENDING" &&
                  canCancel(appointment) && (
                    <button className="text-sm font-semibold text-red-700" onClick={() => void updateAppointment(appointment.appointmentId, "cancel")}>
                      Cancel appointment
                    </button>
                  )}
                {(appointment.status === "IN_CONSULTATION" ||
                  appointment.status === "COMPLETED") && (
                  <button
                    type="button"
                    className="text-sm font-semibold text-blue-700 underline disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => void openConsultation(appointment)}
                    disabled={joiningId === appointment.appointmentId}
                  >
                    {joiningId === appointment.appointmentId ? (
                      <>
                        <Spinner small /> Opening consultation...
                      </>
                    ) : appointment.consultationType === "ONLINE" &&
                          appointment.status === "IN_CONSULTATION"
                        ? "Join online consultation"
                        : "Open consultation"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
        <Pagination
          page={currentAppointmentPage}
          pageSize={APPOINTMENT_PAGE_SIZE}
          totalElements={appointments.length}
          totalPages={appointmentTotalPages}
          onPageChange={setAppointmentPage}
          label="appointments"
        />
        <p className="mt-4 text-sm text-slate-500">
          Follow your live queue number, now-serving update and notifications in the{" "}
          <a className="font-semibold text-blue-700 underline" href="/mediclinic-system.html#appointments">
            full patient appointments view
          </a>
          .
        </p>
      </section>

      {paymentAppointment && (
        <PaymentDialog
          key={paymentAppointment.appointmentId}
          appointment={paymentAppointment}
          onClose={() => setPaymentAppointment(null)}
          onPaid={() => {
            setMessage("Payment recorded.");
            void loadData();
          }}
        />
      )}

      {message && <p role="status" className="mt-4 text-sm text-green-700">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    </Workspace>
  );
}
