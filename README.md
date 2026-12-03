# বাংলা Pocket

A mobile-first social payment app for sending and requesting USDC with friends and family. It runs on Arc Testnet only, so all funds are test funds with no real value. English and Bangla, dark and light themes.

Built with [Arc Studio](https://studio.arc.io)

## What you can do today

- Connect a browser wallet and see your USDC balance on Arc Testnet.
- Send USDC. Before you sign, you see the amount, the estimated network fee and the full recipient address. Sending needs no token approval.
- Get a warning the first time you pay an address that is not in your address book.
- Request USDC by creating a payment link and QR code. Opening a link pre-fills the send form.
- Scan a payment QR code with your camera, or paste a link, address or QR photo, to pay quickly.
- Split a bill: collect each friend's share with a payment link and QR, or pay your share to whoever covered it.
- See your full USDC history (sent and received) and export it as a CSV file.
- Track monthly spending, set a monthly limit and get a warning before a payment goes over it. Limits are reminders kept on your device.
- Keep an address book on your device, and optionally set your own BDT rate to see an estimate on your balance card.

- Send Gift Envelopes: festival, birthday or reward money with a short message. The recipient claims it before it expires, and you can take unclaimed money back after expiry.
- Pay friends in your Quick Orbit Circle by @handle once you have linked their wallet address.

- Batch pay: upload a CSV (name, wallet, amount), scan a photo of a payout sheet, or paste rows. Review the table, spot invalid or duplicate wallets, then pay everyone in one transaction.

- A slide-out menu with Day/Night mode, card color themes, language, a feedback form and a help centre (FAQ, Arc Testnet tips, support ticket). Feedback and tickets stay on your device.

- See your balance in Bangladeshi taka using the live market rate (with a refresh button), and use the Convert calculator to turn USDC into taka and back. It is a calculator, not an exchange.

- Receive money: show your phone number and wallet address with copy buttons, a QR code anyone can scan to pay you, a QR scanner, and a ready-made message you can send by SMS, WhatsApp or the share sheet.

- Pick a colour theme in the menu: Pink / Crimson, Green, Blue or Orange, each with Day and Night modes.

- Smooth 3D page transitions, a tactile click burst on every tap, and a wallet card that tilts with your cursor or finger. Buttons tilt and lift in 3D, taps throw glitter, and soft synthesized sounds play (with a mute switch in the menu). Motion turns itself off if your device asks for reduced motion.

- Free mini-games in the menu: Chess (against a smart bot, a friend, or bot vs bot), Snake, Ludo, Snake & Ladder and Coin Dash, for 1 to 4 players or bots.

- Connect MetaMask, Bitget Wallet or Trust Wallet, see live balances on Arc, Base Sepolia, Arbitrum Sepolia and Polygon Amoy, and send USDC (or USDT once its test token address is added) to a wallet or an exchange deposit address, with a full review before signing.
- Live USDT, USDC, BNB and BDT rate quotes with a network fee preview (quotes only, no swap).

Coming next: Savings Circles, Milestone Pay and chat with in-chat payments.

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, ConnectKit, Framer Motion. Solidity and Foundry for the upcoming contracts.

## Development

Prerequisites: Bun.

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

- `VITE_GIFT_ENVELOPES_ADDRESS`: address of the deployed Gift Envelopes contract on Arc Testnet.
- `VITE_BATCH_PAY_ADDRESS`: address of the deployed batch payout contract on Arc Testnet.
