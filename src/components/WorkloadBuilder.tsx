"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { calculateWorkloadAudit } from "@/lib/cost-engine";
import {
  MAX_INTAKE_CHARS,
  type InferredFieldName,
  type ValidatedIntakeLine,
} from "@/lib/intake-schema";
import { MODELS, PROVIDER_NAMES } from "@/lib/models";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadLine,
} from "@/lib/types";

const STORAGE_KEY = "tokentrim_workload_lines_v1";

const EXAMPLE_DESCRIPTION =
  "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.";

const TASK_TYPE_OPTIONS: Array<{ value: TaskType; label: string }> = [
  { value: "chat", label: "Chat / Support Assistant" },
  { value: "classification", label: "Classification / Extraction" },
  { value: "summarisation", label: "Summarisation" },
  { value: "code", label: "Code Generation" },
  { value: "rag", label: "RAG / Q&A" },
  { value: "agentic", label: "Agentic / Multi-Step" },
];

const QUALITY_OPTIONS: Array<{
  value: QualityRequirement;
  label: string;
  hint: string;
}> = [
  {
    value: "must_stay_frontier",
    label: "Must stay frontier",
    hint: "Only top-tier frontier models",
  },
  {
    value: "good_enough",
    label: "Good enough is fine",
    hint: "Frontier or mid-tier models",
  },
  {
    value: "cheapest",
    label: "Cheapest that works",
    hint: "Includes budget-tier models",
  },
];

const PROVIDER_ORDER: ProviderId[] = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
];

function createEmptyLine(index: number, deterministicId?: string): WorkloadLine {
  return {
    id:
      deterministicId ??
      `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `Workload #${index}`,
    currentModelId: "gpt-4o",
    requestsPerMonth: 25_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixShare: 0.4,
    batchShare: 0,
  };
}

const INITIAL_LINE: WorkloadLine = createEmptyLine(1, "default-1");

const SAMPLE_LINES: WorkloadLine[] = [
  {
    id: "sample-support-bot",
    name: "Customer Support Bot",
    currentModelId: "gpt-4o",
    requestsPerMonth: 40_000,
    avgInputTokens: 1_800,
    avgOutputTokens: 450,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixShare: 0.6,
    batchShare: 0,
  },
  {
    id: "sample-ticket-tagger",
    name: "Nightly Ticket Tagger",
    currentModelId: "claude-sonnet-5-5",
    requestsPerMonth: 200_000,
    avgInputTokens: 600,
    avgOutputTokens: 60,
    taskType: "classification",
    qualityRequirement: "cheapest",
    repeatedPrefixShare: 0.35,
    batchShare: 1.0,
  },
];

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount >= 100 ? 0 : 2,
  }).format(amount);
}

function InferredBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1.5 inline-flex items-center rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 ring-1 ring-amber-500/30">
      Inferred
    </span>
  );
}

export function WorkloadBuilder() {
  const [lines, setLines] = useState<WorkloadLine[]>([INITIAL_LINE]);
  const [hydrated, setHydrated] = useState(false);

  // Plain-English intake state
  const [description, setDescription] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [intakeNotice, setIntakeNotice] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);
  const [inferredByLine, setInferredByLine] = useState<
    Record<string, InferredFieldName[]>
  >({});
  const [pendingReview, setPendingReview] = useState(false);

  // Restore saved form state across page reloads
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          setLines(parsed as WorkloadLine[]);
        }
      }
    } catch {
      // Ignore corrupted localStorage and keep default line
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist form state on every change after initial hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Ignore storage quota errors
    }
  }, [lines, hydrated]);

  const audit = useMemo(
    () => (pendingReview ? null : calculateWorkloadAudit(lines)),
    [lines, pendingReview],
  );

  function isInferred(lineId: string, field: InferredFieldName): boolean {
    return inferredByLine[lineId]?.includes(field) ?? false;
  }

  function clearInferredField(lineId: string, field: keyof WorkloadLine) {
    setInferredByLine((prev) => {
      const current = prev[lineId];
      if (!current || !current.includes(field as InferredFieldName)) {
        return prev;
      }
      const next = current.filter((f) => f !== field);
      return { ...prev, [lineId]: next };
    });
  }

  function updateLine<K extends keyof WorkloadLine>(
    id: string,
    field: K,
    value: WorkloadLine[K],
  ) {
    setLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, [field]: value } : line)),
    );
    clearInferredField(id, field);
  }

  function addLine() {
    setLines((prev) => [...prev, createEmptyLine(prev.length + 1)]);
  }

  function duplicateLine(line: WorkloadLine) {
    const copy: WorkloadLine = {
      ...line,
      id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${line.name} (Copy)`,
    };
    setLines((prev) => [...prev, copy]);
  }

  function removeLine(id: string) {
    setLines((prev) =>
      prev.length > 1 ? prev.filter((l) => l.id !== id) : prev,
    );
  }

  function loadSample() {
    setLines(SAMPLE_LINES.map((l) => ({ ...l })));
    setInferredByLine({});
    setPendingReview(false);
    setIntakeNotice(null);
  }

  function resetAll() {
    setLines([createEmptyLine(1, "default-1")]);
    setInferredByLine({});
    setPendingReview(false);
    setIntakeNotice(null);
  }

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    if (!description.trim() || isExtracting) return;

    setIsExtracting(true);
    setIntakeNotice(null);

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        lines?: ValidatedIntakeLine[];
        error?: string;
      };

      if (!res.ok || !data.ok || !data.lines?.length) {
        setIntakeNotice({
          type: "error",
          message:
            data.error ??
            "Could not extract workload automatically. Please fill or edit the manual form below.",
        });
        return;
      }

      const nextInferred: Record<string, InferredFieldName[]> = {};
      const extractedLines: WorkloadLine[] = data.lines.map((item) => {
        nextInferred[item.id] = item.inferredFields ?? [];
        return {
          id: item.id,
          name: item.name,
          currentModelId: item.currentModelId,
          requestsPerMonth: item.requestsPerMonth,
          avgInputTokens: item.avgInputTokens,
          avgOutputTokens: item.avgOutputTokens,
          taskType: item.taskType,
          qualityRequirement: item.qualityRequirement,
          repeatedPrefixShare: item.repeatedPrefixShare,
          batchShare: item.batchShare,
        };
      });

      setLines(extractedLines);
      setInferredByLine(nextInferred);
      setPendingReview(true);
      setIntakeNotice({
        type: "success",
        message: `Extracted ${extractedLines.length} workload line${extractedLines.length > 1 ? "s" : ""}. Review the highlighted "Inferred" fields below before calculating savings.`,
      });
    } catch {
      setIntakeNotice({
        type: "error",
        message:
          "Network error reaching AI intake. Falling back to the manual form below.",
      });
    } finally {
      setIsExtracting(false);
    }
  }

  return (
    <section aria-label="LLM Workload Builder" className="space-y-6">
      {/* Plain-English AI Intake */}
      <form
        onSubmit={handleExtract}
        className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <label
              htmlFor="plain-english-intake"
              className="flex items-center gap-2 text-sm font-semibold text-white"
            >
              <Wand2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Describe your LLM workload in plain English
            </label>
            <p className="mt-0.5 text-xs text-slate-400">
              Skip manual token math—paste a quick summary and review the
              extracted fields before calculating.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDescription(EXAMPLE_DESCRIPTION)}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            Try Example
          </button>
        </div>

        <textarea
          id="plain-english-intake"
          rows={3}
          maxLength={MAX_INTAKE_CHARS}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={EXAMPLE_DESCRIPTION}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-400">
            {description.length} / {MAX_INTAKE_CHARS} characters
          </span>
          <button
            type="submit"
            disabled={isExtracting || !description.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Extracting...
              </>
            ) : (
              <>
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Extract Workload
              </>
            )}
          </button>
        </div>

        {intakeNotice && (
          <div
            role="status"
            className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
              intakeNotice.type === "error"
                ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            {intakeNotice.type === "error" ? (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
            )}
            <span>{intakeNotice.message}</span>
          </div>
        )}
      </form>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Workload Lines ({lines.length})
          </h2>
          <p className="text-xs text-slate-400">
            Changes save automatically in your browser across reloads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Load Sample Stack
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Workload Line Cards */}
      <div className="space-y-4">
        {lines.map((line, idx) => {
          const lineResult = audit?.lines[idx];
          const prefixId = `line-${line.id}`;

          return (
            <article
              key={line.id}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 shadow-sm"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex min-w-[220px] flex-1 items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-300">
                    {idx + 1}
                  </span>
                  <label htmlFor={`${prefixId}-name`} className="sr-only">
                    Workload name
                  </label>
                  <input
                    id={`${prefixId}-name`}
                    type="text"
                    value={line.name}
                    onChange={(e) => updateLine(line.id, "name", e.target.value)}
                    placeholder="e.g. Customer Support Bot"
                    className="w-full max-w-sm rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-medium text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {lineResult && (
                    <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                      Current:{" "}
                      <strong className="text-white">
                        {formatUsd(lineResult.currentMonthlyCost)}/mo
                      </strong>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => duplicateLine(line)}
                    aria-label={`Duplicate ${line.name}`}
                    title="Duplicate line"
                    className="rounded-md border border-slate-700 p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    disabled={lines.length === 1}
                    aria-label={`Remove ${line.name}`}
                    title="Remove line"
                    className="rounded-md border border-slate-700 p-1.5 text-slate-400 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {/* Current Provider & Model */}
                <div>
                  <label
                    htmlFor={`${prefixId}-model`}
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Current Provider &amp; Model
                    <InferredBadge
                      show={isInferred(line.id, "currentModelId")}
                    />
                  </label>
                  <select
                    id={`${prefixId}-model`}
                    value={line.currentModelId}
                    onChange={(e) =>
                      updateLine(line.id, "currentModelId", e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {PROVIDER_ORDER.map((provider) => (
                      <optgroup
                        key={provider}
                        label={PROVIDER_NAMES[provider]}
                      >
                        {MODELS.filter((m) => m.provider === provider).map(
                          (model) => (
                            <option key={model.id} value={model.id}>
                              {model.name} (${model.inputPricePer1M}/$
                              {model.outputPricePer1M} per 1M)
                            </option>
                          ),
                        )}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Task Type */}
                <div>
                  <label
                    htmlFor={`${prefixId}-task`}
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Task Type
                    <InferredBadge show={isInferred(line.id, "taskType")} />
                  </label>
                  <select
                    id={`${prefixId}-task`}
                    value={line.taskType}
                    onChange={(e) =>
                      updateLine(line.id, "taskType", e.target.value as TaskType)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {TASK_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quality Requirement */}
                <div>
                  <label
                    htmlFor={`${prefixId}-quality`}
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Quality Requirement
                    <InferredBadge
                      show={isInferred(line.id, "qualityRequirement")}
                    />
                  </label>
                  <select
                    id={`${prefixId}-quality`}
                    value={line.qualityRequirement}
                    onChange={(e) =>
                      updateLine(
                        line.id,
                        "qualityRequirement",
                        e.target.value as QualityRequirement,
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {QUALITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} — {opt.hint}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Requests / month */}
                <div>
                  <label
                    htmlFor={`${prefixId}-requests`}
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Requests per Month
                    <InferredBadge
                      show={isInferred(line.id, "requestsPerMonth")}
                    />
                  </label>
                  <input
                    id={`${prefixId}-requests`}
                    type="number"
                    min={0}
                    step={1000}
                    value={line.requestsPerMonth}
                    onChange={(e) =>
                      updateLine(
                        line.id,
                        "requestsPerMonth",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Avg Input Tokens */}
                <div>
                  <label
                    htmlFor={`${prefixId}-in-tokens`}
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Avg Input Tokens / Request
                    <InferredBadge
                      show={isInferred(line.id, "avgInputTokens")}
                    />
                  </label>
                  <input
                    id={`${prefixId}-in-tokens`}
                    type="number"
                    min={0}
                    step={50}
                    value={line.avgInputTokens}
                    onChange={(e) =>
                      updateLine(
                        line.id,
                        "avgInputTokens",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Avg Output Tokens */}
                <div>
                  <label
                    htmlFor={`${prefixId}-out-tokens`}
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Avg Output Tokens / Request
                    <InferredBadge
                      show={isInferred(line.id, "avgOutputTokens")}
                    />
                  </label>
                  <input
                    id={`${prefixId}-out-tokens`}
                    type="number"
                    min={0}
                    step={25}
                    value={line.avgOutputTokens}
                    onChange={(e) =>
                      updateLine(
                        line.id,
                        "avgOutputTokens",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Caching & Batch Sliders */}
              <div className="mt-4 grid gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor={`${prefixId}-prefix`}
                      className="font-medium text-slate-300"
                    >
                      Repeated Prefix Share (Prompt Caching)
                      <InferredBadge
                        show={isInferred(line.id, "repeatedPrefixShare")}
                      />
                    </label>
                    <span className="font-mono text-emerald-300">
                      {Math.round(line.repeatedPrefixShare * 100)}%
                    </span>
                  </div>
                  <input
                    id={`${prefixId}-prefix`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(line.repeatedPrefixShare * 100)}
                    onChange={(e) =>
                      updateLine(
                        line.id,
                        "repeatedPrefixShare",
                        Number(e.target.value) / 100,
                      )
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor={`${prefixId}-batch`}
                      className="font-medium text-slate-300"
                    >
                      Can Wait up to 24h (Batch API)
                      <InferredBadge
                        show={isInferred(line.id, "batchShare")}
                      />
                    </label>
                    <span className="font-mono text-emerald-300">
                      {Math.round(line.batchShare * 100)}%
                    </span>
                  </div>
                  <input
                    id={`${prefixId}-batch`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(line.batchShare * 100)}
                    onChange={(e) =>
                      updateLine(
                        line.id,
                        "batchShare",
                        Number(e.target.value) / 100,
                      )
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Add Line Button */}
      <button
        type="button"
        onClick={addLine}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/30 py-3 text-sm font-medium text-slate-300 transition hover:border-emerald-500/60 hover:bg-slate-900/60 hover:text-emerald-300"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add Another Workload Line
      </button>

      {/* Review Gate OR Live Preview Strip */}
      {pendingReview ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-5">
          <div>
            <p className="text-sm font-semibold text-amber-200">
              Review extracted fields before calculating
            </p>
            <p className="mt-0.5 text-xs text-amber-100/80">
              Fields marked <strong>Inferred</strong> were estimated from your
              description. Adjust anything above, then run the deterministic
              cost engine.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPendingReview(false)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            Confirm &amp; Calculate Savings
          </button>
        </div>
      ) : (
        audit && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Current Monthly Spend
                </p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {formatUsd(audit.totalCurrentMonthlyCost)}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Optimised Monthly Spend
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">
                  {formatUsd(audit.totalOptimisedMonthlyCost)}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Potential Annual Savings
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-300">
                  {formatUsd(audit.totalAnnualSavings)}
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2 border-t border-emerald-500/20 pt-3 text-xs text-slate-300">
              {audit.lines.map((r) => (
                <div
                  key={r.lineId}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span>
                    <strong className="text-white">{r.lineName}:</strong>{" "}
                    {r.reason}
                  </span>
                  <span className="font-mono text-emerald-300">
                    Save {formatUsd(r.monthlySavings)}/mo
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      )}
    </section>
  );
}
