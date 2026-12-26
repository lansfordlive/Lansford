# Changelog

## 1.9.0

- AI Studio adds video, voice and 3D, made by models on fal.ai. Each stays closed until a real paid test passes.
- The price is held while a file is being made and charged only when a usable file arrives. Anything else returns the credits.
- Jobs keep going after you leave the page, and finished files appear in Saved outputs with a player or a 3D viewer.

## 1.8.6

- The $LANS contract address on the homepage can be copied in one click, with a direct link to its page on Pons. The token page has the same link.

## 1.8.5

- Yield to credits is open as a beta after a real deposit, conversion and full withdrawal on mainnet. Both transactions are linked on the Proof page.
- Withdrawing stays available even if new deposits are closed.
- An empty amount now gets a clear message.

## 1.8.4

- A GPU you select stays available to quote for ten minutes. The provider shows a different selection on every search, which made most quotes fail as expired.
- If someone else takes the GPU first, or the provider declines the request, your credits return at once.

## 1.8.3

- The private yield rehearsal could wait forever for a transaction that had already finished when the RPC was slow. It now asks for the result directly.

## 1.8.2

- The token page and its link preview no longer say the token has not launched. While the page is loading it makes no claim either way.
- The private yield rehearsal retries a busy RPC by itself, shows what it is waiting for, and stops with the reason when nothing moves.

## 1.8.1

- $LANS is the ticker for the Lansford token. It has not launched. The token page explains how to recognize the official contract address and warns about look-alikes.
- The yield vault no longer reads "Open" while deposits are closed, and the page says that deposits use USDG from your wallet, not credits.

## 1.8.0

Prepares the last three features. Each stays closed until its real test passes.

- Yield to credits: a full rehearsal runs the contracts against the real vault on a private copy of mainnet, with no real funds. The contract cannot be deployed for a vault that did not pass. Deposits have a beta limit.
- GPU sessions: final bills now settle by themselves from provider charges, and unused credits return. Sessions use Vast.ai's own image, pinned so it cannot change.
- Images: if a model returns no usable image, the credits return at once.
- Terms add rules for images and GPU use.

## 1.7.4

- Terms now explain refunds and who runs Lansford. Privacy says how to reach us about stored data.
- The Balance page shows the smallest and largest top-up, and operators can change the largest with one command.

## 1.7.3

- Some models write past the requested length. Those answers are now delivered, and you never pay more than the amount reserved for the request. Before, the answer was lost and its credits stayed on hold.
- If a request does not finish, AI Studio says so in plain words and lets you send again.
- AI answers are formatted: headings, lists, tables and code are easy to read.
- Proof lists the first real top-up and the verified payment contract source.
- Operators can return held chat and image credits with one command.

## 1.7.2

Lansford now reads Robinhood Chain through its own server during top-ups and vault actions. Some wallets never answered those reads, which stopped a top-up before the approval. Your wallet only shows, signs and sends the transaction. The new read route is limited to signed-in owners and Lansford's own contracts, and cannot send anything.

## 1.7.1

Top-ups and vault actions no longer wait forever on "Working…". With several wallets installed, Lansford now finds the one that holds your account. Each step names what to approve, a network change is detected even when the wallet does not answer, and a silent wallet ends in a clear message.

## 1.7.0

- The homepage now explains the whole flow in six short steps. Each step shows whether it is open, read from the running server.
- Vaults points to the AI explanation and can line up three vaults in one click. AI Studio says plainly when chat or images are not open yet.
- The Roadmap is built from the live feature status, so it cannot fall behind. Proof waits for the server before showing contract addresses, and warns against sending tokens straight to a contract.
- New card and the GPU buttons are disabled until those features open.
- Browsers without WebGL see a still picture of the orb instead of a plain sphere.

## 1.6.2

The long arcs around the hero orb now turn in space, so their angle and curve keep changing. Before, they looked still.

## 1.6.1

The hero keeps the shard orb from 1.5.0. Its outline now glows in mint, azure and violet, and long hairline arcs sweep past it. They fade behind the text and when the orb bursts. The glass sphere from 1.6.0 was removed.

## 1.6.0

The hero now opens with a torn glass sphere: frosted patches, open rips, splinters that catch mint and violet light, and long hairline arcs around it. Scrolling still breaks it into shards and gathers them as a ring. Slower devices draw it at a lower resolution to stay smooth.

## 1.5.1

The hero orb is now wrapped in fine curved lines that move like slow waves. They break apart with the shards when the orb bursts. The meter ring was removed.

## 1.5.0

- A new homepage hero: an orb made of thousands of shards, with a meter ring around it. It reacts to the pointer.
- Scrolling bursts the orb across the screen. The shards gather again as a ring in the next section.
- Hero text and buttons keep their place and timing.
- Visitors who prefer reduced motion see a still orb.

## 1.4.2

The deployment tool leaves room for a rising network fee. Before, a small rise between the quote and the send made the network refuse the transaction. Nothing changes for visitors.

## 1.4.1

- AI vault explanations are open as a beta. The Status page now describes what an open feature does, not what it was waiting for.
- Contract deployment requires proof that the treasury wallet is controlled by the operator, and saves the address before waiting for confirmations.

## 1.4.0

- When an AI provider refuses a request or is busy, reserved credits return at once. Before, they stayed on hold for review. Timeouts still stay on hold, because the outcome is unknown.
- Generated images can be PNG, JPEG or WebP. Before, only PNG was accepted.
- The operator can test a configured feature with listed wallets before it opens to everyone. Those wallets see Private test.
- A feature that opens after its test shows as Beta on the Status page right away.
- New operator tool that tests AI features with real requests and refuses to open one that has not passed. Contract deployment has a dry run that sends nothing.

## 1.3.3

Removed the three horizontal workflow cards from the homepage. The product shortcuts and illustrated cards above already cover the same steps.

## 1.3.2

The four product shortcuts and "From earning. To doing." now share one screen on the homepage, so there is less to scroll.

## 1.3.1

Vault rows and the comparison table show the USDG token logo from the Global Dollar brand page instead of initials.

## 1.3.0

Homepage

- A new Agent Card section. Pick a card, set a daily limit and watch an example agent work until the next request would pass that limit. The figures are labelled as an example.
- Four product shortcuts below the hero: Vaults, AI Studio, Agent Cards and GPU marketplace.
- Three original illustrations introduce vaults, models and Agent Cards.

Account

- Sign in now opens one dialog with three steps: connect, sign, enter. It follows the wallet through each step.
- After sign-in, the header shows a My account menu with the credit balance, account pages and Sign out.

Install

- Dependencies install with npm 10 as well as npm 11.

## 1.2.0

Design

- A line background across the site moves slowly and opens around the pointer. It stays still for visitors who prefer reduced motion.
- A floating header with one My account button. CA coming soon moved from the header to the hero.
- Vaults, AI Studio, Agents, Compute and My account share a compact layout with larger text and fewer labels. Vault and GPU lists become cards on phones.
- Sign out moved from the header to My account.

Scrolling

- The page follows the wheel sooner, and the hero artwork stays locked to the page. Hero text now crossfades instead of sliding a long way.

## 1.1.1

A wrong server setting now stops the start and is named in the log. Before, the process stayed idle and looked online. No other behavior changed.

## 1.1.0

Vaults

- The table shows how much of each vault could be withdrawn at the last update, plus management fees where one is listed.
- Selecting up to three vaults compares recent rates, collateral, liquidation limits, exit routes and fee rules, with a breakdown calculated from the data.
- AI explanations of the selected vaults are built but not open. They use public vault data only, are paid by Lansford within a daily budget, and never give a recommendation.

Contracts (not deployed, not audited)

- Fixed yield conversion for Morpho Vault V2, whose maximum-withdrawal view always returns zero. The previous contract would have rejected every conversion.
- Owners can now exit in vault shares when a vault has no free liquidity, and recover other tokens sent to their account contract.

Workspace

- Withdraw part of a position, not only all of it. Transactions the vault cannot fulfil are stopped before signing.
- Agent Cards accept an optional total budget, and daily limits can be edited.
- Activity shows credits by source and spending by agent and service.
- A transaction hash alone now recovers a top-up or converted yield, from any device. Recovery stays open when new top-ups are paused.

Wallets

- Choose between several installed wallets. Robinhood Chain is offered to wallets that do not have it yet.
- Signing in works from any network, and changing network no longer signs you out.

API and reliability

- Rate limits apply per visitor instead of to everyone at once.
- Chat requests accept temperature, top_p and stop. Unsupported fields return an error.
- GPU sessions the provider has already removed no longer stay stuck while closing.
- Pages have their own share previews, a readable not-found page and smaller images.

## 1.0.9

Added provider-side chat price caps using published service rates, optional per-model minimum charges included in reservation and settlement, and visible minimum pricing. Original request snapshots preserve reconciliation rates. Added a preparation script for the operator-tested Haiku model and treasury; it preserves acceptance gates and existing models, backups configuration and performs no paid calls or deployments. Production in-app acceptance remains pending. No new dependencies or migrations.

## 1.0.8

Filled the capital section with the supplied navy ribbed banner and softly drifting light/background layers. Enlarged CA coming soon below the navigation. Removed the opaque square from the Agent Card emblem by rendering the original logo through an SVG white-symbol filter; the card surface, approved emblem contours and card motion remain. Reduced-motion disables the new background animation. No new dependencies, environment variables or migrations.

## 1.0.7

Moved X beside Connect and CA coming soon below the unchanged product navigation. Removed the opening hero footer slogans, chapter controls and scroll prompt. Enlarged and changed the From earning sculpture, with scroll-driven rotation, lift, scale and satellite orbits. Replaced vertically changing workflow panels with a pinned horizontal card track; wheel/touch scroll continues to drive the page. Agent Card now uses the actual approved Lansford logo image. Preserved the ribbed navy palette, card interaction, lower-section scene and large footer wordmark. No new environment variables, dependencies or migrations.

## 1.0.6

Added continuous scroll morphing between a winding form, compact cluster and wide wave. Pointer movement now affects both the WebGL scene and SVG fallback and relaxes when the pointer leaves. Replaced simultaneous workflow columns with a pinned scroll sequence for steps 01, 02 and 03, synchronized with the shared sculpture. Agent Card floats continuously and tilts with a pointer-driven highlight. Incorporated the supplied navy ribbed-glass banner asset. Added the official X link and CA coming soon labels from the shared release manifest; no contract address is set. Keyboard links and reduced-motion document flow remain usable. No environment or database changes.

## 1.0.5

Extended the shared metallic scene beyond the opening hero through workflow, Agent Cards, activity, FAQ and the closing CTA. The same renderer follows reserved content anchors with reversible scroll-driven position, scale and shape transitions. Improved surface resolution, smaller framing and softer silver lighting. Added pinned Lenis 1.3.32 for slower wheel easing, native nested/touch scrolling and synchronized anchors/navigation. Added section reveals across product pages and a large background Lansford wordmark in the shared footer. Reduced-motion preferences disable easing and animation; all information remains available. No environment changes, migrations or provider/contract changes.

## 1.0.4

Rebuilt the homepage hero: multiple connected metallic lobes and floating spheres, a pinned three-chapter scroll sequence, synchronized copy, annotations and shape transitions. Navy, graphite and ice-silver form the palette. Added keyboard-accessible chapter navigation, section reveals, reduced-motion handling, offscreen rendering suspension and a matching animated SVG fallback when WebGL is unavailable. Product routes, paid integrations, contracts and the PM2 startup fix are preserved. No new environment variables or database migrations.

## 1.0.3

Fixed PM2 startup by introducing server/start.mjs as an unconditional entrypoint. The HTTP application module remains importable without starting a listener. npm and the ecosystem configuration now use the dedicated startup file. Added direct, imported and symlink-entry startup regression checks. Shared data and environment remain unchanged.

## 1.0.2

Fixed contract rejection tests to await the mined transaction receipt and require a CALL_EXCEPTION. Replay tests now force mined transactions to verify rejection independently of cached gas estimates. Production contract and feature behavior are unchanged.

## 1.0.1

Added an animated metallic fallback when WebGL is unavailable. The primary Three.js renderer remains enabled on supported browsers.

## 1.0.0

Initial Lansford source release. Includes wallet-signature sessions, a SQLite credit ledger, Morpho vault discovery, owner-specific ERC-4626 yield account and funding contracts, Inferhub nonstreaming chat and PNG generation, daily Agent Card limits, and Vast.ai quote/provision/instance-SSH/termination adapters.

Graphite and silver interface with a continuously rendered Three.js metallic hero, responsive product pages and authenticated workspace. No invented APY, usage totals, balance, token address or provider output.

Paid services begin unconfigured. Mainnet contracts, operator accounts, prices, legal operator identity and funded production acceptance are not supplied. Native borrowing, voice/video/3D output and automated final GPU billing are outside this release. GPU final charges require reviewed provider evidence and operator reconciliation.

Validation is local software validation. It is not a contract audit, live paid-provider test, production deployment or visual browser certification.
