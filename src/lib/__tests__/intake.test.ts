import { describe, expect, it } from "vitest";
import {
  HARD_MAX_DAILY_SPEND_USD,
  IntakeGuardrails,
} from "../intake-guardrails";
import { parseAndValidateIntakeJson } from "../intake-schema";

describe("intake-schema & guardrails", () => {
  it("parses valid LLM JSON output (including markdown fences) and preserves inferredFields", () => {
    const llmOutput = `\`\`\`json
    {
      "lines": [
        {
          "name": "Support Bot",
          "currentModelId": "gpt-4o",
          "requestsPerMonth": 40000,
          "avgInputTokens": 1800,
          "avgOutputTokens": 400,
          "taskType": "chat",
          "qualityRequirement": "good_enough",
          "repeatedPrefixShare": 0.6,
          "batchShare": 0,
          "inferredFields": ["currentModelId", "avgInputTokens", "avgOutputTokens", "repeatedPrefixShare"]
        }
      ]
    }
    \`\`\``;

    const result = parseAndValidateIntakeJson(llmOutput);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lines).toHaveLength(1);
      expect(result.lines[0].currentModelId).toBe("gpt-4o");
      expect(result.lines[0].inferredFields).toContain("avgInputTokens");
    }
  });

  it("rejects malformed JSON, unknown model IDs, and out-of-range fractions", () => {
    expect(parseAndValidateIntakeJson("not json at all").ok).toBe(false);
    expect(parseAndValidateIntakeJson("{}").ok).toBe(false);

    const invalidModelPayload = JSON.stringify({
      lines: [
        {
          name: "Bad Model",
          currentModelId: "non-existent-model-99",
          requestsPerMonth: 1000,
          avgInputTokens: 500,
          avgOutputTokens: 100,
          taskType: "chat",
          qualityRequirement: "good_enough",
          repeatedPrefixShare: 0.5,
          batchShare: 0,
          inferredFields: [],
        },
      ],
    });
    expect(parseAndValidateIntakeJson(invalidModelPayload).ok).toBe(false);

    const invalidFractionPayload = JSON.stringify({
      lines: [
        {
          name: "Bad Share",
          currentModelId: "gpt-4o",
          requestsPerMonth: 1000,
          avgInputTokens: 500,
          avgOutputTokens: 100,
          taskType: "chat",
          qualityRequirement: "good_enough",
          repeatedPrefixShare: 1.5,
          batchShare: 0,
          inferredFields: [],
        },
      ],
    });
    expect(parseAndValidateIntakeJson(invalidFractionPayload).ok).toBe(false);
  });

  it("enforces per-IP rate limiting within the sliding window", () => {
    const guardrails = new IntakeGuardrails(5.0, 2, 60_000);
    const t0 = 1_700_000_000_000;

    expect(guardrails.checkRateLimit("1.2.3.4", t0).allowed).toBe(true);
    expect(guardrails.checkRateLimit("1.2.3.4", t0 + 100).allowed).toBe(true);
    expect(guardrails.checkRateLimit("1.2.3.4", t0 + 200).allowed).toBe(false);
    // Different IP is unaffected
    expect(guardrails.checkRateLimit("5.6.7.8", t0 + 200).allowed).toBe(true);
    // Original IP recovers after window expires
    expect(guardrails.checkRateLimit("1.2.3.4", t0 + 61_000).allowed).toBe(true);
  });

  it("enforces hard $5/day spend cap and resets on next UTC day", () => {
    const guardrails = new IntakeGuardrails(999, 10, 60_000); // attempts to exceed $5
    const day1 = Date.UTC(2026, 11, 16, 10, 0, 0);
    const day2 = Date.UTC(2026, 11, 17, 0, 1, 0);

    expect(guardrails.canSpend(HARD_MAX_DAILY_SPEND_USD, day1)).toBe(true);
    guardrails.recordSpend(HARD_MAX_DAILY_SPEND_USD, day1);
    expect(guardrails.canSpend(0.01, day1)).toBe(false);

    // Resets on new UTC day
    expect(guardrails.canSpend(0.01, day2)).toBe(true);
  });
});
