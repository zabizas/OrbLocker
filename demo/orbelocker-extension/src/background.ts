declare const chrome: any;
import {
  ActionDecision,
  NormalizedTransaction,
  PolicyProfile,
  RiskReport,
} from "./shared/models.js";
import {
  evaluateLocalRisk,
  LocalRiskContext,
} from "./background/riskEngine.js";
import { evaluatePolicy } from "./background/policyEngine.js";

type IncomingMessage =
  | {
      type: "orbelocker_evaluate_tx";
      tx: NormalizedTransaction;
    }
  | {
      type: "orbelocker_get_profile";
    }
  | {
      type: "orbelocker_get_wallets";
    };

type OutgoingMessage =
  | {
      type: "orbelocker_tx_decision";
      report: RiskReport;
      decision: ActionDecision;
      alertSystemEnabled: boolean;
    }
  | {
      type: "orbelocker_profile";
      profile: PolicyProfile;
    };

const DEFAULT_PROFILE: PolicyProfile = {
  id: "balanced",
  label: "Balanced",
  description: "Recommended defaults: block critical, warn on high, soft warnings for medium.",
  rules: [],
};

function getCurrentProfile(): Promise<PolicyProfile> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["orbelocker_profile"], (result: any) => {
      const stored = result["orbelocker_profile"] as PolicyProfile | undefined;
      if (stored) {
        if (stored.id === "paranoid") {
          resolve({ ...stored, id: "restricted", label: "Restricted" });
        } else {
          resolve(stored);
        }
      } else {
        resolve(DEFAULT_PROFILE);
      }
    });
  });
}

async function handleEvaluateTx(
  tx: NormalizedTransaction,
  sendResponse: (msg: OutgoingMessage) => void,
) {
  const storage = await new Promise<{ orbelocker_enabled?: boolean }>((resolve) => {
    chrome.storage.sync.get(["orbelocker_enabled"], (result: any) => resolve(result));
  });

  if (storage.orbelocker_enabled === false) {
    sendResponse({
      type: "orbelocker_tx_decision",
      report: { tx, risk: { score: 0, level: "low", tags: [], sources: [] } },
      decision: { action: "allow", reasons: ["OrbLocker is off."] },
      alertSystemEnabled: false,
    });
    return;
  }

  const profile = await getCurrentProfile();
  const context: LocalRiskContext = {
    totalUsdBalanceEstimate: undefined,
    isNewDapp: true,
  };

  const report = evaluateLocalRisk(tx, context);
  const decision = evaluatePolicy(report, profile);

  const outgoing: OutgoingMessage = {
    type: "orbelocker_tx_decision",
    report,
    decision,
    alertSystemEnabled: true,
  };
  sendResponse(outgoing);
}

chrome.runtime.onMessage.addListener(
  (message: IncomingMessage, _sender: any, sendResponse: (msg: OutgoingMessage) => void) => {
    if (message.type === "orbelocker_evaluate_tx") {
      void handleEvaluateTx(message.tx, sendResponse);
      return true; // keep channel open for async response
    }
    if (message.type === "orbelocker_get_profile") {
      void getCurrentProfile().then((profile) => {
        const outgoing: OutgoingMessage = {
          type: "orbelocker_profile",
          profile,
        };
        sendResponse(outgoing);
      });
      return true;
    }
    if (message.type === "orbelocker_get_wallets") {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs: { id?: number }[]) => {
        const tab = tabs[0];
        if (!tab?.id) {
          sendResponse({ type: "orbelocker_wallets", wallets: [] } as any);
          return;
        }
        chrome.tabs.sendMessage(
          tab.id,
          { type: "orbelocker_get_wallets" },
          (response: { type: string; wallets?: string[] } | undefined) => {
            if (chrome.runtime.lastError || !response?.wallets) {
              sendResponse({ type: "orbelocker_wallets", wallets: [] } as any);
            } else {
              sendResponse({ type: "orbelocker_wallets", wallets: response.wallets } as any);
            }
          },
        );
      });
      return true;
    }
    return false;
  },
);

