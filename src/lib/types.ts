export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "groq";

export type TaskType =
  | "chat"
  | "classification"
  | "summarisation"
  | "code"
  | "rag"
  | "agentic";

export type QualityRequirement =
  | "must_stay_frontier"
  | "good_enough"
  | "cheapest";

export type QualityTier = "frontier" | "mid" | "budget";

export type ModelCategory = "flagship" | "mid-tier" | "smallest";

export interface ModelSpec {
  id: string;
  name: string;
  provider: ProviderId;
  providerName: string;
  category: ModelCategory;
  inputPricePer1M: number;
  outputPricePer1M: number;
  /** Null if provider does not support native prompt caching */
  cacheWritePricePer1M: number | null;
  cacheReadPricePer1M: number | null;
  /** Fractional discount for 24h async batch API (e.g. 0.50 = 50% off) */
  batchDiscount: number;
  /** Quality tier per task type; null means model is excluded for that task */
  tiers: Record<TaskType, QualityTier | null>;
  pricingSourceUrl: string;
}

export interface WorkloadLine {
  id: string;
  name: string;
  currentModelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  /** Share of input tokens that is a repeated prefix (0 to 1) */
  repeatedPrefixShare: number;
  /** Share of requests that can wait up to 24 hours for batch API (0 to 1) */
  batchShare: number;
}

export interface LeverBreakdown {
  downgrade: number;
  caching: number;
  batch: number;
  routing: number;
  meterlineCommitted: number;
}

export interface ModelOption {
  model: ModelSpec;
  tier: QualityTier;
  monthlyCost: number;
  monthlySavingsVsCurrent: number;
  tradeOff: string;
}

export interface LineCostResult {
  lineId: string;
  lineName: string;
  currentModel: ModelSpec;
  recommendedModel: ModelSpec;
  routingTargetModel: ModelSpec | null;
  currentMonthlyCost: number;
  optimisedMonthlyCost: number;
  costWithMeterline: number;
  monthlySavings: number;
  annualSavings: number;
  levers: LeverBreakdown;
  reason: string;
  topOptions: ModelOption[];
}

export interface CostAuditResult {
  lines: LineCostResult[];
  totalCurrentMonthlyCost: number;
  totalOptimisedMonthlyCost: number;
  totalCostWithMeterline: number;
  totalMonthlySavings: number;
  totalAnnualSavings: number;
  totalMeterlineMonthlySavings: number;
  totalLevers: LeverBreakdown;
}
