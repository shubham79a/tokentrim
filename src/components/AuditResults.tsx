"use client";

import {
  ArrowRight,
  Award,
  Bell,
  CheckCircle2,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import type { CostAuditResult, QualityTier } from "@/lib/types";

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount >= 100 ? 0 : 2,
  }).format(amount);
}

const TIER_BADGE: Record<QualityTier, { label: string; classes: string }> = {
  frontier: {
    label: "Frontier",
    classes: "bg-indigo-500/15 text-indigo-300 ring-indigo-500/30",
  },
  mid: {
    label: "Mid-Tier",
    classes: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  },
  budget: {
    label: "Budget",
    classes: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  },
};

interface AuditResultsProps {
  audit: CostAuditResult;
  /** Optional slot for Day 3 Task 3 lead capture / price-drop signup */
  leadCaptureSlot?: React.ReactNode;
}

export function AuditResults({ audit, leadCaptureSlot }: AuditResultsProps) {
  const isHighSavings = audit.totalMonthlySavings > 1000;
  const isLowSavings = audit.totalMonthlySavings < 50;

  const leverRows = [
    {
      key: "downgrade",
      label: "Model Tiering / Downgrade",
      amount: audit.totalLevers.downgrade,
      color: "bg-emerald-400",
    },
    {
      key: "caching",
      label: "Prompt Caching",
      amount: audit.totalLevers.caching,
      color: "bg-sky-400",
    },
    {
      key: "batch",
      label: "24h Batch API",
      amount: audit.totalLevers.batch,
      color: "bg-violet-400",
    },
    {
      key: "routing",
      label: "Smart Routing (30% Easy)",
      amount: audit.totalLevers.routing,
      color: "bg-amber-400",
    },
  ];

  const maxLever = Math.max(...leverRows.map((l) => l.amount), 1);

  return (
    <section
      aria-label="Cost Audit Results"
      className="space-y-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg"
    >
      {/* Headline Numbers */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Current Monthly Spend
          </p>
          <p className="mt-2 text-3xl font-bold text-white sm:text-4xl">
            {formatUsd(audit.totalCurrentMonthlyCost)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {formatUsd(audit.totalCurrentMonthlyCost * 12)} / year at list rates
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-300">
            Optimised Monthly Spend
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-400 sm:text-4xl">
            {formatUsd(audit.totalOptimisedMonthlyCost)}
          </p>
          <p className="mt-1 text-xs text-emerald-200/80">
            {audit.totalCurrentMonthlyCost > 0
              ? `${Math.round((audit.totalMonthlySavings / audit.totalCurrentMonthlyCost) * 100)}% reduction before Meterline`
              : "No active spend"}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-200">
            Annual Savings
          </p>
          <p className="mt-2 text-3xl font-bold text-white sm:text-4xl">
            {formatUsd(audit.totalAnnualSavings)}
          </p>
          <p className="mt-1 text-xs text-emerald-200">
            {formatUsd(audit.totalMonthlySavings)} saved every month
          </p>
        </div>
      </div>

      {/* Threshold Banner: > $1,000/mo Meterline CTA vs < $50/mo Honest Setup */}
      {isHighSavings ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-400/40 bg-gradient-to-r from-emerald-950/70 to-slate-900 p-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <Award className="h-4 w-4" aria-hidden="true" />
              High-Impact Workload Detected (&gt; $1,000/mo savings)
            </div>
            <h3 className="text-lg font-bold text-white">
              Unlock an extra {formatUsd(audit.totalMeterlineMonthlySavings)}/mo
              with Meterline Committed Capacity
            </h3>
            <p className="max-w-2xl text-xs text-slate-300">
              On top of model tiering and caching, Meterline&apos;s routing gateway
              and flat 20% committed-capacity discount bring your bill down to{" "}
              <strong className="text-emerald-300">
                {formatUsd(audit.totalCostWithMeterline)}/mo
              </strong>
              . Save your report below to book a 15-minute architecture call.
            </p>
          </div>
          <a
            href="#save-report"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Save &amp; Book Meterline Call
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : isLowSavings ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700 bg-slate-950/70 p-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Already Efficient Setup
            </div>
            <h3 className="text-base font-semibold text-white">
              Your stack is already well-optimised (under $50/mo potential
              savings).
            </h3>
            <p className="max-w-2xl text-xs text-slate-400">
              We won&apos;t invent artificial savings. Save your stack below and
              we&apos;ll email you if OpenAI, Anthropic, Google, or DeepSeek
              drop prices on the models you use.
            </p>
          </div>
          <a
            href="#save-report"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-700"
          >
            <Bell className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            Notify Me on Price Drops
          </a>
        </div>
      ) : null}

      {/* Lever Contribution Chart */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <TrendingDown
                className="h-4 w-4 text-emerald-400"
                aria-hidden="true"
              />
              Monthly Savings by Optimisation Lever
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Applied sequentially (downgrade &rarr; caching &rarr; batch &rarr;
              routing) so savings are never double-counted.
            </p>
          </div>
        </div>

        <div className="space-y-3" role="list" aria-label="Savings by lever">
          {leverRows.map((lever) => {
            const pct = Math.min(
              100,
              Math.round((lever.amount / maxLever) * 100),
            );
            return (
              <div key={lever.key} role="listitem" className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">
                    {lever.label}
                  </span>
                  <span className="font-mono font-semibold text-white">
                    {formatUsd(lever.amount)}/mo
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${lever.color}`}
                    style={{ width: `${lever.amount > 0 ? Math.max(pct, 3) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Line Breakdown + Top 3 Model Options */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-white">
          Per-Workload Breakdown &amp; Top 3 Model Options
        </h3>

        {audit.lines.map((line) => (
          <div
            key={line.lineId}
            className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 space-y-4"
          >
            {/* Line Header: Current -> Recommended -> Savings */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="space-y-1">
                <h4 className="text-base font-semibold text-white">
                  {line.lineName}
                </h4>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span>
                    {line.currentModel.name} (
                    {formatUsd(line.currentMonthlyCost)}/mo)
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-emerald-300">
                    {line.recommendedModel.name} (
                    {formatUsd(line.optimisedMonthlyCost)}/mo)
                  </span>
                </div>
                <p className="text-xs text-slate-400">{line.reason}</p>
              </div>

              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-right">
                <p className="text-[11px] uppercase tracking-wider text-emerald-300">
                  Monthly Savings
                </p>
                <p className="text-lg font-bold text-white">
                  {formatUsd(line.monthlySavings)}
                </p>
              </div>
            </div>

            {/* Top 3 Model Options Comparison */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2 pr-4 font-medium">Model Option</th>
                    <th className="pb-2 pr-4 font-medium">Quality Tier</th>
                    <th className="pb-2 pr-4 font-medium">
                      Est. Base Cost / mo
                    </th>
                    <th className="pb-2 font-medium">Trade-off</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {line.topOptions.map((opt, idx) => {
                    const tierInfo = TIER_BADGE[opt.tier];
                    return (
                      <tr key={opt.model.id}>
                        <td className="py-2.5 pr-4 font-medium text-white">
                          <div className="flex items-center gap-2">
                            <span>{opt.model.name}</span>
                            {idx === 0 && (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Best Fit
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {opt.model.providerName}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ${tierInfo.classes}`}
                          >
                            {tierInfo.label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-slate-200">
                          {formatUsd(opt.monthlyCost)}
                        </td>
                        <td className="py-2.5 text-slate-400">{opt.tradeOff}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      {/* Pricing & Meterline Transparency Footnote */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <ShieldCheck className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <span>
          All prices trace to official provider rate cards. Meterline
          committed-capacity estimates assume a flat 20% discount off list
          pricing.
        </span>
      </div>

      {leadCaptureSlot}
    </section>
  );
}
