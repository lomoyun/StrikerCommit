# Read-Only ADW Tool Registry — Implementation Plan

1. Inventory reusable repository status/diff and review session/turn storage APIs and their error contracts.
2. Define trusted `ToolScope` and a production registry constructed per Agent run.
3. Add common schema parsing, argument validation, structured serialization, and output-budget helpers.
4. Implement and test `get_repository_status`.
5. Implement path-safe `get_file_diff` with traversal/symlink escape tests.
6. Implement `get_review_session` with repository ownership validation.
7. Implement `get_turn_detail` with session/turn ownership validation.
8. Implement `build_context_pack` by composing existing tools/services under section and total budgets.
9. Add registry listing, missing-scope, cancellation-boundary, truncation, and normalized-error tests.
10. Run focused repository/storage/chat tests.

## Validation

```bash
cd src-tauri && cargo fmt --check
cd src-tauri && cargo test chat::loop_tests
cd src-tauri && cargo test repository::
cd src-tauri && cargo test storage::
cd src-tauri && cargo test
cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings
```

## Review Gates

- No tool accepts an arbitrary repository/database root.
- No Git/SQL implementation is duplicated when a service already exists.
- Every output has an enforced budget.
- No write/destructive capability is registered.

## Rollback Point

Registry construction is scope/capability gated; disable individual definitions or return an empty registry without changing Runtime text-chat behavior.
