# Split

[Open Split](https://rahulxnatha.github.io/split/)

Split tracks shared expenses in Indian rupees for roommates, trips, and everyday groups. It records who paid and who shared each expense, then shows who should reimburse whom. It does not move money.

## Use Split

1. **Create a group** and enter your display name. Share the invite; groups with personal invites enabled let the admin add members and send individual links.
2. **Add an expense** with the amount, payer, and people it covered. Split equally or enter each person's exact share.
3. **Review changes.** On groups with auto-apply enabled, new expenses, edits, and removals take effect without a vote. Changes stay in the history and can be disputed. Older groups may still require confirmation.
4. **Settle up.** Open **Why this payment?** for the breakdown, or **Share on WhatsApp** to send it. Pay outside Split, then use **Mark as paid externally** to record the payment.

For example, if one person pays ₹1,200 for dinner shared equally by three people, the other two owe ₹400 each before any other expenses are considered.

## Access and privacy

- Share invite and device links only with the person they are for. Don't enter bank details or sensitive information in expense notes.
- Group records live in the owner's restricted Google Sheet. The website code is public.
- Keep your current browser session, or link a second device where supported before clearing site data.

## Maintainer notes

- [`index.html`](index.html) and [`app.mjs`](app.mjs) drive the UI. [`core.mjs`](core.mjs) calculates shares and settlements; [`roster.mjs`](roster.mjs) handles member and device-link screens. [`beta/`](beta/) is separate from the main app.
- [`config.mjs`](config.mjs) points to the separately deployed Apps Script web app. An empty endpoint enables a local-only demo; it does not create shared groups.
- To preview changes, run `python -m http.server 8000` from the repo root. With the live endpoint configured, use a throwaway test group, not a real ledger. Check invite, equal and custom splits, dispute handling, and settlement totals from two browsers before changing the live app.
