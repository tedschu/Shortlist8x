"use client";

import { useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

const features = [
  {
    title: "Monitor your target companies",
    desc: "Track job boards at the companies you want to work at.",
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

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const registered = searchParams.get("registered") === "1";
  const verified = searchParams.get("verified") === "1";
  const verificationFailed =
    searchParams.get("error") === "verification_failed";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Invalid email or password");
    } else {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      {registered && (
        <div className="rounded-md bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
          Account created! Check your email (<strong>potentially in your spam folder</strong>) for a
          verification link before using the pipeline.
        </div>
      )}

      {verified && (
        <div className="rounded-md bg-green-50 px-4 py-3 text-sm text-green-800">
          Email verified! You can now sign in.
        </div>
      )}

      {verificationFailed && (
        <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          Verification link is invalid or expired. Sign in and use the banner to
          resend it.
        </div>
      )}

      <div className="space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Get started free
          </p>
          <p className="mt-2 text-2xl font-bold leading-snug text-gray-900">
            More applications aren&apos;t the only answer. Better targets are.
          </p>
          <p className="mt-2 text-sm text-gray-500 leading-relaxed">
            Spend less time searching, more time building relationships at the
            companies that matter to you.
          </p>
        </div>

        <Link
          href="/signup"
          className="flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          Create your account →
        </Link>
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-white px-3 text-xs text-gray-400">
            Already have an account?
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => signIn("google", { callbackUrl: "/" })}
        className="w-full flex items-center justify-center gap-3 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
        Continue with Google
      </button>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-white px-3 text-xs text-gray-400">or sign in with email</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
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
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="••••••••"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
      <div className="w-full max-w-[928px] flex flex-col lg:flex-row rounded-xl overflow-hidden shadow-lg ring-1 ring-black/10">
        {/* Left: brand panel */}
        <div className="flex w-full lg:w-1/2 bg-[#0F0F1A] flex-col justify-between p-8 lg:p-10">
          <div className="space-y-8">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-white">
                Shortlist<span className="text-indigo-400">8x</span>
              </p>
              <h2 className="text-3xl font-bold text-white leading-snug">
                Stop sending applications into the void.
                <br />
                Start shortlisting.
              </h2>
              <p className="text-white/70 text-sm leading-relaxed max-w-sm">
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
                    <p className="text-xs text-white/60 mt-0.5 leading-relaxed">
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
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
