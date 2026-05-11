declare const chrome: any;

const SIGNSCOPE_NEXT_TX_KEY = "orbelocker_signscope_next_tx";

function main() {
  document.getElementById("btn-close-demo")?.addEventListener("click", () => {
    window.close();
  });

  document.getElementById("btn-block-demo")?.addEventListener("click", () => {
    window.close();
  });

  document.getElementById("btn-arm-next")?.addEventListener("click", () => {
    chrome.storage.sync.set({ [SIGNSCOPE_NEXT_TX_KEY]: true }, () => {
      window.close();
    });
  });
}

document.addEventListener("DOMContentLoaded", main);
