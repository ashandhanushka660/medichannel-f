"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { LoadingIndicator } from "@/components/common/loading-indicator";
import { apiRequest } from "@/lib/api";

type Item = {
  label: string;
  href: string;
};

const navigation: Record<string, Item[]> = {
  patient: [
    { label: "My Appointments", href: "/appointments" },
    { label: "Find Doctors", href: "/doctors" },
    { label: "My Profile", href: "/profile" },
    { label: "Consultation", href: "/consultation" },
  ],
  doctor: [
    { label: "Dashboard", href: "/doctor/dashboard" },
    { label: "My Sessions", href: "/doctor/sessions" },
    { label: "Consultations", href: "/doctor/consultation" },
  ],
  manager: [
    { label: "Dashboard", href: "/manager/dashboard" },
    { label: "Doctors", href: "/manager/doctors" },
    { label: "Sessions", href: "/manager/sessions" },
    { label: "Reception", href: "/manager/reception" },
    { label: "Reports", href: "/manager/reports" },
  ],
  admin: [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Staff Accounts", href: "/admin/users" },
    { label: "Audit Logs", href: "/admin/audit-logs" },
  ],
};

export default function Workspace({
  role,
  title,
  description,
  children,
}: {
  role: "patient" | "doctor" | "manager" | "admin";
  title: string;
  description: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [sessionRole, setSessionRole] = useState<
    "patient" | "doctor" | "manager" | "admin" | null
  >(null);
  const [sessionError, setSessionError] = useState("");
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const items = navigation[role];

  const refreshNotifications = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await apiRequest<{ unreadCount?: number }>(
        "notifications/unread-count",
        { signal }
      );
      if (signal?.aborted) return;
      setUnreadCount(
        typeof data.unreadCount === "number" ? data.unreadCount : 0
      );
    } catch {
      if (!signal?.aborted) setUnreadCount(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          if (response.status === 401) {
            if (active) router.replace("/login");
            return;
          }
          throw new Error(data.message || "Unable to verify your session.");
        }

        const roleMap = {
          CUSTOMER: "patient",
          DOCTOR: "doctor",
          MANAGER: "manager",
          ADMIN: "admin",
        } as const;
        const resolvedRole = roleMap[data.user?.role as keyof typeof roleMap];
        if (!resolvedRole) {
          throw new Error("The session has an unsupported role.");
        }
        if (resolvedRole !== role) {
          const destinations = {
            patient: "/appointments",
            doctor: "/doctor/dashboard",
            manager: "/manager/dashboard",
            admin: "/admin/dashboard",
          };
          if (active) router.replace(destinations[resolvedRole]);
          return;
        }
        if (active) setSessionRole(resolvedRole);
      })
      .catch((error: unknown) => {
        if (active) {
          setSessionError(
            error instanceof Error ? error.message : "Unable to verify your session."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [role, router]);

  useEffect(() => {
    if (!sessionRole) return;
    const controller = new AbortController();
    apiRequest<{ unreadCount?: number }>("notifications/unread-count", {
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setUnreadCount(
          typeof data.unreadCount === "number" ? data.unreadCount : 0
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnreadCount(null);
      });
    const interval = window.setInterval(() => {
      void refreshNotifications();
    }, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [sessionRole, refreshNotifications]);

  async function logout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tabToken = sessionStorage.getItem("mc_tab_token");
    const headers: Record<string, string> = { "X-Medichannel-Tab": "1" };
    if (tabToken) headers.Authorization = `Bearer ${tabToken}`;

    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setSessionError(data.message || "Unable to log out.");
      return;
    }
    sessionStorage.removeItem("mc_tab_token");
    router.replace("/login");
    router.refresh();
  }

  if (sessionError) {
    return <p role="alert" className="p-6 text-red-700">{sessionError}</p>;
  }
  if (!sessionRole) {
    return (
      <p className="p-6 text-slate-600">
        <LoadingIndicator label="Verifying your session…" />
      </p>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
        <Link href="/" className="text-lg font-extrabold text-blue-700 sm:text-xl">
          MediChannel
        </Link>
        <div className="flex items-center gap-4 text-sm">
          <button
            type="button"
            className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
            onClick={() => void refreshNotifications()}
            aria-label={
              unreadCount === null
                ? "Refresh notifications"
                : `Refresh notifications, ${unreadCount} unread`
            }
            title="Refresh notifications"
          >
            <svg
              aria-hidden="true"
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
              <path d="M10 21h4" />
            </svg>
            <span>{unreadCount === null ? "Notifications" : `${unreadCount} unread`}</span>
          </button>
          <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold uppercase text-blue-700">
            {role}
          </span>
          <form onSubmit={logout}>
            <button className="text-slate-600 hover:text-red-600">
              Logout
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto grid min-w-0 max-w-7xl gap-4 px-3 py-5 sm:gap-6 sm:px-4 sm:py-7 md:grid-cols-[230px_1fr]">
        <aside className="card h-fit min-w-0">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400 md:mb-4">
            Navigation
          </p>
          <nav className="flex min-w-0 max-w-full gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 md:py-3"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        <main className="min-w-0">
          <div className="mb-7">
            <h1 className="page-title">{title}</h1>
            <p className="mt-2 text-sm text-slate-500">{description}</p>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
