import { z } from "zod";
import { MODELS } from "./models";

const VALID_MODEL_IDS = MODELS.map((m) => m.id) as [string, ...string[]];

export const SPEND_BANDS = [
  "under_500",
  "500_2k",
  "2k_10k",
  "10k_50k",
  "50k_plus",
] as const;

export type SpendBand = (typeof SPEND_BANDS)[number];

export const SPEND_BAND_LABELS: Record<SpendBand, string> = {
  under_500: "Under $500 / mo",
  "500_2k": "$500 – $2,000 / mo",
  "2k_10k": "$2,000 – $10,000 / mo",
  "10k_50k": "$10,000 – $50,000 / mo",
  "50k_plus": "$50,000+ / mo",
};

export const WorkloadLineInputSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  currentModelId: z.enum(VALID_MODEL_IDS),
  requestsPerMonth: z.number().finite().min(0).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(0).max(2_000_000),
  avgOutputTokens: z.number().finite().min(0).max(200_000),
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
});

export const SaveReportRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(160),
  companyName: z.string().trim().max(100).optional().default(""),
  role: z.string().trim().max(80).optional().default(""),
  spendBand: z.enum(SPEND_BANDS).optional(),
  priceDropOptIn: z.boolean().optional().default(false),
  lines: z.array(WorkloadLineInputSchema).min(1).max(20),
});

export type SaveReportRequest = z.infer<typeof SaveReportRequestSchema>;
