# AiNexPayx

A mobile-first USDC payment app on Arc Testnet: send USDC, receive USDC with a QR code, swap between USDC and EURC, bridge USDC to other testnets with Circle CCTP, and track your transaction history. Dark and light themes included.

Built with [Arc Studio](https://studio.arc.io)

## Tech stack

- React 18, TypeScript, Vite, Tailwind CSS
- wagmi v2, viem, ConnectKit (MetaMask / browser wallets, optional WalletConnect)
- USDC ERC-20 transfers on Arc Testnet (no custom smart contract)
- Circle App Kit for USDC and EURC swaps and native CCTP bridging

## Development

Prerequisites: [Bun](https://bun.sh).

```bash
bun install
bun run dev      # start the dev server on port 5173
bun run check    # lint and typecheck
```

### Environment variables

- `VITE_WALLETCONNECT_PROJECT_ID` (optional): WalletConnect project ID from https://cloud.walletconnect.com. Without it, only browser-extension wallets such as MetaMask are offered.
- `VITE_EURC_ADDRESS_ARC_TESTNET`: EURC token address on Arc Testnet, required for Swap.
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio for backend services. Optional outside Arc Studio. This app has no backend and does not read them.

## Notes

- Network: Arc Testnet (chain ID 5042002). Gas is paid in USDC.
- Transaction history is read from the Arc Testnet explorer index, with a recent-activity RPC fallback. Transactions submitted from your browser are also kept locally so pending and failed attempts survive a refresh.
- Get test USDC from https://faucet.circle.com.
