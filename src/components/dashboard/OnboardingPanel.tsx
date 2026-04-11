"use client";

import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { useRouter } from "next/navigation";

const LOADING_STEPS = [
  { label: "Saving your target roles…" },
  { label: "Finding job boards for your companies…" },
  { label: "Checking their URLs…" },
  { label: "Suggesting related companies…" },
];

function LoadingModal({ step }: { step: number }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-6 flex justify-center">
          <svg className="h-8 w-8 animate-spin text-indigo-500" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
          </svg>
        </div>
        <h3 className="mb-5 text-center text-base font-bold text-gray-900">
          Building your shortlist…
        </h3>
        <div className="space-y-3">
          {LOADING_STEPS.map((s, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <div key={i} className="flex items-center gap-3">
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-500 ${
                  done
                    ? "border-indigo-500 bg-indigo-500"
                    : active
                      ? "border-indigo-400 bg-white"
                      : "border-gray-200 bg-white"
                }`}>
                  {done && (
                    <svg className="h-2.5 w-2.5 text-white" viewBox="0 0 8 8" fill="none">
                      <path d="M1.5 4L3.5 6L6.5 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                  {active && <span className="h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />}
                </span>
                <span className={`text-sm transition-colors duration-300 ${
                  done ? "text-gray-400 line-through" : active ? "font-medium text-gray-900" : "text-gray-300"
                }`}>
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Pill({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-3 py-1 text-sm font-medium text-indigo-700">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="ml-0.5 text-indigo-400 hover:text-indigo-600 transition-colors leading-none"
        aria-label={`Remove ${label}`}
      >
        ×
      </button>
    </span>
  );
}

function PillInput({
  pills,
  onAdd,
  onRemove,
  placeholder,
  disabled,
}: {
  pills: string[];
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function commitInput(raw: string) {
    const values = raw
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    values.forEach((v) => onAdd(v));
    setInputValue("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (inputValue.trim()) commitInput(inputValue);
    } else if (e.key === "Backspace" && inputValue === "" && pills.length > 0) {
      onRemove(pills.length - 1);
    }
  }

  return (
    <div
      className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 focus-within:border-indigo-400 focus-within:ring-1 focus-within:ring-indigo-400 cursor-text"
      onClick={() => inputRef.current?.focus()}
    >
      {pills.map((p, i) => (
        <Pill key={i} label={p} onRemove={() => onRemove(i)} />
      ))}
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => { if (inputValue.trim()) commitInput(inputValue); }}
        placeholder={pills.length === 0 ? placeholder : "Add more…"}
        disabled={disabled}
        className="min-w-[120px] flex-1 border-none bg-transparent p-0 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-0 disabled:opacity-50"
      />
    </div>
  );
}

/** Reverse-geocode lat/lng to a city string using OpenStreetMap Nominatim (free, no key). */
async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { "User-Agent": "Shortlist8x/1.0" } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data.address ?? {};
    const city = addr.city || addr.town || addr.village || addr.county;
    if (!city) return null;

    const countryCode = (addr.country_code ?? "").toLowerCase();
    if (countryCode === "us") {
      // Use state abbreviation from ISO3166-2-lvl4 ("US-NY" → "NY") if available,
      // otherwise fall back to the full state name.
      const iso = addr["ISO3166-2-lvl4"] ?? "";
      const stateAbbr = iso.startsWith("US-") ? iso.slice(3) : (addr.state ?? "");
      return stateAbbr ? `${city}, ${stateAbbr}, USA` : `${city}, USA`;
    }

    // For all other countries include the country name for clarity.
    return addr.country ? `${city}, ${addr.country}` : city;
  } catch {
    return null;
  }
}

export default function OnboardingPanel() {
  const router = useRouter();
  const [roles, setRoles] = useState<string[]>([]);
  const [companies, setCompanies] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);

  useEffect(() => {
    if (!loading) { setLoadingStep(0); return; }
    const interval = setInterval(() => {
      setLoadingStep((prev) => Math.min(prev + 1, LOADING_STEPS.length - 1));
    }, 2500);
    return () => clearInterval(interval);
  }, [loading]);

  const hasRoles = roles.length > 0;
  const hasCompanies = companies.length > 0;

  function addRole(value: string) {
    if (!roles.includes(value)) setRoles((prev) => [...prev, value]);
  }
  function removeRole(index: number) {
    setRoles((prev) => prev.filter((_, i) => i !== index));
  }
  function addCompany(value: string) {
    if (!companies.includes(value)) setCompanies((prev) => [...prev, value]);
  }
  function removeCompany(index: number) {
    setCompanies((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    if (!hasRoles || !hasCompanies || loading) return;
    setLoading(true);

    // Try to get browser location for better suggestions
    let locationHint: string | undefined;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
      );
      locationHint =
        (await reverseGeocode(pos.coords.latitude, pos.coords.longitude)) ?? undefined;
    } catch {
      // Location unavailable — proceed without it
    }

    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roles, companies, locationHint }),
      });

      if (!res.ok) {
        console.error("[onboarding] API error:", await res.text());
        return;
      }

      router.push("/companies?onboarded=true");
    } catch (err) {
      console.error("[onboarding] Submit error:", err);
    } finally {
      setLoading(false);
    }
  }

  const STEPS = [
    { label: "Add companies & roles" },
    { label: "Upload resume" },
    { label: "Set a schedule" },
  ];

  return (
    <>
    {loading && <LoadingModal step={loadingStep} />}
    <div className="spinning-border">
      <div className="bg-white p-6">

      {/* Header */}
      <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-indigo-600">
        Now let&apos;s make it yours
      </span>
      <div className="mt-3 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Get your first daily digest</h3>
          <p className="mt-1 text-sm text-gray-500">
            3 quick steps — we&apos;ll send you AI-scored job matches every morning.
          </p>
        </div>
        <span className="shrink-0 inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-600">
          Step 1 of 3
        </span>
      </div>

      {/* Step progress */}
      <div className="mt-4 flex items-center gap-1.5">
        {STEPS.map((s, i) => (
          <div key={i} className="flex items-center gap-1.5 min-w-0">
            <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              i === 0 ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-400"
            }`}>
              {i + 1}
            </div>
            <span className={`text-xs truncate ${i === 0 ? "font-semibold text-gray-800" : "text-gray-400"}`}>
              {s.label}
            </span>
            {i < STEPS.length - 1 && (
              <svg className="mx-0.5 h-3 w-3 shrink-0 text-gray-300" viewBox="0 0 12 12" fill="none">
                <path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        ))}
        <div className="flex items-center gap-1.5 ml-1">
          <svg className="h-3 w-3 shrink-0 text-gray-300" viewBox="0 0 12 12" fill="none">
            <path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-xs font-semibold text-indigo-500">📬 Daily digest</span>
        </div>
      </div>

      <div className="my-5 h-px bg-gray-100" />

      {/* Companies input — shown first */}
      <div>
        <label className="block text-sm font-semibold text-gray-900">
          Companies on your radar
        </label>
        <p className="mt-0.5 text-xs text-gray-500">
          A few to start — you&apos;ll build the full list on the next screen.
        </p>
        <div className="mt-2">
          <PillInput
            pills={companies}
            onAdd={addCompany}
            onRemove={removeCompany}
            placeholder="e.g. Stripe, Figma, Vercel"
            disabled={loading}
          />
        </div>
      </div>

      {/* Roles input */}
      <div className="mt-4">
        <label className="block text-sm font-semibold text-gray-900">
          Roles you&apos;re targeting
        </label>
        <p className="mt-0.5 text-xs text-gray-500">
          Job titles you want the AI to match against.
        </p>
        <div className="mt-2">
          <PillInput
            pills={roles}
            onAdd={addRole}
            onRemove={removeRole}
            placeholder="e.g. Frontend Engineer, Product Manager"
            disabled={loading}
          />
        </div>
      </div>

      {/* Submit — always visible, disabled until ≥1 company and ≥1 role */}
      <div className="mt-5 flex justify-end">
        <button
          onClick={handleSubmit}
          disabled={!hasCompanies || !hasRoles || loading}
          className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          Next: add companies →
        </button>
      </div>
      </div>
    </div>
    </>
  );
}
