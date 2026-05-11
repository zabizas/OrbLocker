import {
  Amount,
  NormalizedTransaction,
  RiskLevel,
  RiskReport,
  RiskScore,
  RiskTag,
} from "../shared/models.js";
import { isUnlimitedERC20Approve } from "../shared/evmCalldata.js";

function baseRiskLevel(score: number): RiskLevel {
  if (score >= 86) return "critical";
  if (score >= 61) return "high";
  if (score >= 26) return "medium";
  return "low";
}

function percentageOfBalance(outflows: Amount[], totalUsdBalance?: number): number {
  if (!totalUsdBalance || totalUsdBalance <= 0) return 0;
  const outUsd = outflows.reduce(
    (sum, a) => sum + (a.usdEstimate ?? 0),
    0,
  );
  return (outUsd / totalUsdBalance) * 100;
}

export interface LocalRiskContext {
  totalUsdBalanceEstimate?: number;
  isNewDapp?: boolean;
  hasUnlimitedApprovalPattern?: boolean;
}

export function evaluateLocalRisk(
  tx: NormalizedTransaction,
  context: LocalRiskContext,
): RiskReport {
  const tags: RiskTag[] = [];
  let score = 0;

  // Heuristic: large outflow relative to balance
  const pct = percentageOfBalance(tx.outflows, context.totalUsdBalanceEstimate);
  if (pct >= 75) {
    score += 30;
    tags.push({
      id: "new_address_large_amount",
      severity: "high",
      description:
        "This transaction moves a large percentage of your estimated balance.",
    });
  } else if (pct >= 25) {
    score += 10;
  }

  // Heuristic: unlimited approval
  const unlimitedApprove =
    context.hasUnlimitedApprovalPattern ?? isUnlimitedERC20Approve(tx.raw.calldata);
  if (tx.txType === "token_approval" && unlimitedApprove) {
    score += 40;
    tags.push({
      id: "unlimited_approval",
      severity: "high",
      description: "This transaction appears to grant unlimited token approval.",
    });
  }

  // Heuristic: new dapp or contract
  if (context.isNewDapp) {
    score += 10;
    tags.push({
      id: "unknown_contract",
      severity: "medium",
      description:
        "You have not interacted with this dapp or contract before from this wallet.",
    });
  }

  // Heuristic: new address for user with significant amount
  if (tx.to?.isNewForUser && pct >= 10) {
    score += 20;
    tags.push({
      id: "new_address_large_amount",
      severity: "high",
      description:
        "You are sending a significant amount to a new address you have not used before.",
    });
  }

  // Clamp score to [0, 100]
  score = Math.max(0, Math.min(100, score));

  const risk: RiskScore = {
    score,
    level: baseRiskLevel(score),
    tags,
    sources: ["local_heuristic"],
  };

  return { tx, risk };
}

