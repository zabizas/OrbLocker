import {
  ActionDecision,
  PolicyProfile,
  RiskReport,
} from "../shared/models.js";

export function evaluatePolicy(
  report: RiskReport,
  profile: PolicyProfile,
): ActionDecision {
  const reasons: string[] = [];
  const { risk } = report;

  // Simple profile-wise default mapping; custom rules can be added later
  if (profile.id === "restricted") {
    if (risk.level === "critical" || risk.level === "high") {
      reasons.push(
        "Restricted profile blocks high and critical risk transactions by default.",
      );
      return { action: "block", reasons };
    }
    if (risk.level === "medium") {
      reasons.push(
        "Restricted profile requires extra confirmation for medium risk transactions.",
      );
      return {
        action: "require_phrase",
        requirePhrase: "I accept the risk",
        requireHoldSeconds: 10,
        reasons,
      };
    }
    reasons.push("Restricted profile allows low risk transactions with logging.");
    return { action: "allow", reasons };
  }

  if (profile.id === "degens") {
    if (risk.level === "critical") {
      reasons.push(
        "Even in Degens profile, critical risk transactions are strongly discouraged.",
      );
      return {
        action: "warn",
        reasons,
      };
    }
    if (risk.level === "high") {
      reasons.push("Degens profile allows high risk with a visible warning.");
      return { action: "warn", reasons };
    }
    reasons.push("Degens profile allows low and medium risk with minimal friction.");
    return { action: "allow", reasons };
  }

  // Balanced and custom behaviour
  if (risk.level === "critical") {
    reasons.push(
      "Balanced profile blocks critical risk transactions unless explicitly overridden.",
    );
    return { action: "block", reasons };
  }
  if (risk.level === "high") {
    reasons.push(
      "Balanced profile requires additional confirmation for high risk transactions.",
    );
    return {
      action: "require_delay",
      requireHoldSeconds: 5,
      reasons,
    };
  }
  if (risk.level === "medium") {
    reasons.push("Balanced profile warns but allows medium risk transactions.");
    return {
      action: "warn",
      reasons,
    };
  }

  reasons.push("Balanced profile allows low risk transactions.");
  return { action: "allow", reasons };
}

