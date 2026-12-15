import { describe, expect, it } from "vitest";
import {
  METERLINE_COMMITTED_DISCOUNT,
  ROUTING_EASY_SHARE,
  calculateLineCost,
  calculateWorkloadAudit,
  computeStandardMonthlyCost,
} from "../cost-engine";
import { MODELS, getModelById } from "../models";
import type { WorkloadLine } from "../types";

describe("cost-engine", () => {
  it("computes baseline monthly cost accurately from published per-1M token prices", () => {
    const gpt4o = getModelById("gpt-4o");
    // 1M input tokens ($2.50) + 500k output tokens ($5.00) = $7.50
    const cost = computeStandardMonthlyCost(gpt4o, 1_000, 1_000, 500);
    expect(cost).toBeCloseTo(7.5, 6);
  });

  it("never double-counts levers: caching & batch apply to the recommended model, not the replaced one", () => {
    const line: WorkloadLine = {
      id: "support-bot",
      name: "Support Bot",
      currentModelId: "claude-opus-5-5", // $4 in / $20 out
      requestsPerMonth: 40_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedPrefixShare: 0.6,
      batchShare: 0.5,
    };

    const result = calculateLineCost(line);

    // 1. Recommended model should be mid-tier (or frontier) and cheaper than Opus 5.5
    expect(result.recommendedModel.id).not.toBe("claude-opus-5-5");
    expect(result.levers.downgrade).toBeGreaterThan(0);

    // 2. Waterfall identity: sum of 4 optimisation levers equals total monthly savings
    const sumOfLevers =
      result.levers.downgrade +
      result.levers.caching +
      result.levers.batch +
      result.levers.routing;
    expect(sumOfLevers).toBeCloseTo(result.monthlySavings, 6);
    expect(result.currentMonthlyCost - sumOfLevers).toBeCloseTo(
      result.optimisedMonthlyCost,
      6,
    );

    // 3. Total savings can never exceed current monthly cost
    expect(sumOfLevers).toBeLessThanOrEqual(result.currentMonthlyCost);
    expect(result.optimisedMonthlyCost).toBeGreaterThanOrEqual(0);
  });

  it("respects 'must_stay_frontier' quality requirement and never recommends mid/budget models", () => {
    const line: WorkloadLine = {
      id: "code-review",
      name: "PR Reviewer",
      currentModelId: "claude-opus-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 4_000,
      avgOutputTokens: 1_000,
      taskType: "code",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixShare: 0.5,
      batchShare: 0,
    };

    const result = calculateLineCost(line);
    expect(result.recommendedModel.tiers.code).toBe("frontier");

    // Routing still models shifting 30% of simple requests to a budget model
    expect(result.levers.routing).toBeGreaterThan(0);
    expect(ROUTING_EASY_SHARE).toBe(0.3);
  });

  it("does not apply routing savings when the recommended model is already budget tier", () => {
    const line: WorkloadLine = {
      id: "nightly-tagger",
      name: "Nightly Ticket Tagger",
      currentModelId: "gpt-4o",
      requestsPerMonth: 200_000,
      avgInputTokens: 500,
      avgOutputTokens: 50,
      taskType: "classification",
      qualityRequirement: "cheapest",
      repeatedPrefixShare: 0.4,
      batchShare: 1.0,
    };

    const result = calculateLineCost(line);
    expect(result.recommendedModel.tiers.classification).toBe("budget");
    expect(result.levers.routing).toBe(0);
    expect(result.routingTargetModel).toBeNull();
  });

  it("does not invent savings for an already-optimal workload", () => {
    const line: WorkloadLine = {
      id: "already-cheap",
      name: "Ultra-Lean Classifier",
      currentModelId: "llama-3.1-8b-instant",
      requestsPerMonth: 50_000,
      avgInputTokens: 200,
      avgOutputTokens: 50,
      taskType: "classification",
      qualityRequirement: "cheapest",
      repeatedPrefixShare: 0,
      batchShare: 0,
    };

    const result = calculateLineCost(line);
    expect(result.recommendedModel.id).toBe("llama-3.1-8b-instant");
    expect(result.levers.downgrade).toBe(0);
    expect(result.levers.caching).toBe(0);
    expect(result.levers.batch).toBe(0);
    expect(result.levers.routing).toBe(0);
    expect(result.monthlySavings).toBe(0);
  });

  it("aggregates multi-line workloads and applies Meterline 20% committed capacity discount cleanly", () => {
    const lines: WorkloadLine[] = [
      {
        id: "l1",
        name: "Support Chat",
        currentModelId: "gpt-4o",
        requestsPerMonth: 40_000,
        avgInputTokens: 1_500,
        avgOutputTokens: 400,
        taskType: "chat",
        qualityRequirement: "good_enough",
        repeatedPrefixShare: 0.5,
        batchShare: 0,
      },
      {
        id: "l2",
        name: "Nightly Batch",
        currentModelId: "claude-sonnet-5-5",
        requestsPerMonth: 200_000,
        avgInputTokens: 800,
        avgOutputTokens: 100,
        taskType: "classification",
        qualityRequirement: "cheapest",
        repeatedPrefixShare: 0.3,
        batchShare: 1.0,
      },
    ];

    const audit = calculateWorkloadAudit(lines);
    expect(audit.lines).toHaveLength(2);
    expect(audit.totalAnnualSavings).toBeCloseTo(
      audit.totalMonthlySavings * 12,
      6,
    );
    expect(audit.totalMeterlineMonthlySavings).toBeCloseTo(
      audit.totalOptimisedMonthlyCost * METERLINE_COMMITTED_DISCOUNT,
      6,
    );
    expect(audit.totalCostWithMeterline).toBeCloseTo(
      audit.totalOptimisedMonthlyCost * (1 - METERLINE_COMMITTED_DISCOUNT),
      6,
    );
  });

  it("supports all 6 required providers with flagship, mid-tier, and smallest models", () => {
    const providers = new Set(MODELS.map((m) => m.provider));
    expect(providers).toEqual(
      new Set(["openai", "anthropic", "google", "mistral", "deepseek", "groq"]),
    );
  });
});
