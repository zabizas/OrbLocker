import type { TxType } from "./models.js";

const SEL_APPROVE = "0x095ea7b3";
const SEL_SET_APPROVAL_FOR_ALL = "0xa22cb465";

export function inferEvmTxType(
  calldata: string | undefined,
  hasToAddress: boolean,
): TxType {
  const data = (calldata ?? "").toLowerCase();
  if (data.length >= 10) {
    const sel = data.slice(0, 10);
    if (sel === SEL_APPROVE) return "token_approval";
    if (sel === SEL_SET_APPROVAL_FOR_ALL) return "nft_transfer";
    if (data.length > 2) return "contract_call";
  }
  return hasToAddress ? "native_transfer" : "contract_call";
}

/** ERC-20 approve(address,uint256): unlimited if amount is ~max uint256 */
export function isUnlimitedERC20Approve(calldata: string | undefined): boolean {
  const d = (calldata ?? "").toLowerCase();
  if (!d.startsWith(SEL_APPROVE) || d.length < 138) return false;
  const amountHex = "0x" + d.slice(74, 138);
  try {
    const amount = BigInt(amountHex);
    const max = BigInt(
      "0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
    );
    return amount > max - BigInt(10_000);
  } catch {
    return false;
  }
}
