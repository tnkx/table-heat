# Table Heat — Mollie test mode

Saturday uses **test mode only**. A Test API key, hosted checkout, and a webhook (or a server-side status poll) that unlocks the full debrief and more relatives only when payment status is `paid`.

Do not put the API key in the browser, in git, or in the Docker image. Read it from `MOLLIE_API_KEY` at runtime. Sergey fills that value from the snowmain vault.

Confirm at kickoff whether test mode qualifies for finals (not stated on the public Luma page). Build in test mode anyway; only switch to live if the organisers ask and you are ready — that is out of scope unless they do.

## Official docs (real URLs)

- Testing, test cards, magic failure amounts: https://docs.mollie.com/reference/testing
- Authentication / API keys in the API: https://docs.mollie.com/reference/authentication
- What is an API key (Web App, Test vs Live): https://help.mollie.com/hc/en-us/articles/360023732273-What-is-an-API-key
- Payment Links (hosted URL): https://docs.mollie.com/docs/payment-links
- Create Payment Link: https://docs.mollie.com/reference/create-payment-link
- Create Payment: https://docs.mollie.com/reference/create-payment
- Webhooks: https://docs.mollie.com/reference/webhooks
- Mollie MCP server: https://docs.mollie.com/docs/mollie-mcp-server
- Mollie Agent Skills: https://docs.mollie.com/docs/mollie-agent-skills
- Official AI / Codex plugin repo: https://github.com/mollie/ai
- ChatGPT / Codex MCP setup: https://learn.chatgpt.com/docs/extend/mcp

## Test API key

From https://docs.mollie.com/reference/testing and https://docs.mollie.com/reference/authentication:

- You can use test mode with a **Test API key**, or, if you use advanced access tokens or app tokens, by passing a `testmode` parameter.
- Resources created in test mode are isolated from live data. Switching is a key change (or the `testmode` flag).
- **Business-operations endpoints do not support test mode.**

Creating a standard Test API key (https://help.mollie.com/hc/en-us/articles/360023732273-What-is-an-API-key):

- Web App only, not the mobile app: **Developers → API keys → Create access token → Standard API key, Test mode**.
- Admin or Developer role required.
- The secret is shown once. Store it in a password manager / the vault, then only in local `.env` and the cluster secret store as `MOLLIE_API_KEY`. Never in the repo.
- Test keys typically start with `test_`. Do not use a `live_` key on Saturday.

## What to build (pack-first)

A fixed **EUR** one-off. Description (example):

`Table Heat — full debrief and more relatives`

Fastest path: a **Payment Link** or a **Payments API** payment, both of which send the buyer to **Mollie-hosted** checkout. Prefer hosted pages over Mollie Components on Saturday.

1. Server creates the Payment Link or Payment with `redirectUrl` and `webhookUrl` derived from `APP_URL` (public HTTPS, no trailing slash), e.g. `{APP_URL}/pay/return` and `{APP_URL}/api/mollie/webhook`.
2. Redirect the user to the checkout URL (`_links.checkout` on a payment, or the payment-link URL).
3. On webhook (or on return, as a secondary check): **fetch the payment by id** with the API. Unlock the session **only** when `status` is `paid`.
4. Do not trust the redirect query string alone. Do not unlock on `canceled`, `failed`, `expired`, `open`, or `pending`.

If the API is slow to wire, temporarily hard-wire a reusable **dashboard Payment Link** so the button still opens hosted checkout, then finish the webhook before freeze.

## Test checkout and statuses

From https://docs.mollie.com/reference/testing:

- In test mode, the regular hosted checkout is replaced by a **test checkout screen**. You can walk the flow without spending money and **pick different payment statuses** to see whether the integration handles them.
- The API otherwise behaves like live mode, **including calling your webhook**.
- For test-mode **recurring** payments there is no `checkout` URL; a `changePaymentState` URL is added instead. Table Heat is a one-off — you should not need recurring on Saturday.
- For **paid** test payments, `changePaymentState` can also be used to create a refund or chargeback from the hosted page. You do not need refunds for the demo unlock; do not treat a later refund as a reason to keep access if you have not built that path.

Statuses you must handle for the unlock:

| Status | Unlock full debrief + relatives? |
| --- | --- |
| `paid` | **Yes** |
| `open`, `pending`, `authorized` | No — wait or show “checking” |
| `canceled` | No — offer retry |
| `failed` | No — offer retry |
| `expired` | No — offer retry |

Walk at least **paid**, **canceled**, and **failed** once before the 16:30 freeze.

## Test cards

From the official testing page (any expiry, any CVV). These numbers are published by Mollie for test mode; they are not secret keys.

| Brand | Number |
| --- | --- |
| VISA | `4543 4740 0224 9996` |
| Mastercard | `2223 0000 1047 9399` |
| American Express | `3782 822463 10005` |

Note from that doc: the brand is useful for testing logo display; **when processed, test payments still defaulted to Mastercard** at the time of the doc. At the time of that doc, **only EUR** was supported for these card-failure tests.

### Magic EUR amounts (optional)

If you create a test-mode **card** payment with one of these amounts and then force the payment to `failed` in the test flow, the response includes the matching `failureReason` (https://docs.mollie.com/reference/testing):

| Failure reason | Magic amount |
| --- | --- |
| `invalid_card_number` | € 1,001.00 |
| `invalid_cvv` | € 1,002.00 |
| `invalid_card_holder_name` | € 1,003.00 |
| `card_expired` | € 1,004.00 |
| `invalid_card_type` | € 1,005.00 |
| `refused_by_issuer` | € 1,006.00 |
| `insufficient_funds` | € 1,007.00 |
| `inactive_card` | € 1,008.00 |
| `possible_fraud` | € 1,009.00 |
| `authentication_failed` | € 1,010.00 |
| `card_declined` | € 1,011.00 |

The Saturday product amount should be a normal small one-off (for example a few euros), not a magic amount, unless you are deliberately testing a failure reason.

## Webhooks

From https://docs.mollie.com/reference/webhooks:

- `webhookUrl` must be **publicly reachable HTTPS**. **localhost will not work.** Use the Logificiel cluster public URL (`APP_URL`). A temporary public HTTPS tunnel is a last resort if the cluster URL is not live yet. See `DEPLOY.md`.
- Mollie POSTs an `id` (for example a payment id). **Fetch the payment with the API**, then decide. Do not trust the POST body for status.
- Respond **200 OK quickly**. Do the fetch and unlock without blocking the response for long; keep the handler small.
- The same handler should be idempotent (a second webhook for a paid payment must not break the session).

## Mollie AI plugin and MCP for Codex

Documented ways to connect Codex / ChatGPT to Mollie (optional, useful at 14:30 if checkout is messy):

**MCP server** — https://docs.mollie.com/docs/mollie-mcp-server

- URL: `https://mcp.mollie.com/mcp`
- In the ChatGPT desktop app: Settings → MCP servers → Add server → Streamable HTTP → that URL → **authenticate via Mollie’s own login**. Do not paste a password or API key into the app. Guide: https://learn.chatgpt.com/docs/extend/mcp
- Sign-in happens on Mollie’s screen; connecting does not grant more than the account role already has.
- The previous static-token MCP method is deprecated on that page. Older clients can use `npx mcp-remote https://mcp.mollie.com/mcp`.

**Official plugin** — https://github.com/mollie/ai and https://docs.mollie.com/docs/mollie-agent-skills

- Codex install command as documented on the Agent Skills page: `codex plugin add github:mollie/ai`
- Agent Skills want a Mollie **Advanced** access token with `profile.read`, set as `MOLLIE_API_ADVANCED_ACCESS_TOKEN` (optional; not the same as the Test API key in `MOLLIE_API_KEY`). Do not commit it.

Skills described on that page: `mollie-payments`, `mollie-upgrade`, `mollie-agent-toolkit`. Hard rules they emphasise and that this app must follow:

- Never put an API key in frontend code — only a profile ID belongs there (we do not need a profile ID in the browser for hosted checkout).
- Always confirm payment status through a webhook (or a server-side API fetch); never trust the redirect page alone.
- Respond to a webhook immediately.

The MCP server can create payments, payment links, and webhooks in the connected account. Use **test mode** and do not issue live refunds or live charges.
