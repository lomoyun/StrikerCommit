# Open Project Folder Picker

## Goal

Make the `Open Project` button open a native folder picker in the Tauri desktop app so users can browse and choose a repository directory instead of typing the path manually.

## Requirements

- `Open Project` opens a system directory picker in desktop/Tauri runtime.
- When a directory is selected:
  - update repository path input;
  - refresh repository status for the selected path.
- When the picker is cancelled, keep the existing path unchanged.
- Web/static preview must not crash; it may show a preview-only/fallback notice or keep current behavior.
- Use the official Tauri dialog plugin instead of custom shell commands.
- Do not add Git write operations.

## Acceptance Criteria

- [x] `Open Project` no longer only refreshes current path.
- [x] Desktop runtime can browse folders and select a project directory.
- [x] Browser preview remains safe and does not throw.
- [x] `npm run build`, `npm run lint`, and `cargo test --manifest-path src-tauri\Cargo.toml` pass.

## Verification Notes

- `npm run build` passed.
- `npm run lint` passed.
- `cargo test --manifest-path src-tauri\Cargo.toml` passed.
- `npm run tauri:build` was attempted, but the nested `beforeBuildCommand` hit the known Windows `esbuild spawn EPERM` environment issue while standalone `npm run build` passed.

## Out of Scope

- Recent project list.
- Validating whether the selected folder is a Git repo before setting the path.
- Opening files, only folder selection.
