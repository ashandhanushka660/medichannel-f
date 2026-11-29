"use client";

import { useEffect, useState } from "react";
import Pagination, {
  type PagedResponse,
} from "@/components/common/pagination";
import { DataStatus, LoadingIndicator } from "@/components/common/loading-indicator";
import Workspace from "@/components/common/workspace";
import { apiRequest } from "@/lib/api";

type ManagerSession = {
  sessionId?: string;
  id?: string;
  doctorName?: string | null;
  specialisation?: string | null;
  sessionDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  consultationType?: string | null;
  roomNumber?: string | null;
  nowServing?: number | null;
  nextNumber?: number | null;
  remainingAppointments?: number | null;
  maxAppointments?: number | null;
  status?: string | null;
};

const PAGE_SIZE = 25;

function clinicTodayISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatTime(value: string | null | undefined) {
  return value ? value.slice(0, 5) : "—";
}

function formatQueue(session: ManagerSession) {
  if (session.nowServing != null) return `Now serving #${session.nowServing}`;
  if (session.nextNumber != null) return `Starts at #${session.nextNumber}`;
  return "—";
}

const weekLabels: Record<number, string> = {
  1: "Next week",
  2: "2 weeks",
  3: "3 weeks",
  4: "4 weeks",
  5: "5 weeks",
  6: "6 months",
};

export default function ManagerSessions() {
  const [from, setFrom] = useState(clinicTodayISO);
  const [rangeWeeks, setRangeWeeks] = useState(1);
  const [page, setPage] = useState(0);
  const [sessions, setSessions] = useState<ManagerSession[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const to = addDays(from, rangeWeeks * 7 - 1);

  useEffect(() => {
    const controller = new AbortController();

    apiRequest<PagedResponse<ManagerSession>>(
      `sessions/manage?from=${from}&to=${to}&page=${page}&size=${PAGE_SIZE}`,
      { signal: controller.signal }
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        setSessions(Array.isArray(response?.content) ? response.content : []);
        setTotalElements(response?.totalElements ?? 0);
        setTotalPages(response?.totalPages ?? 0);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setSessions([]);
        setTotalElements(0);
        setTotalPages(0);
        setError(
          cause instanceof Error
            ? `Could not load sessions: ${cause.message}`
            : "Could not load sessions."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [from, to, page, reloadKey]);

  function reload() {
    setLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  }

  function changeFrom(value: string) {
    setLoading(true);
    setError("");
    setFrom(value || clinicTodayISO());
    setPage(0);
  }

  function changeRange(value: string) {
    setLoading(true);
    setError("");
    setRangeWeeks(Number(value) || 1);
    setPage(0);
  }

  function changePage(nextPage: number) {
    if (nextPage === page) return;
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  return (
    <Workspace
      role="manager"
      title="Manage Sessions"
      description="Create and manage hospital channelling sessions."
    >
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Scheduled and active sessions</h2>
            <p className="mt-1 text-xs text-slate-500">
              Live hospital sessions across the selected date range
            </p>
          </div>
          <button
            type="button"
            className="secondary-button px-3 py-1.5 text-sm"
            onClick={reload}
          >
            🔄 Refresh sessions
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-semibold uppercase text-slate-500">
            Sessions from
            <input
              type="date"
              value={from}
              onChange={(event) => changeFrom(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold uppercase text-slate-500">
            Sessions for
            <select
              value={rangeWeeks}
              onChange={(event) => changeRange(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              {Object.entries(weekLabels).map(([weeks, label]) => (
                <option key={weeks} value={weeks}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="pb-2 text-xs text-slate-500">
            {from} – {to}
          </p>
        </div>

        {loading && (
          <p className="mt-5 text-slate-500">
            <LoadingIndicator label="Loading hospital sessions..." />
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700"
          >
            <p>{error}</p>
            <button
              type="button"
              className="secondary-button mt-3 px-3 py-1.5 text-sm"
              onClick={reload}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && (
          <DataStatus
            count={sessions.length}
            noun={sessions.length === 1 ? "session" : "sessions"}
            className="mt-5 text-sm text-slate-500"
            emptyMessage="No sessions are scheduled in this range."
          />
        )}

        {!loading && !error && sessions.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="mt-2 w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Doctor</th>
                  <th className="py-2 pr-3">Date &amp; Time</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Room</th>
                  <th className="py-2 pr-3">Current Queue #</th>
                  <th className="py-2 pr-3 text-right">Spots</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr
                    key={session.sessionId || session.id}
                    className="border-b last:border-0"
                  >
                    <td className="py-3 pr-3 font-semibold">
                      {session.doctorName
                        ? `Dr. ${session.doctorName}`
                        : "Doctor"}
                      <span className="block text-xs font-normal text-slate-500">
                        {session.specialisation || "General"}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      {session.sessionDate || "—"}
                      <span className="block text-xs text-slate-500">
                        {formatTime(session.startTime)} –{" "}
                        {formatTime(session.endTime)}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      {session.consultationType || "—"}
                    </td>
                    <td className="py-3 pr-3">
                      {session.roomNumber ||
                        (session.consultationType === "ONLINE"
                          ? "Online Room"
                          : "—")}
                    </td>
                    <td className="py-3 pr-3">{formatQueue(session)}</td>
                    <td className="py-3 pr-3 text-right">
                      {session.remainingAppointments ?? "—"} /{" "}
                      {session.maxAppointments ?? "—"}
                    </td>
                    <td className="py-3">{session.status || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!error && (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalElements={totalElements}
            totalPages={totalPages}
            onPageChange={changePage}
            label="sessions"
          />
        )}
      </section>
    </Workspace>
  );
}
