# Source snapshot

Local project: E:/projects/dsh_lite, main, commit 596ab22438e70d1d52fa2aafa31e0622c379fc5f.
Captured 2026-09-10. Selected five Lite packages only; no credentials, runtime home or user sessions.
DSH core is consumed from published MIT-licensed 0.1.2-rc.1 packages, not copied into this snapshot.
Desktop integration is maintained separately in runtime/dsh. Source baseline tests: 18/18 passed.

`runtime/dsh/desktop-profile.json` selects 29 service entries from the MIT-licensed
published `@deepseek-ai/dsh-base@0.1.2-rc.1/cordis.patch.yml`. Bootstrap supplies
the desktop persona and resolves explicitly pinned service packages from its own
manifest. It does not depend on the DSH CLI or activate its shell/edit/subagent tools.
The desktop usage projection treats synthetic all-zero pi-ai counters as unreported;
the upstream helper and native session logs remain unchanged.
