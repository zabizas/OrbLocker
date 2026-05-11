declare const chrome: any;
import { PolicyProfile } from "./shared/models.js";

const ORBELOCKER_ENABLED_KEY = "orbelocker_enabled";
const LINKED_WALLETS_KEY = "orbelocker_linked_wallets";
const SIGNSCOPE_NEXT_TX_KEY = "orbelocker_signscope_next_tx";

function setProfileBadge(profile: PolicyProfile) {
  const el = document.getElementById("profile-badge");
  if (!el) return;
  el.textContent = profile.label;
  const level = profile.id === "restricted" || profile.id === "balanced" || profile.id === "degens" ? profile.id : "";
  el.setAttribute("data-level", level);
}

function initOrbelockerToggle() {
  const toggle = document.getElementById("orbelocker-toggle") as HTMLInputElement | null;
  if (!toggle) return;
  chrome.storage.sync.get([ORBELOCKER_ENABLED_KEY], (result: Record<string, boolean>) => {
    const enabled = result[ORBELOCKER_ENABLED_KEY];
    toggle.checked = enabled !== false;
  });
  toggle.addEventListener("change", () => {
    const enabling = toggle.checked;
    const message = enabling
      ? "Turn OrbLocker on? Transaction warnings and blocks will apply based on your profile."
      : "Turn OrbLocker off? You won’t get transaction warnings or blocks.";
    if (!confirm(message)) {
      toggle.checked = !enabling;
      return;
    }
    chrome.storage.sync.set({ [ORBELOCKER_ENABLED_KEY]: toggle.checked });
  });
}

function initOpenOptions() {
  const btn = document.getElementById("open-options");
  if (!btn) return;
  btn.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });
}

function initOpenSidePanel() {
  const btn = document.getElementById("open-sidepanel");
  if (!btn || !chrome.sidePanel || !chrome.windows) return;

  btn.addEventListener("click", () => {
    chrome.windows.getCurrent((win: any) => {
      if (!win || typeof win.id !== "number") return;
      chrome.sidePanel
        .open({
          windowId: win.id,
        })
        .catch(() => {
          // Silently ignore if side panel is not available.
        });
    });
  });
}

async function loadProfile() {
  try {
    const response = await chrome.runtime.sendMessage({
      type: "orbelocker_get_profile",
    });
    if (response && response.type === "orbelocker_profile") {
      setProfileBadge(response.profile as PolicyProfile);
    }
  } catch (e) {
    console.warn("Failed to load OrbLocker profile", e);
  }
}

function setWalletStatusDisplay(wallets: string[]) {
  const el = document.getElementById("wallet-names");
  if (!el) return;
  if (wallets.length) {
    el.textContent = wallets.join(", ");
  } else {
    el.textContent = "No wallet linked";
  }
}

async function loadWalletStatus() {
  return new Promise<void>((resolve) => {
    chrome.storage.sync.get([LINKED_WALLETS_KEY], (result: Record<string, string[] | undefined>) => {
      const linked = result[LINKED_WALLETS_KEY];
      setWalletStatusDisplay(Array.isArray(linked) ? linked : []);
      resolve();
    });
  });
}

async function connectWallet() {
  const btn = document.getElementById("connect-wallet") as HTMLButtonElement | null;
  if (btn) btn.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({ type: "orbelocker_get_wallets" });
    if (response?.type === "orbelocker_wallets" && Array.isArray(response.wallets) && response.wallets.length > 0) {
      const wallets = response.wallets as string[];
      await new Promise<void>((res) => {
        chrome.storage.sync.set({ [LINKED_WALLETS_KEY]: wallets }, res);
      });
      setWalletStatusDisplay(wallets);
    } else {
      alert("No wallet detected on this page. Open a dapp where your wallet is connected, then click Connect wallet again.");
    }
  } catch {
    alert("Could not detect wallet. Open a dapp where your wallet is connected and try again.");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function initConnectWallet() {
  const btn = document.getElementById("connect-wallet");
  if (!btn) return;
  btn.addEventListener("click", () => void connectWallet());
  chrome.storage.onChanged.addListener((changes: Record<string, { newValue?: string[] }>, areaName: string) => {
    if (areaName !== "sync" || !changes[LINKED_WALLETS_KEY]) return;
    const next = changes[LINKED_WALLETS_KEY]?.newValue;
    setWalletStatusDisplay(Array.isArray(next) ? next : []);
  });
}

function setSignScopeHint(armed: boolean) {
  const el = document.getElementById("signscope-status");
  if (!el) return;
  if (armed) {
    el.style.display = "block";
    el.textContent =
      "SignScope is armed: your next transaction on a dapp will show the same review screen before it is sent.";
  } else {
    el.style.display = "none";
    el.textContent = "";
  }
}

function refreshSignScopeArmedHint() {
  chrome.storage.sync.get([SIGNSCOPE_NEXT_TX_KEY], (r: Record<string, unknown>) => {
    setSignScopeHint(r[SIGNSCOPE_NEXT_TX_KEY] === true);
  });
}

function openSignScopeDemoWindow() {
  if (!chrome.windows?.create) {
    alert("SignScope demo requires chrome.windows (use Chrome or Edge).");
    return;
  }
  const url = chrome.runtime.getURL("src/signscope-demo.html");
  chrome.windows.create(
    {
      url,
      type: "popup",
      width: 500,
      height: 720,
      focused: true,
    },
    () => {
      const err = chrome.runtime?.lastError;
      if (err?.message) {
        console.warn(err.message);
      }
    },
  );
}

function initPayWithOrblocker() {
  const btn = document.getElementById("pay-with-orblocker");
  if (!btn) return;
  btn.addEventListener("click", () => {
    openSignScopeDemoWindow();
  });
  chrome.storage.onChanged.addListener((changes: Record<string, { newValue?: unknown }>, areaName: string) => {
    if (areaName !== "sync" || !changes[SIGNSCOPE_NEXT_TX_KEY]) return;
    setSignScopeHint(changes[SIGNSCOPE_NEXT_TX_KEY]?.newValue === true);
  });
}

function main() {
  initOpenOptions();
  initOpenSidePanel();
  initOrbelockerToggle();
  initConnectWallet();
  initPayWithOrblocker();
  refreshSignScopeArmedHint();
  void loadProfile();
  void loadWalletStatus();
}

document.addEventListener("DOMContentLoaded", main);

