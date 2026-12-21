# Split

[**Open Split**](https://rahulxnatha.github.io/split/)

Split is a shared expense tracker for roommates, trips, and everyday group spending. Record who paid, split each bill among the people it covered, and see who should pay whom at the end. Amounts are in Indian rupees (INR). No app install or account is required.

## How to use it

1. **Create a group.** Enter a name for the group and your display name.
2. **Invite your group.** Copy the trip link or share it via WhatsApp. Each person opens the link and joins with their own display name.
3. **Add expenses.** Enter what the payment was for, the amount, who paid, and who it covered. Choose an equal split or enter each person's exact share. A place or merchant name is optional.
4. **Review expenses.** People affected by an expense can confirm or dispute it. Pending and disputed expenses stay out of settlement. A proposed edit does not replace the previous confirmed version until the affected people confirm it. After a payment is recorded, use a separate adjustment rather than editing the settled expense.
5. **Settle up.** Use **Why this payment?** to see how each suggestion follows from the balances. Use **Ledger by person** to see the underlying expenses. Pay outside Split, then mark the payment as recorded.

For example, if Rahul pays ₹1,200 for dinner shared by three people, each share is ₹400. Before any other expenses, the other two each owe Rahul ₹400. With multiple expenses, Split can suggest paying a different person to settle the group's net balances with fewer transfers.

## Privacy and access

- Anyone with a trip link can view the ledger and join. Share it only with the group; don't put bank details or sensitive information in expense notes.
- Dispute notes and activity history are visible to everyone with the trip link.
- Use the same browser to keep your membership. Clearing its site data can remove your ability to edit your entries.
- The website code is public. Trip records are stored separately in the owner's restricted Google Sheet.
- Split calculates and records reimbursements. It does not send or receive money.

## Maintainer notes

- GitHub Pages serves `main` from `/ (root)`. The frontend uses `index.html`, `app.mjs`, and `core.mjs`.
- `config.mjs` points to the Google Apps Script web app URL ending in `/exec`. An empty URL enables a device-only demo; trips created in that mode are not shared across devices.
- The backend is deployed separately from the repository. To replace it, use the Split Apps Script source in a new restricted Google Sheet, run `setupSplit` once, then deploy as a **Web app** with **Execute as: Me** and **Who has access: Anyone**. Update `config.mjs` with the new `/exec` URL. Do not make the spreadsheet public.
- To check a deployment, create a test trip, open its invite in a second browser or phone, join and add an expense, then confirm it appears in the first browser. Check **Settle up** in both.
