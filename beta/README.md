# Split v2 beta

This directory serves the separate **/split/beta/** site. The live app and its data are not modified. The beta uses different browser-storage keys; a beta group is not a live group.

## Without a beta backend
Leave `config.mjs` blank for a one-browser demo. You can create a test group, add demo members, split expenses and rename yourself. Personal invites and cross-device links require the separate beta server.

## Enable shared beta testing
1. In the intended Google account, create a **new, private Google Sheet**, separate from live Split. Open **Extensions → Apps Script**.
2. Replace the new project’s `Code.gs` with **Split-Apps-Script-v2-Beta.txt**. Save and run `setupSplit` once from this new bound project.
3. Deploy a **new Web app**: execute as the owner and allow **Anyone** if invitees should not need a Google login. Leave the Sheet's sharing restricted. Don't edit the live project's deployment.
4. Put the new deployment’s `/exec` URL into **beta/config.mjs** only. The beta checks that the endpoint reports `environment: "beta"`, `rosterVersion: 2`, and `ready: true` before reading or writing any group.
5. Create a fictional group. Keep invitation and device-link tokens private.

The group creator is the admin. Only the admin can add unclaimed members and issue or replace their personal invites. New names can be selected in an expense immediately; they still have to approve their own shares. A personal invite can be used once within seven days. A linked device uses the same membership (and a separate credential), not a new person. A device link can be used once within ten minutes. A name change keeps the member ID, expense records and balance.
