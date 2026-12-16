import { z } from "zod";
import { MODELS } from "./models";
import type { WorkloadLine } from "./types";

export const MAX_INTAKE_CHARS = 1500;

const VALID_MODEL_IDS = MODELS.map((m) => m.id) as [string, ...string[]];

export const INFERRED_FIELD_NAMES = [
  "currentModelId",
  "requestsPerMonth",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixShare",
  "batchShare",
] as const;

export type InferredFieldName = (typeof INFERRED_FIELD_NAMES)[number];

export const IntakeWorkloadLineSchema = z.object({
  name: z.string().trim().min(1).max(80),
  currentModelId: z.enum(VALID_MODEL_IDS),
  requestsPerMonth: z.number().finite().min(1).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(1).max(2_000_000),
  avgOutputTokens: z.number().finite().min(1).max(200_000),
  taskType: z.enum([
    "chat",
    "classification",
    "summarisation",
    "code",
    "rag",
    "agentic",
  ]),
  qualityRequirement: z.enum([
    "must_stay_frontier",
    "good_enough",
    "cheapest",
  ]),
  repeatedPrefixShare: z.number().finite().min(0).max(1),
  batchShare: z.number().finite().min(0).max(1),
  inferredFields: z.array(z.enum(INFERRED_FIELD_NAMES)).default([]),
});

export const IntakeResponseSchema = z.object({
  lines: z.array(IntakeWorkloadLineSchema).min(1).max(10),
});

export type ExtractedWorkloadLine = z.infer<typeof IntakeWorkloadLineSchema>;

export interface ValidatedIntakeLine extends WorkloadLine {
  inferredFields: InferredFieldName[];
}

export type IntakeParseResult =
  | { ok: true; lines: ValidatedIntakeLine[] }
  | { ok: false; error: string };

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

/**
 * Parses raw LLM text output and validates it strictly against IntakeResponseSchema.
 * Never trusts unvalidated LLM output.
 */
export function parseAndValidateIntakeJson(rawText: string): IntakeParseResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: "LLM returned an empty response." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    return { ok: false, error: "LLM output was not valid JSON." };
  }

  const validation = IntakeResponseSchema.safeParse(parsed);
  if (!validation.success) {
    return {
      ok: false,
      error: `LLM output failed schema validation: ${validation.error.issues[0]?.message ?? "invalid structure"}`,
    };
  }

  const lines: ValidatedIntakeLine[] = validation.data.lines.map(
    (item, idx) => ({
      id: `intake-${Date.now()}-${idx + 1}`,
      name: item.name,
      currentModelId: item.currentModelId,
      requestsPerMonth: Math.round(item.requestsPerMonth),
      avgInputTokens: Math.round(item.avgInputTokens),
      avgOutputTokens: Math.round(item.avgOutputTokens),
      taskType: item.taskType,
      qualityRequirement: item.qualityRequirement,
      repeatedPrefixShare: item.repeatedPrefixShare,
      batchShare: item.batchShare,
      inferredFields: item.inferredFields,
    }),
  );

  return { ok: true, lines };
}
