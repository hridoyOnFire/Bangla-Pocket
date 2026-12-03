# বাংলা Pocket

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

Mobile-first social payment app on Arc Testnet (USDC). Glassmorphic dark theme (plus light) on #070b14 with emerald/cyan/fuchsia accents (CSS tokens still named lime=emerald, sky=cyan, orchid=fuchsia), Plus Jakarta Sans + Hind Siliguri, Bangla by default, English/Bangla toggle, bottom nav.

Done (step 1): design system, wallet connect, send (review sheet with amount/fee/full address, first-time recipient warning, no approval needed), request (share link + QR), address book, local sent history.

Done (step 2): Activity (explorer API history + CSV export), Insights + soft monthly limit (warning in review sheet), QR scan (jsqr, camera/upload/paste), Split bill (collect links / pay my share). History uses Blockscout `/api/v2/addresses/{a}/token-transfers` (max 3 pages).

Roadmap: chat with in-chat payment, Savings Circles, Milestone Pay (escrow + deadline refund), Gift Envelopes (expiry refund). Contracts need Foundry tests and exact-amount approvals.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Tab shell and incoming payment-link handling
- `src/i18n/` - en/bn dictionaries (`en.ts`, `bn.ts`) and PrefsProvider (language, theme). Add every new string to both.
- `src/lib/data.ts` - localStorage stores: contacts, sent payments, saved requests
- `src/hooks/useUsdc.ts` - USDC balance, fee estimate, contract check (Arc Testnet, 6-decimal ERC-20 view)
- Design tokens: CSS variables in `src/index.css`, mapped in `tailwind.config.js` (bg, surface, ink, muted, lime, coral, sky, sun, orchid, accent). Use text-accent (not text-lime) for accent text so light mode stays readable; .hero and .tint-* classes give gradient and tinted tiles. Glass surfaces: .card / .glass-panel / .hero / .orbit-card. One floating bottom nav at every width. The wallet card BDT line only shows when the user sets their own rate in Me (no invented exchange rate).
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not: every in-app path and query is mirrored to the visitor's studio.arc.io address bar and browser history and reaches servers. A bearer claim secret goes only in the `#fragment` appended to the share link (`` `${await buildShareLink('/claim')}#${secret}` ``) and is read from `location.hash` on load. A link to the app's own share URL shown inside the app must be copy-only or open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it; it keeps the Studio address bar in step with in-app navigation.
- Navigate inside the app with relative links.

## To Run

```bash
bun install
bun run dev
```


## Deployed contracts

- GiftEnvelopes (Arc Testnet): `0x724dbdd61f444140316c4349ff9179ffe9841636`, tx `0x73bb438ba4b7e7306e01af08949b5d636648ca844448c25105fcf0dc16d315b2`. Constructor arg: USDC `0x3600000000000000000000000000000000000000`. Address is in `.env` as `VITE_GIFT_ENVELOPES_ADDRESS`; ABI subset in `src/abi/giftEnvelopes.ts`. Foundry tests: `contracts/test/GiftEnvelopes.*.t.sol` (62 passing). Exact-amount approve then `createEnvelope`; recipient claims before expiry, sender refunds after.

- BatchPay (Arc Testnet): `0x6e4f2fe4f3ce3644152782146f72f7d32c2fd66c`, tx `0x410c65aa28ae5158d1af604932b59a2a303b016cbccc65a9490592de8d504a20`. Constructor arg: USDC. No custody: pulls from the payer straight to each recipient after one exact-amount approval (max 100 per batch). Address in `.env` as `VITE_BATCH_PAY_ADDRESS`; ABI in `src/abi/batchPay.ts`; tests `contracts/test/BatchPay.*.t.sol` (47 passing).

## Step 3 notes

- Dock has 6 tabs (Home, Send, Request, Gift, History, Profile). Sparkle button cycles the wallet card gradient (`data-card` on html). Language button toasts.
- Quick Orbit Circle friends live in `friendsStore` (`src/lib/data.ts`); wallet addresses are linked by the user, never invented. `@handle` recipients resolve through it (`RecipientField`).
- BDT line uses the user-editable rate (default 120) from Profile.
- Logo is `LogoMark` in `src/components/ui.tsx` (inline SVG). Header has a Day/Night button next to the sparkle button; night is default (`#05070d`), day is `#f8fafc`/`#eef2ff`.

## Step 4 notes

- Palette: night = obsidian `#060912` + emerald `#10b981` + cyan `#06b6d4` + gold `#f59e0b`; day = pearl `#f8fafc` + teal `#0d9488` + indigo `#4f46e5`. Token names unchanged (`lime`=primary, `sky`=secondary, `sun`=gold, `orchid`=indigo accent). In day mode `on-lime` is white.
- Batch tab: `src/components/BatchScreen.tsx`, parsing in `src/lib/batch.ts` (CSV, free text, OCR fixes), OCR in `src/lib/ocr.ts` (tesseract.js loaded on demand; its language data downloads at first use). Duplicate wallets blocked by default (first row paid, rest skipped).
- Vite restarts itself when `.env` changes. Never start a second dev server by hand.

## Step 5 notes

- Header is minimal: logo + title, wallet button, menu button. Day/Night, card theme and language live in `MenuDrawer` (`src/components/MenuDrawer.tsx`), opened from the header menu icon.
- Feedback (`FeedbackSheet`) and support tickets (`SupportSheet`) are saved in localStorage only (`feedbackStore`, `ticketStore`). No backend receives them; the UI says so. Wire a real endpoint before telling users they were "sent".

## Step 6 notes

- BDT rate is live from `https://open.er-api.com/v6/latest/USD` (`src/hooks/useBdtRate.ts`), USDC treated as 1 USD. Fallback 125.73 is used only after a failed fetch and is labelled "Offline fallback rate". No hardcoded rate and no manual rate setting remain.
- "Convert" (`ConvertScreen`) is a quote calculator only: there is no BDT token or market maker, so it never changes balances. Do not add a fake BDT balance or a fake swap. A real swap needs an onchain BDT asset or a licensed off-ramp.
- Convert is reachable from the wallet card and a Home tile, not the dock (the dock already has 7 tabs).

## Step 7 notes

- Receive tab (`ReceiveScreen`): phone (local only, BD mobile validation in `src/lib/phone.ts`), wallet address, QR (payment link or raw address), scanner modal (`ScanSheet` reuses `ScannerBody`), message with SMS / WhatsApp / share sheet. No demo phone number is shown; users add their own. There is no in-app chat backend.
- The dock now scrolls sideways (9 tabs: Home, Send, Receive, Request, Gift, Convert, Batch, History, Profile) and keeps the active tab in view.

## Step 8 notes (palette)

- Palette is now bKash-inspired magenta: primary `#E2136E` (token `lime`), pink coral `#FF4D94` (`sky`), crimson rose (`orchid`/`accent`), gold `#F59E0B` (`sun`). `coral` is now only the danger red. Day (default) bg `#FFF6FA`, night bg `#11070C`.
- Text on filled gold uses `text-on-sun`; text on every other fill uses `text-on-lime` (white). Wallet card (`.orbit-card`) is magenta with white text in both themes; its 3 variants are `data-card` 0-2.
- Logo tile is drawn inside `LogoMark` (magenta tile, white mark, gold node); do not wrap it in a dark badge.

## Step 9 notes (color themes)

- Four color themes, chosen in the menu drawer and saved in localStorage (`orbit.color`): pink (default, bKash-inspired), green, blue, orange. Each has Day and Night token sets in `src/index.css` selected by `data-color` + `data-theme` on `<html>`. Theme metadata (swatches, hex) lives in `src/lib/themes.ts`.
- Token names are unchanged (`lime`=primary, `sky`=secondary, `orchid`=deep accent, `sun`=warm highlight, `accent`=text accent) plus `card-deep` (text on white card buttons) and `--card-grad` (wallet card gradient). Never hardcode brand hex in components; use tokens.
- The old three-variant wallet card style (`data-card`) was replaced by the per-theme card gradient.

## Step 10 notes (rebrand)

- App name is now "বাংলা Pocket" (Bengali "বাংলা" + English "Pocket", the same in both languages). Logo is the inline SVG `LogoMark` (44px tile with a Bangladesh map silhouette, green and crimson glow, wordmark). Internal names (`orbit.*` storage keys, `.orbit-card`, "Quick Orbit Circle") are unchanged on purpose so saved data and features keep working.
- Share links must keep using `getShareBase()`. `banglapocket.app` is not a domain this project controls; switch only after it is attached to the deployment.

## Step 11 notes (motion)

- Page entrance: `PageTransition` (direction-aware 3D tilt, spring scale, blur-to-sharp) wraps the active tab in `App.tsx`; keep `TAB_ORDER` in sync with the dock order. Blocks inside a page rise in through the `.stagger` CSS rule.
- Sheets render through a portal (`Sheet` in `ui.tsx`) because ancestors with transforms or filters would otherwise offset `position: fixed` overlays. Keep new overlays in a portal too.
- `ClickFx` (mounted in `providers.tsx`) draws the global click burst; `.no-press` opts a full-screen backdrop button out of the press-scale rule in `index.css`. `TiltCard` powers the wallet card. All of it respects `prefers-reduced-motion`.

## Step 12 notes (3D items, glitter, sound)

- `Fx3D` (providers.tsx) delegates pointer events for every button, link, tab, radio, switch, summary and file label (`INTERACTIVE_SELECTOR`), tilts them in 3D and adds the `bp-3d-item` class. Opt out with `.no-press` or `.bp-no-3d` (needed for elements animated by framer-motion or full-screen backdrops).
- `ClickFx` draws the glitter burst and plays the chime. Sounds are synthesized in `src/lib/sfx.ts` (no audio files); the mute switch lives in the menu drawer and is saved as `bp.sound.v1`. Audio unlocks on the first pointer or key press.

## Step 13 notes (performance)

- Glitter burst is capped (one ring plus 6 to 8 particles, at most one burst per 70 ms, at most 30 live nodes) and animates only transform and opacity. Tilt work in `Fx3D` and `TiltCard` runs once per animation frame; there is no DOM observer.
- `PerfGuard` sets `data-hidden` on the root while the tab is hidden (CSS pauses endless animations) and suspends audio. The QR camera loop checks about 7 times a second and skips hidden tabs.
- Heavier tabs (Gift, Batch, Convert, Receive, Scan, Split, Activity, Profile) are lazy-loaded in `App.tsx`. Glass blur is 12px (8px on phones, none for glass nested inside glass), background glows are gradients, not blur filters.
- Largest remaining bundle is the wallet stack (wagmi, ConnectKit, viem). Splitting it into manual chunks is the next step if load time matters.

## Step 14 notes (games)

- Menu drawer has a Games item that opens `GamesHub` (lazy-loaded from `Shell.tsx`) with Snake, Ludo, Snake & Ladder and Coin Dash in `src/components/games/`. All are free local games: no wallet or money involved.
- `shared.tsx` holds the match setup (1 to 4 players, name and Auto-Play per seat), the fixed-step tick loop (idles while the tab is hidden), key maps (P1 arrows, P2 WASD, P3 IJKL, P4 TFGH) and the touch d-pad. Ludo with 1 player adds an AI opponent. Player names are remembered in `bp.games.names.v1`.
- Game rules were checked with a headless simulation (board geometry, full bot-vs-bot Ludo games, multi-snake AI runs).

## Step 15 notes (games polish)

- Games now share a dark-glass arcade look: `gfx.tsx` has the stage frame, glossy `Token3D` pieces, the CSS 3D `DiceCube`, player badges with progress bars and the result card; `colors.ts` holds the four player colours (crimson magenta, emerald, royal blue, gold). All game CSS is prefixed `gx-` in `index.css`.
- Ludo and Snake & Ladder move tokens one square at a time (a hop per step); snakes and ladders are slid along their drawn path. Snake and Coin Dash render on canvas through `useAnimLoop` (fixed logic step plus an interpolated draw every frame, particles capped at 40 and 36). Stage text uses fixed light colours because the stage stays dark in both themes.

## Step 16 notes (wallet picker and multi-network send)

- Connect buttons open `WalletPicker` (MetaMask, Bitget Wallet, Trust Wallet, plus any other announced browser wallet). Wallets are found through EIP-6963 announcements, with the injected provider's flags as a fallback. There is no demo mode.
- Supported networks live in `src/lib/networks.ts`: Arc Testnet, Base Sepolia, Arbitrum Sepolia and Polygon Amoy (chain ids, RPCs, explorers and USDC from `@/onchain-facts`). BNB Smart Chain testnet is not in the chain data yet, so it is not included.
- USDT: paste each network's testnet USDT address (and decimals if not 6) into `USDT_TEST_TOKENS` in `src/lib/networks.ts`. Until then USDT shows as unavailable on that network. Never guess an address.
- Send supports wallet or exchange-deposit destinations (the exchange mode requires a checklist) and a real ERC-20 `transfer` on the chosen chain. Sends are logged with `chainId` and `token`; Arc has full explorer history, other networks show payments recorded in this app.
- Convert is rates only (USDT, USDC, BNB, BDT) with a typical-transfer gas preview. No swap exists and no balance is simulated.

## Step 17 notes (chess and games theme sync)

- Chess lives in `games/chessEngine.ts` (pure engine: legal moves incl. castling, en passant and promotion, check/mate/stalemate/50-move/insufficient material, an alpha-beta bot with a node budget), `ChessPieces.tsx` (SVG pieces; gradients come from `ChessDefs`, rendered once by `GamesHub`) and `ChessGame.tsx`. Engine verified with standard perft counts (start position, Kiwipete, positions 3 and 4) and bot-vs-bot games.
- Game surfaces follow the active colour theme: hub frame and cards use theme tokens (Day and Night); game stages stay a theme-tinted dark glass table; canvas boards read `--lime`/`--sky` through `colors.ts` helpers and rebuild their cached image when `themeKey()` changes; Ludo and Snake & Ladder boards use `color-mix` with `--lime`/`--sky`.
- `Token3D` is now a pawn-style piece with the player number on its head.
