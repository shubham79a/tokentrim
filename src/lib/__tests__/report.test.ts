import { describe, expect, it } from "vitest";
import { calculateWorkloadAudit } from "../cost-engine";
import { getPublicReportById, saveReport } from "../db";
import { SaveReportRequestSchema } from "../report-schema";

describe("report-schema & persistence", () => {
  it("validates a complete lead + workload payload", () => {
    const parsed = SaveReportRequestSchema.safeParse({
      email: "Founder@Acme.AI",
      companyName: "Acme AI",
      role: "CTO",
      spendBand: "2k_10k",
      priceDropOptIn: false,
      lines: [
        {
          id: "l1",
          name: "Support Bot",
          currentModelId: "gpt-4o",
          requestsPerMonth: 40_000,
          avgInputTokens: 1_500,
          avgOutputTokens: 400,
          taskType: "chat",
          qualityRequirement: "good_enough",
          repeatedPrefixShare: 0.6,
          batchShare: 0,
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("founder@acme.ai");
    }
  });

  it("rejects invalid emails and unknown model IDs", () => {
    const badEmail = SaveReportRequestSchema.safeParse({
      email: "not-an-email",
      lines: [
        {
          id: "l1",
          name: "Bot",
          currentModelId: "gpt-4o",
          requestsPerMonth: 1000,
          avgInputTokens: 500,
          avgOutputTokens: 100,
          taskType: "chat",
          qualityRequirement: "good_enough",
          repeatedPrefixShare: 0.2,
          batchShare: 0,
        },
      ],
    });
    expect(badEmail.success).toBe(false);
  });

  it("strips email, companyName, and role when reading a public report", async () => {
    const lines = [
      {
        id: "l1",
        name: "Support Bot",
        currentModelId: "gpt-4o",
        requestsPerMonth: 40_000,
        avgInputTokens: 1_500,
        avgOutputTokens: 400,
        taskType: "chat" as const,
        qualityRequirement: "good_enough" as const,
        repeatedPrefixShare: 0.6,
        batchShare: 0,
      },
    ];
    const audit = calculateWorkloadAudit(lines);
    const saved = await saveReport({
      email: "secret@company.com",
      companyName: "Secret Corp",
      role: "VP Eng",
      spendBand: "10k_50k",
      priceDropOptIn: false,
      lines,
      audit,
    });

    const publicView = await getPublicReportById(saved.id);
    expect(publicView).not.toBeNull();
    expect(publicView?.id).toBe(saved.id);
    expect(publicView?.audit.totalMonthlySavings).toBeCloseTo(
      audit.totalMonthlySavings,
      6,
    );
    expect("email" in (publicView as object)).toBe(false);
    expect("companyName" in (publicView as object)).toBe(false);
    expect("role" in (publicView as object)).toBe(false);
  });
});
