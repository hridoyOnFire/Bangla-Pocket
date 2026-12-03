## Implementation Plan: বাংলা Pocket Multi-Network Wallets, Send and Rates

### Summary
Replace the single Connect button with a wallet picker for MetaMask, Bitget Wallet and Trust Wallet (browser or in-app browser detection). Add USDC and USDT sends across Arc, Base Sepolia, Arbitrum Sepolia and Polygon Amoy, with exchange-deposit safety checks. Expand the Convert screen into a live rate quote and gas preview for USDT, USDC, BNB and BDT. Nothing is simulated: balances, fees and transactions come from your connected wallet and the chains.

### Architecture
- **Blockchain:** Arc Testnet stays the home network, with the Arc Testnet USDC gas fee model. Added networks come from the app's chain data: Base Sepolia (84532), Arbitrum Sepolia (421614) and Polygon Amoy (80002), all with USDC. BNB Smart Chain is left out until its testnet details are available. Mainnets are not supported.
- **Tokens:**
  - **USDC:** addresses come from the chain data.
  - **USDT:** only the testnet USDT address you paste for each network goes in `src/lib/networks.ts`, labelled "test token" in the UI. A network without a pasted address shows USDT as unavailable.
  - **Transfers:** a plain ERC-20 `transfer`, so there is no approval step.
- **Contract:** none. No new contract and no contract tests are needed. Logic helpers get a headless script check instead.
- **Wallet:**
  - **Wallet list:** wagmi's detection of installed browser wallets (EIP-6963) powers a custom picker modal with MetaMask, Bitget and Trust. Each shows installed or not installed, with an install link, and on phones a link to open the app inside that wallet's browser. The exact link formats get verified at build time.
  - **Connect buttons:** the Connect buttons in the header, the Home wallet card and the connect cards all open this picker instead of the ConnectKit pop-up. ConnectKit stays installed for now to limit risk.
  - **No demo mode:** if no wallet is found, the picker explains how to install one, with no simulated balances or transactions.
- **Balances and network:** the active wallet network name and a "Wallet and balances" card in Profile show native, USDC and USDT balances on each supported network. They are read with plain RPC calls (no extra SDK), refresh about every 20 seconds, and pause while the tab is hidden. Unsupported wallet networks show "Unsupported network" with switch buttons.
- **Send:**
  - **Controls:** a destination type switch (Web3 wallet or Exchange deposit address), a network selector and a token selector (USDC or USDT).
  - **Exchange safety:** exchange mode requires a checklist before sending: the network matches the exchange's deposit network, it is the deposit address for this asset, send a small test first, and transfers are irreversible. Binance and Bitget UID transfers are explained as not possible from a wallet.
  - **Review sheet:** it shows network, token and contract, full address, amount, and the fee in the network's gas token.
  - **Transactions:** a real ERC-20 `transfer` goes on the selected chain, with a TxHash and a link to that chain's explorer. A wrong-network wallet is asked to switch first.
- **Fees:** Arc fees stay in USDC. Other networks show fees in ETH or POL, with no invented dollar value.
- **History and limits:** Arc keeps its full explorer-based history. Other networks are logged from this app, labelled "recorded in this app", with network, token and TxHash. CSV export gains network, token and TxHash columns. The monthly limit counts these stablecoin sends at 1 USD per token.
- **Convert (rates, no swap):** the assets are USDT, USDC, BNB and BDT. Crypto prices come from a free public price API, with the BDT rate from the existing live rate hook. A failed fetch shows a clear fallback label. A gas fee preview for the chosen network sits beside the quote. There is no swap button and no balance changes, and the Send and Request shortcuts stay.
- **Frontend:** React, wagmi and viem, with lazy-loaded heavy screens to keep performance as it is.

### Files to Create/Modify
1. `src/lib/networks.ts` (new): the supported networks, with chain ID, RPC and explorer from the chain data, the USDC address, the pasted USDT address, and the native symbol.
2. `src/lib/wallets.ts` (new): MetaMask, Bitget and Trust definitions, detection ids, install links and mobile open links.
3. `src/components/WalletPicker.tsx` (new): the wallet selector modal plus a `useWalletPicker` hook.
4. `src/hooks/useTokens.ts` (new): per-network native, USDC and USDT balances, ERC-20 fee estimates and an EOA vs contract check.
5. `src/hooks/useMarketPrices.ts` (new): live USD prices for USDT, USDC and BNB, with caching and a labelled offline fallback.
6. `src/components/DestinationPicker.tsx` (new): destination type, network and token selectors, and the exchange checklist.
7. `src/components/WalletBalances.tsx` (new): the Profile card showing the active network and balances.
8. `src/config.ts`: add the three chains and their RPC transports, plus detected wallet connectors.
9. `src/providers.tsx`: mount the wallet picker provider.
10. `src/components/Shell.tsx`: header wallet pill opens the picker.
11. `src/components/Home.tsx`: connect buttons open the picker.
12. `src/components/SendScreen.tsx`: add destination, network and token selection.
13. `src/components/ReviewSheet.tsx`: network and token aware fee, full address and exchange checklist, with a real `transfer` on the chosen chain.
14. `src/components/NetworkBanner.tsx`: unsupported network and switch prompts for all supported chains.
15. `src/components/MeScreen.tsx`: add the balances card.
16. `src/components/ConvertScreen.tsx`: four-asset quote, live rates and gas fee preview, with no swap action.
17. `src/lib/data.ts`: extend logged sends with network, token and TxHash fields.
18. `src/hooks/useHistory.ts`, `src/components/ActivityScreen.tsx` and `src/lib/csv.ts`: merge in other-network entries, show their labels, add the new CSV columns.
19. `src/i18n/en.ts` and `src/i18n/bn.ts`: new text in English and Bangla.
20. `README.md` and `AGENTS.md`: document the networks and the USDT address setup.

### Build Sequence
1. **Networks and tokens:** create `src/lib/networks.ts` from the chain data and ask you to paste the testnet USDT address for each network. Create the token balance and fee hooks.
2. **Wallet picker:** add the three chains to `src/config.ts`, build `src/lib/wallets.ts` and the picker, and switch the header, Home and connect cards to open it. Check detection with each wallet installed and with none installed.
3. **Balances and network:** show the real address, active network name and balances in Profile and in the network banner, with switch prompts.
4. **Send:** build the destination picker and exchange checklist, wire network and token into Send and the review sheet, and send a real `transfer` on the chosen chain. Log it with network, token and TxHash.
5. **History:** merge other-network entries, add labels and the CSV columns, and apply the monthly limit across networks.
6. **Convert:** add the four-asset quote, live prices, fallback labels and gas fee preview. Keep the Send and Request shortcuts.
7. **Text and checks:** add English and Bangla text, run lint, typecheck and a headless check of the address and amount helpers, then test the picker with your wallets.

### Done When
- [ ] Clicking any Connect button opens a picker with MetaMask, Bitget Wallet and Trust Wallet, showing installed or not installed, and no demo mode exists.
- [ ] A connected wallet shows its real `0x…` address, the active network name, and native, USDC and USDT balances read from the chain.
- [ ] Send offers destination type, network (Arc, Base Sepolia, Arbitrum Sepolia, Polygon Amoy) and token, and refuses bad addresses and unsupported networks.
- [ ] The review sheet shows network, token, full address, amount and fee before signing, and exchange mode requires the checklist.
- [ ] A real transfer returns a TxHash with an explorer link on the correct chain, and appears in History with network and token.
- [ ] USDT shows as a labelled test token only on networks where you pasted an address.
- [ ] Convert shows live USDT, USDC, BNB and BDT quotes with a labelled fallback, plus a gas fee preview, and has no fake swap or balance change.
- [ ] Existing features, themes, the Bangladesh map logo, Games Hub, 3D click effects and performance are unchanged.
- [ ] Lint and typecheck pass.

## Ready to build?
