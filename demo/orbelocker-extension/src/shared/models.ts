// Shared models for OrbLocker extension

export type ChainId = string; // e.g. "eip155:1", "eip155:42161", "solana:mainnet"

export type TxType =
  | "native_transfer"
  | "token_transfer"
  | "token_approval"
  | "contract_call"
  | "nft_transfer"
  | "bridge"
  | "signature_only";

export interface TokenInfo {
  chainId: ChainId;
  address?: string;
  symbol?: string;
  decimals?: number;
}

export interface Amount {
  token: TokenInfo;
  raw: string; // big integer as string
  usdEstimate?: number;
}

export type TrustLevel = "trusted" | "restricted" | "blocked" | "unknown";

export interface Party {
  address: string;
  label?: string;
  trustLevel?: TrustLevel;
  isNewForUser?: boolean;
}

export interface NormalizedTransaction {
  id: string;
  chainId: ChainId;
  txType: TxType;
  from: Party;
  to?: Party;
  dappDomain?: string;
  walletType: "metamask" | "rabby" | "phantom" | "other";
  outflows: Amount[];
  inflows: Amount[];
  raw: {
    method?: string;
    calldata?: string;
    gasLimit?: string;
    gasPrice?: string;
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
  };
  descriptionHint?: string;
  createdAt: number;
}

export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface RiskTag {
  id:
    | "phishing_domain"
    | "drainer_pattern"
    | "unlimited_approval"
    | "new_address_large_amount"
    | "high_slippage"
    | "unknown_contract"
    | "suspicious_bridge"
    | "social_engineering_suspected"
    | "sudden_behavior_change"
    | "domain_recently_created"
    | "manual_override_history"
    | (string & {});
  severity: RiskLevel;
  description: string;
}

export interface RiskScore {
  score: number; // 0–100
  level: RiskLevel;
  tags: RiskTag[];
  sources: ("local_heuristic" | "cloud_reputation" | "user_policy")[];
}

export interface RiskReport {
  tx: NormalizedTransaction;
  risk: RiskScore;
}

export type ActionType =
  | "allow"
  | "warn"
  | "require_delay"
  | "require_phrase"
  | "block";

export interface PolicyCondition {
  field: string;
  op: "eq" | "neq" | "gt" | "lt" | "gte" | "lte" | "in" | "contains";
  value: unknown;
}

export interface PolicyRule {
  id: string;
  label: string;
  enabled: boolean;
  conditions: PolicyCondition[];
  action: ActionType;
  requireHoldSeconds?: number;
  requirePhrase?: string;
  logOnly?: boolean;
  priority: number;
}

export interface PolicyProfile {
  id: "restricted" | "balanced" | "degens" | (string & {});
  label: string;
  description: string;
  rules: PolicyRule[];
}

export interface ActionDecision {
  action: ActionType;
  requireHoldSeconds?: number;
  requirePhrase?: string;
  reasons: string[];
}

