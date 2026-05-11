import type { ActionDecision, NormalizedTransaction, RiskReport } from "../shared/models.js";
import { buildSignScopeModel } from "../shared/signScopeModel.js";

const HOST_ID = "orb-locker-signscope-host";

export function removeSignScopeHostIfPresent(): void {
  document.getElementById(HOST_ID)?.remove();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function showSignScopeOverlay(
  tx: NormalizedTransaction,
  report: RiskReport,
  decision: ActionDecision,
): Promise<"proceed" | "block"> {
  removeSignScopeHostIfPresent();
  const policyBlocks = decision.action === "block";
  const model = buildSignScopeModel(tx, report, policyBlocks);

  return new Promise((resolve) => {
    const finish = (v: "proceed" | "block") => {
      removeSignScopeHostIfPresent();
      resolve(v);
    };

    const host = document.createElement("div");
    host.id = HOST_ID;
    host.setAttribute(
      "style",
      "all:initial;position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;",
    );

    const shadow = host.attachShadow({ mode: "open" });
    const root = document.createElement("div");
    root.setAttribute("style", "box-sizing:border-box;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);padding:16px;");

    const linesHtml = model.lines
      .map((line) => {
        const cls =
          line.emphasis === "danger"
            ? "val danger"
            : line.emphasis === "warning"
              ? "val warn"
              : "val neutral";
        return `<li><span class="prefix">${escapeHtml(line.prefix)}</span> <span class="${cls}">${escapeHtml(line.value)}</span></li>`;
      })
      .join("");

    const proceedBtn = model.canProceedToWallet
      ? `<button type="button" class="btn-secondary" id="btn-proceed">Continue with wallet</button>`
      : "";

    root.innerHTML = `
      <style>
        * { box-sizing: border-box; }
        .card {
          width: 100%;
          max-width: 420px;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 24px 48px rgba(0,0,0,0.45);
          background: #fff;
        }
        .head {
          background: #dc2626;
          color: #fff;
          font-weight: 700;
          font-size: 15px;
          padding: 12px 16px;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .warn-ico { font-size: 18px; line-height: 1; flex-shrink: 0; }
        .body { padding: 16px 18px 14px; color: #111827; }
        .intro { font-size: 14px; margin: 0 0 10px; }
        ul { margin: 0; padding-left: 18px; }
        li { margin: 6px 0; font-size: 14px; line-height: 1.45; }
        .prefix { color: #374151; }
        .val { font-weight: 700; }
        .val.danger { color: #b91c1c; }
        .val.warn { color: #b45309; }
        .val.neutral { color: #1f2937; }
        .riskbar {
          margin-top: 14px;
          padding: 10px 12px;
          background: #e5e7eb;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.02em;
          color: #374151;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .actions {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 16px;
        }
        .btn-block {
          width: 100%;
          border: none;
          border-radius: 8px;
          padding: 12px 14px;
          font-weight: 800;
          font-size: 13px;
          letter-spacing: 0.04em;
          cursor: pointer;
          background: #dc2626;
          color: #fff;
        }
        .btn-block:hover { background: #b91c1c; }
        .btn-secondary {
          width: 100%;
          border: 1px solid #d1d5db;
          border-radius: 8px;
          padding: 10px 14px;
          font-weight: 600;
          font-size: 13px;
          cursor: pointer;
          background: #fff;
          color: #374151;
        }
        .btn-secondary:hover { background: #f9fafb; }
        .brand {
          margin-top: 10px;
          font-size: 11px;
          color: #9ca3af;
          text-align: center;
        }
      </style>
      <div class="card" id="signscope-card">
        <div class="head">
          <span class="warn-ico" aria-hidden="true">&#9888;</span>
          <span>${escapeHtml(model.title)}</span>
        </div>
        <div class="body">
          <p class="intro">You are about to:</p>
          <ul>${linesHtml}</ul>
          <div class="riskbar">
            <span aria-hidden="true">&#9888;</span>
            <span>${escapeHtml(model.contractRiskLabel)}</span>
          </div>
          <div class="actions">
            <button type="button" class="btn-block" id="btn-block">[ BLOCK TRANSACTION ]</button>
            ${proceedBtn}
          </div>
          <div class="brand">OrbLocker · SignScope</div>
        </div>
      </div>
    `;

    shadow.appendChild(root);
    document.documentElement.appendChild(host);

    const onBackdrop = (e: MouseEvent) => {
      if (e.target === root) finish("block");
    };
    root.addEventListener("click", onBackdrop);

    shadow.getElementById("btn-block")?.addEventListener("click", (e) => {
      e.stopPropagation();
      finish("block");
    });
    shadow.getElementById("btn-proceed")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!model.canProceedToWallet) return;
      finish("proceed");
    });

    shadow.getElementById("signscope-card")?.addEventListener("click", (e) => {
      e.stopPropagation();
    });
  });
}
