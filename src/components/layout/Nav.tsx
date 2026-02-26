"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";

const topLinks = [
  { href: "/", label: "Dashboard" },
  { href: "/jobs", label: "Jobs" },
  { href: "/digests", label: "Digests" },
  { href: "/about", label: "About" },
];

const setupLinks = [
  { href: "/companies", label: "Companies" },
  { href: "/preferences", label: "Preferences" },
  { href: "/resumes", label: "Resumes" },
];

const adminLinks = [
  { href: "/admin/dashboard", label: "Dashboard" },
  { href: "/admin/feedback", label: "Feedback" },
];

type DeleteStep = 0 | 1 | 2;

function AccountModal({
  name,
  email,
  onClose,
}: {
  name: string;
  email: string;
  onClose: () => void;
}) {
  const [deleteStep, setDeleteStep] = useState<DeleteStep>(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/auth/account", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data.error ?? "Failed to delete account.");
        setDeleting(false);
        return;
      }
      await signOut({ callbackUrl: "/login" });
    } catch {
      setDeleteError("An unexpected error occurred.");
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {deleteStep === 0 && (
          <>
            <h3 className="text-base font-semibold text-gray-900">Account</h3>
            <div className="mt-3 space-y-0.5">
              <p className="text-sm font-medium text-gray-800">{name}</p>
              <p className="text-xs text-gray-400">{email}</p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-gray-100 pt-4">
              <button
                onClick={() => setDeleteStep(1)}
                className="text-xs text-red-500 hover:text-red-700 hover:underline"
              >
                Delete account…
              </button>
              <button
                onClick={onClose}
                className="rounded-md border border-gray-200 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </>
        )}

        {deleteStep === 1 && (
          <>
            <h3 className="text-base font-semibold text-gray-900">Delete your account?</h3>
            <p className="mt-2 text-sm text-gray-600 leading-relaxed">
              This will permanently delete your account and all associated data — companies, jobs, digests, resumes, and preferences. This cannot be undone.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setDeleteStep(2)}
                className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Yes, delete it
              </button>
              <button
                onClick={() => setDeleteStep(0)}
                className="flex-1 rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </>
        )}

        {deleteStep === 2 && (
          <>
            <h3 className="text-base font-semibold text-red-700">Are you absolutely sure?</h3>
            <p className="mt-2 text-sm text-gray-600 leading-relaxed">
              Last chance — everything will be gone forever. There is no recovery.
            </p>
            {deleteError && (
              <p className="mt-2 text-sm text-red-600">{deleteError}</p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete everything"}
              </button>
              <button
                onClick={() => setDeleteStep(0)}
                disabled={deleting}
                className="flex-1 rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { data: session } = useSession();
  const setupRef = useRef<HTMLDivElement>(null);
  const adminRef = useRef<HTMLDivElement>(null);

  const isAdmin = (session?.user as { isAdmin?: boolean })?.isAdmin;

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  }

  const setupActive = setupLinks.some((l) => isActive(l.href));

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (setupRef.current && !setupRef.current.contains(e.target as Node)) setSetupOpen(false);
      if (adminRef.current && !adminRef.current.contains(e.target as Node)) setAdminOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Close dropdowns on route change
  useEffect(() => { setSetupOpen(false); setAdminOpen(false); }, [pathname]);

  const chevron = (
    <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
    </svg>
  );

  return (
    <nav className="bg-[#0F0F1A]">
      {accountOpen && session?.user && (
        <AccountModal
          name={session.user.name ?? session.user.email ?? ""}
          email={session.user.email ?? ""}
          onClose={() => setAccountOpen(false)}
        />
      )}

      <div className="mx-auto max-w-6xl px-4">
        {/* Top bar */}
        <div className="flex h-14 items-center justify-between">
          <Link href="/" className="text-xl font-bold text-white tracking-tight hover:opacity-80 transition-opacity">
            Shortlist<span className="text-indigo-400">8x</span>
          </Link>

          {/* Desktop links */}
          <div className="hidden sm:flex items-center gap-0.5">
            {session ? (
              <>
                {topLinks.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      isActive(href)
                        ? "bg-white/10 text-white"
                        : "text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                ))}

                {/* Setup dropdown */}
                <div ref={setupRef} className="relative">
                  <button
                    onClick={() => setSetupOpen((o) => !o)}
                    className={`flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      setupActive
                        ? "bg-white/10 text-white"
                        : "text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    Setup
                    {chevron}
                  </button>
                  {setupOpen && (
                    <div className="absolute right-0 top-full mt-1 w-44 rounded-md bg-white py-1 shadow-lg ring-1 ring-black/10 z-50">
                      {setupLinks.map(({ href, label }) => (
                        <Link
                          key={href}
                          href={href}
                          onClick={() => setSetupOpen(false)}
                          className={`block px-4 py-2 text-sm transition-colors ${
                            isActive(href)
                              ? "bg-indigo-50 text-indigo-700 font-medium"
                              : "text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          {label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <Link
                href="/about"
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive("/about")
                    ? "bg-white/10 text-white"
                    : "text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                About
              </Link>
            )}

            {/* Admin dropdown */}
            {isAdmin && (
              <div ref={adminRef} className="relative ml-1">
                <button
                  onClick={() => setAdminOpen((o) => !o)}
                  className={`flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    pathname.startsWith("/admin")
                      ? "bg-white/10 text-amber-400"
                      : "text-amber-400/70 hover:bg-white/10 hover:text-amber-400"
                  }`}
                >
                  Admin
                  {chevron}
                </button>
                {adminOpen && (
                  <div className="absolute right-0 top-full mt-1 w-44 rounded-md bg-white py-1 shadow-lg ring-1 ring-black/10 z-50">
                    {adminLinks.map(({ href, label }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setAdminOpen(false)}
                        className={`block px-4 py-2 text-sm transition-colors ${
                          isActive(href)
                            ? "bg-indigo-50 text-indigo-700 font-medium"
                            : "text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {session && (
              <>
                <button
                  onClick={() => setAccountOpen(true)}
                  className="ml-3 text-xs text-white/30 hover:text-white/60 transition-colors"
                >
                  {session.user?.name ?? session.user?.email}
                </button>
                <button
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="ml-1 rounded-md px-3 py-1.5 text-sm font-medium text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                >
                  Sign out
                </button>
              </>
            )}
          </div>

          {/* Mobile hamburger */}
          <button
            onClick={() => setOpen((o) => !o)}
            className="sm:hidden rounded-md p-2 text-white/60 hover:bg-white/10 hover:text-white transition-colors"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? (
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
              </svg>
            )}
          </button>
        </div>

        {/* Mobile dropdown */}
        {open && (
          <div className="sm:hidden border-t border-white/10 py-2 flex flex-col gap-0.5">
            {session ? (
              <>
                {topLinks.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive(href)
                        ? "bg-white/10 text-white"
                        : "text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                ))}
                <div className="px-3 pt-2 pb-0.5 text-xs font-medium text-white/30 uppercase tracking-wider">Setup</div>
                {setupLinks.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive(href)
                        ? "bg-white/10 text-white"
                        : "text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                ))}
              </>
            ) : (
              <Link
                href="/about"
                onClick={() => setOpen(false)}
                className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive("/about")
                    ? "bg-white/10 text-white"
                    : "text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                About
              </Link>
            )}
            {isAdmin && (
              <>
                <div className="px-3 pt-2 pb-0.5 text-xs font-medium text-white/30 uppercase tracking-wider">Admin</div>
                {adminLinks.map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive(href)
                        ? "bg-white/10 text-white"
                        : "text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {label}
                  </Link>
                ))}
              </>
            )}
            {session && (
              <>
                <button
                  onClick={() => { setOpen(false); setAccountOpen(true); }}
                  className="rounded-md px-3 py-2 text-sm font-medium text-left text-white/40 hover:bg-white/10 hover:text-white/70 transition-colors"
                >
                  {session.user?.name ?? session.user?.email}
                </button>
                <button
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="rounded-md px-3 py-2 text-sm font-medium text-left text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                >
                  Sign out
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
