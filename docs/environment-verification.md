# API environment verification

Local Windows verification covered the implementation through `3d1f254` against the plan in `1dd12bb`. The subsequent formatting correction wrapped the mode schema across lines.

## Test-first history

| Behavior                               | RED     | GREEN   |
| -------------------------------------- | ------- | ------- |
| Port upper bound and CI activation     | e17b7d9 | 5f672f5 |
| Import isolation                       | 7791242 | 8665393 |
| Decimal syntax                         | 070d489 | 87745c8 |
| Explicit modes                         | 6c578de | 3c05699 |
| Default mode                           | 01ce436 | 8f4175e |
| Field diagnostics                      | 2a02e4f | 3dad5c8 |
| Development file                       | ce6e5b5 | de5b252 |
| Test and production isolation          | f5cbf2c | 8516ac6 |
| Process precedence                     | 4476c6d | 01b5a77 |
| File diagnostics                       | 504bcdb | fac7365 |
| Validation before Express construction | 68d26fc | 0a85488 |

The first test failed because the existing parser returned normally for `65536`. Both unit and coverage commands reproduced it. An isolated checkout without tests exited 1 on coverage discovery. Regression commits `02ce763`, `80d5097` and `3cd0bc3` covered working behavior. The last preceded the port handling refactor in `3d1f254`.

## Local results

- `pnpm test:unit` and `pnpm test:coverage` passed with 41 tests across three files. Backend unit V8 coverage measured 26/26 lines, 7/7 functions and 14/15 branches (93.33%). The fallback for a thrown non-Error in the entry point was uncovered.
- `pnpm lint`, `pnpm check-types`, `pnpm build` and strict OpenSpec change validation passed. `pnpm format:check` passed after correcting the mode schema layout.
- In a fresh clone, `pnpm --filter api start` reached the empty router on port 8000 without settings, 18123 from the development file and 18124 from the process. Both `pnpm dev` and `pnpm --filter api dev` also used 18124 over 18123. Each returned the expected HTTP 404. The direct invalid launch exited 1 and reported only `Invalid API setting: PORT`. Temporary servers were stopped.
- Hosted GitHub Actions and Linux startup remain unverified. Integration, component and browser suites remain pending. No database, authentication or booking behavior was exercised.
