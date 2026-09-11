# StrikerCommit integration snapshot

Source: `E:/projects/Trellis_lite`, branch `main`, HEAD `466662a7`, captured 2026-09-10. The snapshot includes the source workspace's uncommitted TLL namespace, user, and bounded context changes. It is not equivalent to the upstream commit alone.

`core/` preserves the Core source files; `cli/templates.ts` and `cli/platforms.ts` preserve the installer and platform templates. The bridge lives separately in `runtime/tll/operations.mjs`. `source-hashes.json` lists SHA-256 hashes of the vendored files after CRLF-to-LF normalization. Build fails on source drift. LICENSE, COPYRIGHT and UPSTREAM.md are retained verbatim.

The app never imports CLI policy or autoCommit code. Explicit checkpoints call Core directly. Source directories are unnecessary at runtime. Node is pinned by `runtime/tll/runtime-version.json`; `npm run build:tll` packages that build machine's Node binary, the bundled bridge, metadata and notices. Build on the target OS and architecture; cross-platform packages have not been tested.

Node license source: https://raw.githubusercontent.com/nodejs/node/v22.20.0/LICENSE (stored at runtime/tll/NODE-LICENSE).
