import type { NormalizedTransaction, RiskLevel, RiskReport } from "./models.js";
import { isUnlimitedERC20Approve } from "./evmCalldata.js";

export type SignScopeEmphasis = "danger" | "warning" | "neutral";

export interface SignScopeLine {
  prefix: string;
  value: string;
  emphasis: SignScopeEmphasis;
}

export interface SignScopeModel {
  title: string;
  lines: SignScopeLine[];
  contractRiskLabel: string;
  /** When false, user can only cancel (policy block). */
  canProceedToWallet: boolean;
}

function formatEthFromWeiHex(valueHex: string | undefined): string | null {
  const hex = valueHex?.startsWith("0x") ? valueHex : "0x0";
  try {
    const wei = BigInt(hex);
    if (wei === 0n) return null;
    const whole = wei / 10n ** 18n;
    const frac = wei % 10n ** 18n;
    const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "");
    if (fracStr.length === 0) return `${whole} ETH`;
    const trimmed = fracStr.slice(0, 6).replace(/0+$/, "");
    return `${whole}.${trimmed} ETH`;
  } catch {
    return null;
  }
}

function riskLevelToScoreLabel(level: RiskLevel): string {
  switch (level) {
    case "critical":
      return "CRITICAL";
    case "high":
      return "HIGH";
    case "medium":
      return "MEDIUM";
    default:
      return "LOW";
  }
}

export function buildSignScopeModel(
  tx: NormalizedTransaction,
  report: RiskReport,
  policyBlocks: boolean,
): SignScopeModel {
  const lines: SignScopeLine[] = [];
  const calldata = tx.raw.calldata;
  const sel = (calldata ?? "").toLowerCase().slice(0, 10);

  const ethOut = tx.outflows.find(
    (o) => !o.token.address && (o.token.symbol === "ETH" || o.token.decimals === 18),
  );
  const ethStr = formatEthFromWeiHex(ethOut?.raw);
  if (ethStr) {
    lines.push({
      prefix: "Send:",
      value: ethStr,
      emphasis: "danger",
    });
  }

  if (sel === "0x095ea7b3") {
    const unlimited = isUnlimitedERC20Approve(calldata);
    lines.push({
      prefix: "Approve:",
      value: unlimited ? "Unlimited token spend" : "Limited token allowance",
      emphasis: unlimited ? "danger" : "warning",
    });
  }

  if (sel === "0xa22cb465") {
    lines.push({
      prefix: "Grant:",
      value: "NFT transfer permissions",
      emphasis: "warning",
    });
  }

  if (lines.length === 0) {
    const hint = tx.descriptionHint ?? "Sign a contract transaction";
    lines.push({
      prefix: "You will:",
      value: hint,
      emphasis: "neutral",
    });
  }

  const level = report.risk.level;
  const title =
    level === "critical" || level === "high" || policyBlocks
      ? "Risk Detected"
      : "SignScope review";

  return {
    title,
    lines,
    contractRiskLabel: `Contract Risk Score: ${riskLevelToScoreLabel(level)}`,
    canProceedToWallet: !policyBlocks,
  };
}
