import Link from "next/link";

export default function UnsubscribedPage({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const isError = !!searchParams.error;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-8 shadow-sm ring-1 ring-black/5 text-center">
        {isError ? (
          <>
            <p className="text-3xl">⚠️</p>
            <h1 className="mt-3 text-lg font-semibold text-gray-900">Invalid link</h1>
            <p className="mt-2 text-sm text-gray-500">
              This unsubscribe link is invalid or has expired. Log in to manage your digest schedule.
            </p>
          </>
        ) : (
          <>
            <p className="text-3xl">👋</p>
            <h1 className="mt-3 text-lg font-semibold text-gray-900">You&apos;re unsubscribed</h1>
            <p className="mt-2 text-sm text-gray-500">
              Your digest schedule has been turned off. You won&apos;t receive any more automatic emails.
            </p>
            <p className="mt-2 text-sm text-gray-400">
              You can still run digests manually and re-enable scheduling from your dashboard.
            </p>
          </>
        )}
        <Link
          href="/"
          className="mt-6 inline-block rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
