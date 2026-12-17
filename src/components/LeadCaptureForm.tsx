"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mail,
  PhoneCall,
} from "lucide-react";
import {
  SPEND_BAND_LABELS,
  SPEND_BANDS,
  type SpendBand,
} from "@/lib/report-schema";
import type { WorkloadLine } from "@/lib/types";

interface LeadCaptureFormProps {
  lines: WorkloadLine[];
  monthlySavings: number;
}

export function LeadCaptureForm({
  lines,
  monthlySavings,
}: LeadCaptureFormProps) {
  const isHighSavings = monthlySavings > 1000;
  const isLowSavings = monthlySavings < 50;

  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [role, setRole] = useState("");
  const [spendBand, setSpendBand] = useState<SpendBand | "">("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{
    sharePath: string;
    reportUrl: string;
    emailSent: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          companyName: companyName.trim(),
          role: role.trim(),
          spendBand: spendBand || undefined,
          priceDropOptIn: isLowSavings,
          lines,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        sharePath?: string;
        reportUrl?: string;
        emailSent?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.sharePath || !data.reportUrl) {
        setError(data.error ?? "Could not save report. Please try again.");
        return;
      }

      setSaved({
        sharePath: data.sharePath,
        reportUrl: data.reportUrl,
        emailSent: Boolean(data.emailSent),
      });
    } catch {
      setError("Network error while saving your report.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function copyShareUrl() {
    if (!saved) return;
    try {
      await navigator.clipboard.writeText(saved.reportUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission issues
    }
  }

  return (
    <div
      id="save-report"
      className="rounded-xl border border-slate-800 bg-slate-950/80 p-5"
    >
      {saved ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Report Saved
          </div>
          <p className="text-xs text-slate-300">
            {saved.emailSent
              ? `We emailed your report link to ${email}.`
              : "Your report is saved. Share the public link below (email and company name are stripped from the public page)."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-emerald-300">
              {saved.reportUrl}
            </code>
            <button
              type="button"
              onClick={copyShareUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Link
                </>
              )}
            </button>
          </div>
          {isHighSavings && (
            <div className="mt-2 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <PhoneCall className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>
                A Meterline solutions engineer will reach out with committed-capacity
                routing options for your stack.
              </span>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Mail className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              {isHighSavings
                ? "Save Report & Request a Meterline Call"
                : isLowSavings
                  ? "Tell Me When Prices Drop for My Stack"
                  : "Save & Email My Cost Report"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Get a permanent shareable URL (email &amp; company name are
              stripped from the public link).
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lead-email"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Work Email <span className="text-rose-400">*</span>
              </label>
              <input
                id="lead-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lead-company"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Company Name (optional)
              </label>
              <input
                id="lead-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme AI"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lead-role"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Role (optional)
              </label>
              <input
                id="lead-role"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="VP Engineering / Founder"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="lead-spend-band"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Monthly LLM Spend Band (optional)
              </label>
              <select
                id="lead-spend-band"
                value={spendBand}
                onChange={(e) => setSpendBand(e.target.value as SpendBand | "")}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Select spend band...</option>
                {SPEND_BANDS.map((band) => (
                  <option key={band} value={band}>
                    {SPEND_BAND_LABELS[band]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !email.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Saving Report...
              </>
            ) : isLowSavings ? (
              "Subscribe to Price-Drop Alerts"
            ) : (
              "Save & Email My Report"
            )}
          </button>
        </form>
      )}
    </div>
  );
}
