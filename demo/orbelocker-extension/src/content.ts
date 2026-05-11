declare const chrome: any;
import { NormalizedTransaction, TxType } from "./shared/models.js";
import { inferEvmTxType } from "./shared/evmCalldata.js";
import { showSignScopeOverlay } from "./content/signscope-overlay.js";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      [key: string]: unknown;
    };
  }
}

const SIGNSCOPE_NEXT_TX_KEY = "orbelocker_signscope_next_tx";

function getSignScopeNextTxArmed(): Promise<boolean> {
  return new Promise((resolve) => {
    chrome.storage.sync.get([SIGNSCOPE_NEXT_TX_KEY], (r: Record<string, unknown>) => {
      resolve(r[SIGNSCOPE_NEXT_TX_KEY] === true);
    });
  });
}

function clearSignScopeNextTxArmed(): void {
  chrome.storage.sync.set({ [SIGNSCOPE_NEXT_TX_KEY]: false });
}

function createNormalizedFromEthSend(
  params: any[],
  origin: string,
): NormalizedTransaction | null {
  const tx = params?.[0];
  if (!tx || typeof tx !== "object") return null;

  const now = Date.now();
  const from = String((tx as any).from ?? "");
  const to = String((tx as any).to ?? "");
  const valueHex = (tx as any).value ?? "0x0";
  const data = (tx as any).data as string | undefined;

  const amountRaw = typeof valueHex === "string" ? valueHex : "0x0";
  const hasTo = !!to;
  const txType = inferEvmTxType(data, hasTo);

  const normalized: NormalizedTransaction = {
    id: `${now}-${Math.random().toString(36).slice(2)}`,
    chainId: "eip155:1",
    txType,
    from: { address: from },
    to: to ? { address: to } : undefined,
    dappDomain: origin,
    walletType: "metamask",
    outflows: [
      {
        token: {
          chainId: "eip155:1",
          symbol: "ETH",
          decimals: 18,
        },
        raw: amountRaw,
      },
    ],
    inflows: [],
    raw: {
      method: "eth_sendTransaction",
      calldata: data,
      gasLimit: (tx as any).gas,
      gasPrice: (tx as any).gasPrice,
      maxFeePerGas: (tx as any).maxFeePerGas,
      maxPriorityFeePerGas: (tx as any).maxPriorityFeePerGas,
    },
    descriptionHint: "Native transfer / contract call",
    createdAt: now,
  };

  return normalized;
}

function wrapEthereumProvider() {
  if (!window.ethereum) return;
  const originalRequest = window.ethereum.request.bind(window.ethereum);

  window.ethereum.request = async (args: { method: string; params?: unknown[] }) => {
    if (args.method === "eth_sendTransaction") {
      const origin = window.location.hostname;
      const normalized = createNormalizedFromEthSend(
        (args.params ?? []) as any[],
        origin,
      );

      if (normalized) {
        try {
          const decisionResponse = await chrome.runtime.sendMessage({
            type: "orbelocker_evaluate_tx",
            tx: normalized,
          });

          if (
            decisionResponse &&
            decisionResponse.type === "orbelocker_tx_decision"
          ) {
            const { decision, report, alertSystemEnabled } = decisionResponse;
            const armed = await getSignScopeNextTxArmed();

            const riskLevel = report?.risk?.level as string | undefined;
            const riskTier =
              riskLevel === "medium" ||
              riskLevel === "high" ||
              riskLevel === "critical";

            const showSignScope =
              armed ||
              riskTier ||
              decision.action === "block" ||
              decision.action !== "allow";

            if (armed) {
              clearSignScopeNextTxArmed();
            }

            if (showSignScope) {
              const choice = await showSignScopeOverlay(normalized, report, decision);
              if (choice === "block") {
                throw new Error("Transaction cancelled in SignScope.");
              }
              if (decision.action === "block") {
                throw new Error(
                  "Transaction blocked by OrbLocker due to high risk.",
                );
              }
            } else if (
              alertSystemEnabled &&
              (decision.action === "warn" ||
                decision.action === "require_delay" ||
                decision.action === "require_phrase")
            ) {
              const reasons = decision.reasons?.length
                ? "\n\n" + decision.reasons.join("\n")
                : "";
              // eslint-disable-next-line no-alert
              alert(
                "OrbLocker pre-warning: this transaction may be risky. Review before proceeding." +
                  reasons,
              );
            }
          }
        } catch (e) {
          if (e instanceof Error && e.message.includes("SignScope")) {
            throw e;
          }
          if (e instanceof Error && e.message.includes("blocked by OrbLocker")) {
            throw e;
          }
          if (e instanceof Error && e.message.includes("cancelled in SignScope")) {
            throw e;
          }
          console.warn("OrbLocker evaluation failed, proceeding normally.", e);
        }
      }
    }

    return originalRequest(args);
  };
}

function getDetectedWallets(): string[] {
  const wallets: string[] = [];
  if (typeof window === "undefined") return wallets;
  const w = window as Window & {
    ethereum?: { isMetaMask?: boolean; isRabby?: boolean };
    phantom?: { solana?: unknown };
    solana?: unknown;
  };
  if (w.ethereum?.isMetaMask) wallets.push("MetaMask");
  else if (w.ethereum?.isRabby) wallets.push("Rabby");
  else if (w.ethereum) wallets.push("EVM wallet");
  if (w.phantom?.solana || w.solana) {
    if (!wallets.includes("Phantom")) wallets.push("Phantom");
  }
  return wallets;
}

chrome.runtime.onMessage.addListener(
  (msg: { type: string }, _sender: unknown, sendResponse: (r: unknown) => void) => {
    if (msg.type === "orbelocker_get_wallets") {
      sendResponse({ type: "orbelocker_wallets", wallets: getDetectedWallets() });
    }
    return false;
  },
);

wrapEthereumProvider();
