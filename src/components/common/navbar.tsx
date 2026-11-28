import Link from "next/link";

export default function Navbar() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="container-main flex min-h-18 items-center justify-between gap-4">
        <Link href="/" className="text-2xl font-extrabold text-blue-700">
          MediChannel
        </Link>

        <nav className="flex flex-wrap items-center gap-5 text-sm font-medium text-slate-700">
          <Link href="/">Home</Link>
          <Link href="/doctors">Find Doctors</Link>
          <Link href="/mediclinic-system.html#notices">Notices</Link>
          <Link href="/appointments">Appointments</Link>
          <Link
            href="/notices"
            aria-label="Notices"
            className="inline-flex items-center gap-1.5 hover:text-blue-700"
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
            Notices
          </Link>
          <Link href="/login">Login</Link>
          <Link
            href="/register"
            className="rounded-lg bg-blue-600 px-4 py-2 text-white"
          >
            Register
          </Link>
        </nav>
      </div>
    </header>
  );
}
