"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const features = [
  {
    title: "Monitor your target companies",
    desc: "Track job boards at the companies you actually want to work at.",
  },
  {
    title: "AI ranks every new posting",
    desc: "Each job is scored against your resume and preferences — no more manual filtering.",
  },
  {
    title: "Daily digest in your inbox",
    desc: "Get a curated shortlist each morning. Rate jobs to improve scoring over time.",
  },
  {
    title: "Play a different game",
    desc: "Referrals convert at up to 30–40×. Focus on fewer, better targets — not more applications.",
  },
];

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(data.error ?? "Signup failed");
      return;
    }

    router.push("/login?registered=1");
  }

  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
      <div className="w-full max-w-[928px] flex flex-col lg:flex-row rounded-xl overflow-hidden shadow-lg ring-1 ring-black/10">
        {/* Left: brand panel */}
        <div className="flex w-full lg:w-1/2 bg-[#0F0F1A] flex-col justify-between p-8 lg:p-10">
          <div className="space-y-8">
            <div className="space-y-2">
              <h2 className="text-3xl font-bold text-white leading-snug">
                Stop sending applications into the void.
                <br />
                Start shortlisting.
              </h2>
              <p className="text-white/50 text-sm leading-relaxed max-w-sm">
                A daily digest of jobs that actually match — from the companies
                you care about.
              </p>
            </div>

            <ul className="space-y-5">
              {features.map((f) => (
                <li key={f.title} className="flex gap-3">
                  <span className="mt-0.5 flex-shrink-0 h-5 w-5 rounded-full bg-indigo-600/20 flex items-center justify-center">
                    <svg
                      className="h-3 w-3 text-indigo-400"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M2 6l3 3 5-5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">{f.title}</p>
                    <p className="text-xs text-white/40 mt-0.5 leading-relaxed">
                      {f.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-10 text-sm text-white">
            Jobs go to people, not resumes.
          </p>
        </div>

        {/* Right: form */}
        <div className="flex flex-1 items-center justify-center px-6 py-12">
          <div className="w-full max-w-sm space-y-6">
            <div>
              <h1 className="text-xl font-bold text-gray-900">
                Create your account
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Free during alpha. No credit card needed.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Min. 8 characters"
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "Creating account…" : "Create account"}
              </button>
            </form>

            <p className="text-sm text-gray-500">
              Already have an account?{" "}
              <Link href="/login" className="text-indigo-600 hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
