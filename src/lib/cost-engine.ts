import { MODELS, getModelById } from "./models";
import type {
  CostAuditResult,
  LeverBreakdown,
  LineCostResult,
  ModelOption,
  ModelSpec,
  QualityRequirement,
  QualityTier,
  TaskType,
  WorkloadLine,
} from "./types";

/** Assumed share of easy requests that can be routed to a small model. */
export const ROUTING_EASY_SHARE = 0.3;

/** Assumed cache hit rate on the repeated prefix share (95% hit, 5% write/refresh). */
export const CACHE_HIT_RATE = 0.95;

/** Flat Meterline committed-capacity discount off list price. */
export const METERLINE_COMMITTED_DISCOUNT = 0.2;

const ALLOWED_TIERS: Record<QualityRequirement, QualityTier[]> = {
  must_stay_frontier: ["frontier"],
  good_enough: ["frontier", "mid"],
  cheapest: ["frontier", "mid", "budget"],
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function computeStandardMonthlyCost(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
): number {
  const safeRequests = Math.max(0, requestsPerMonth);
  const safeIn = Math.max(0, avgInputTokens);
  const safeOut = Math.max(0, avgOutputTokens);
  const inputCost =
    ((safeRequests * safeIn) / 1_000_000) * model.inputPricePer1M;
  const outputCost =
    ((safeRequests * safeOut) / 1_000_000) * model.outputPricePer1M;
  return inputCost + outputCost;
}

function computeCachingSavingsOnModel(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  repeatedPrefixShare: number,
): number {
  const share = clamp01(repeatedPrefixShare);
  if (
    share === 0 ||
    model.cacheReadPricePer1M === null ||
    requestsPerMonth <= 0 ||
    avgInputTokens <= 0
  ) {
    return 0;
  }

  const cachedTokensInMillions =
    (Math.max(0, requestsPerMonth) * Math.max(0, avgInputTokens) * share) /
    1_000_000;
  const standardPrefixCost = cachedTokensInMillions * model.inputPricePer1M;
  const writePrice = model.cacheWritePricePer1M ?? model.inputPricePer1M;
  const effectivePrefixCost =
    cachedTokensInMillions *
    (CACHE_HIT_RATE * model.cacheReadPricePer1M +
      (1 - CACHE_HIT_RATE) * writePrice);

  return Math.max(0, standardPrefixCost - effectivePrefixCost);
}

function computeEffectiveMonthlyCost(
  model: ModelSpec,
  line: WorkloadLine,
): number {
  const base = computeStandardMonthlyCost(
    model,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );
  const cacheSave = computeCachingSavingsOnModel(
    model,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.repeatedPrefixShare,
  );
  const afterCache = Math.max(0, base - cacheSave);
  const batchSave =
    afterCache * clamp01(line.batchShare) * Math.max(0, model.batchDiscount);
  return Math.max(0, afterCache - batchSave);
}

function getEligibleModels(
  taskType: TaskType,
  qualityRequirement: QualityRequirement,
): Array<{ model: ModelSpec; tier: QualityTier }> {
  const allowed = ALLOWED_TIERS[qualityRequirement];
  const eligible: Array<{ model: ModelSpec; tier: QualityTier }> = [];

  for (const model of MODELS) {
    const tier = model.tiers[taskType];
    if (tier && allowed.includes(tier)) {
      eligible.push({ model, tier });
    }
  }
  return eligible;
}

function buildTradeOffNote(
  candidate: ModelSpec,
  tier: QualityTier,
  currentModel: ModelSpec,
): string {
  if (candidate.id === currentModel.id) {
    return "Your current model — zero migration effort.";
  }
  if (tier === "frontier") {
    return `Matches frontier quality on this task (${candidate.providerName}).`;
  }
  if (tier === "mid") {
    return `Mid-tier balance of quality and cost (${candidate.providerName}).`;
  }
  return `Lowest-cost ${candidate.providerName} option; verify edge-case quality.`;
}

function buildReason(
  currentModel: ModelSpec,
  recommendedModel: ModelSpec,
  levers: LeverBreakdown,
  line: WorkloadLine,
): string {
  const parts: string[] = [];
  if (recommendedModel.id !== currentModel.id && levers.downgrade > 0) {
    parts.push(
      `Switch from ${currentModel.name} to ${recommendedModel.name} for ${line.taskType}`,
    );
  } else {
    parts.push(`Keep ${currentModel.name} for ${line.taskType}`);
  }
  if (levers.caching > 0) {
    parts.push(
      `enable prompt caching on the ${Math.round(clamp01(line.repeatedPrefixShare) * 100)}% repeated prefix`,
    );
  }
  if (levers.batch > 0) {
    parts.push(
      `move ${Math.round(clamp01(line.batchShare) * 100)}% async traffic to Batch API`,
    );
  }
  if (levers.routing > 0) {
    parts.push(
      `route ${Math.round(ROUTING_EASY_SHARE * 100)}% of simple requests to a budget model`,
    );
  }
  return `${parts.join(", ")}.`;
}

/**
 * Deterministic cost calculation for a single workload line.
 *
 * Waterfall order (strictly non-overlapping, zero double-counting):
 * 1. Model downgrade (cheapest eligible model for task + quality requirement)
 * 2. Prompt caching (applied only to the recommended model's input tokens)
 * 3. Batch pricing (applied to the remaining post-cache cost)
 * 4. Routing (30% easy traffic shifted from recommended model to cheapest budget model, if not already budget)
 * 5. Meterline committed capacity (flat 20% discount off remaining optimised spend)
 */
export function calculateLineCost(line: WorkloadLine): LineCostResult {
  const currentModel = getModelById(line.currentModelId);
  const currentMonthlyCost = computeStandardMonthlyCost(
    currentModel,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );

  const eligible = getEligibleModels(line.taskType, line.qualityRequirement);
  const candidatesWithCost = eligible
    .map(({ model, tier }) => ({
      model,
      tier,
      standardCost: computeStandardMonthlyCost(
        model,
        line.requestsPerMonth,
        line.avgInputTokens,
        line.avgOutputTokens,
      ),
    }))
    .sort((a, b) => a.standardCost - b.standardCost);

  // 1. Model downgrade: only switch if strictly cheaper than current model
  const cheapestEligible = candidatesWithCost[0];
  const shouldDowngrade =
    cheapestEligible !== undefined &&
    cheapestEligible.standardCost < currentMonthlyCost - 1e-9;

  const recommendedModel = shouldDowngrade
    ? cheapestEligible.model
    : currentModel;
  const costAfterDowngrade = shouldDowngrade
    ? cheapestEligible.standardCost
    : currentMonthlyCost;
  const downgradeSavings = Math.max(0, currentMonthlyCost - costAfterDowngrade);

  // 2. Prompt caching on the recommended model (not the replaced model)
  const cachingSavings = Math.min(
    costAfterDowngrade,
    computeCachingSavingsOnModel(
      recommendedModel,
      line.requestsPerMonth,
      line.avgInputTokens,
      line.repeatedPrefixShare,
    ),
  );
  const costAfterCaching = Math.max(0, costAfterDowngrade - cachingSavings);

  // 3. Batch pricing on remaining post-cache cost
  const batchSavings = Math.min(
    costAfterCaching,
    costAfterCaching *
      clamp01(line.batchShare) *
      Math.max(0, recommendedModel.batchDiscount),
  );
  const costAfterBatch = Math.max(0, costAfterCaching - batchSavings);

  // 4. Routing: if recommended model is not already budget tier, route 30% easy requests
  const recommendedTier = recommendedModel.tiers[line.taskType];
  let routingSavings = 0;
  let routingTargetModel: ModelSpec | null = null;

  if (recommendedTier !== "budget") {
    const budgetModels = MODELS.filter(
      (m) => m.tiers[line.taskType] === "budget",
    )
      .map((m) => ({
        model: m,
        effectiveCost: computeEffectiveMonthlyCost(m, line),
      }))
      .sort((a, b) => a.effectiveCost - b.effectiveCost);

    const bestBudget = budgetModels[0];
    if (bestBudget && bestBudget.effectiveCost < costAfterBatch) {
      routingTargetModel = bestBudget.model;
      routingSavings =
        ROUTING_EASY_SHARE * (costAfterBatch - bestBudget.effectiveCost);
    }
  }

  const optimisedMonthlyCost = Math.max(0, costAfterBatch - routingSavings);
  const meterlineCommitted = optimisedMonthlyCost * METERLINE_COMMITTED_DISCOUNT;
  const costWithMeterline = Math.max(
    0,
    optimisedMonthlyCost - meterlineCommitted,
  );

  const levers: LeverBreakdown = {
    downgrade: downgradeSavings,
    caching: cachingSavings,
    batch: batchSavings,
    routing: routingSavings,
    meterlineCommitted,
  };

  const monthlySavings = Math.max(0, currentMonthlyCost - optimisedMonthlyCost);

  const topOptions: ModelOption[] = candidatesWithCost
    .slice(0, 3)
    .map(({ model, tier, standardCost }) => ({
      model,
      tier,
      monthlyCost: standardCost,
      monthlySavingsVsCurrent: Math.max(0, currentMonthlyCost - standardCost),
      tradeOff: buildTradeOffNote(model, tier, currentModel),
    }));

  return {
    lineId: line.id,
    lineName: line.name,
    currentModel,
    recommendedModel,
    routingTargetModel,
    currentMonthlyCost,
    optimisedMonthlyCost,
    costWithMeterline,
    monthlySavings,
    annualSavings: monthlySavings * 12,
    levers,
    reason: buildReason(currentModel, recommendedModel, levers, line),
    topOptions,
  };
}

export function calculateWorkloadAudit(lines: WorkloadLine[]): CostAuditResult {
  const results = lines.map(calculateLineCost);

  const totalCurrentMonthlyCost = results.reduce(
    (sum, r) => sum + r.currentMonthlyCost,
    0,
  );
  const totalOptimisedMonthlyCost = results.reduce(
    (sum, r) => sum + r.optimisedMonthlyCost,
    0,
  );
  const totalCostWithMeterline = results.reduce(
    (sum, r) => sum + r.costWithMeterline,
    0,
  );
  const totalMonthlySavings = Math.max(
    0,
    totalCurrentMonthlyCost - totalOptimisedMonthlyCost,
  );

  const totalLevers = results.reduce<LeverBreakdown>(
    (acc, r) => ({
      downgrade: acc.downgrade + r.levers.downgrade,
      caching: acc.caching + r.levers.caching,
      batch: acc.batch + r.levers.batch,
      routing: acc.routing + r.levers.routing,
      meterlineCommitted: acc.meterlineCommitted + r.levers.meterlineCommitted,
    }),
    {
      downgrade: 0,
      caching: 0,
      batch: 0,
      routing: 0,
      meterlineCommitted: 0,
    },
  );

  return {
    lines: results,
    totalCurrentMonthlyCost,
    totalOptimisedMonthlyCost,
    totalCostWithMeterline,
    totalMonthlySavings,
    totalAnnualSavings: totalMonthlySavings * 12,
    totalMeterlineMonthlySavings: totalLevers.meterlineCommitted,
    totalLevers,
  };
}
