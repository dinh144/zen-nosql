# Playwright flake sweep

Baseline: `289e41b`. Five rounds, each with live, selected Haiku fixture, and catalogue-disabled invocations. Every invocation acquired the heavy lock separately. Each cell counts rounds with a failure divided by rounds with at least one enabled case. The raw JSON and logs sit beside this report.

| Spec | Live before | Fixture before | Catalogue-off before | Live after | Fixture after |
| --- | ---: | ---: | ---: | ---: | ---: |
| admin | 0/5 | — | — | — | — |
| authz | 0/5 | — | — | — | — |
| buyer-handoff | — | 1/5 | — | — | 0/10 |
| buyer | 0/5 | — | — | — | — |
| catalogue | 2/5 | — | 0/5 | 0/10 | — |
| discovery | 0/5 | — | — | — | — |
| reservation-demo | 2/5 | — | — | 0/10 | — |
| seller | 0/5 | — | — | — | — |
| session | 1/5 | — | — | 0/10 | — |
| set-edits | 1/5 | 1/5 | — | 0/10 | 0/10 |
| shop | 5/5 | 0/5 | — | 0/10 | 0/10 |
| stripe | 0/5 | — | — | — | — |

- The shop admin demo checked markup removed by the sales chart redesign. It now opens the daily figures disclosure and asserts that the visible paid-orders table has seven rows.
- The live five-item Studio scenario could not connect to its provider. The interaction now runs with the local provider fixture when text edits are enabled, and retains its flag-off assertion. The existing opt-in live photo scenario remains available.
- Catalogue, session, reservation, set-edits, and buyer-handoff hit `EDQUOT` while writing Playwright traces. Verification moves both `TMPDIR` and Playwright outputs to the home filesystem and keeps failure traces enabled. Reservation teardown now attempts database cleanup and connection close even if a browser context fails to close.
- Main `a3714b9` was merged at `e1f1794`. Typecheck and 168 unit tests passed there.


## Verification

- The shop smoke test now uses accessible controls shared by the seller and admin reports. Opening the admin table exposed a dark-mode cell contrast issue, fixed with the existing foreground token. One intermediate round caught axe sampling interpolated button colors during the theme toggle. The final test verifies the toggle and URL, then reloads in the selected palette and opens the daily figures for the audit.
- The live and fixture repeat series ran against a single production build at `1289485`, with the shop test refined during those runs. The shop numbers use the fresh ten-run `verified-shop-*.json` series on `3fc8bb0`. An additional ten runs of both role demos passed on that revision. Other affected specs were unchanged across the repeat series. Fixture shop coverage is the one photo recovery case. The five-item edit is counted with the fixture cases.
- Playwright kept its original timeouts. The baseline totals include the trace write failures. Trace output and browser temporary files moved to `/home/dinh/work/zen-flake-sweep-artifacts` for verification. JSON, text logs, and exit statuses are under `/tmp/zen-build/flake-sweep`.
- Main `455b1cff45e545b9e520537baf8d9887d203e244` merged at `9e6b5f975ac587936bc9eb1c8f7c615a10397d3b`. The locked build, typecheck, and all 170 unit tests passed. The full live suite passed 62 tests with 11 configuration-gated skips. The targeted Haiku fixture run passed all eight cases, including trusted Vietnamese IME input.

Raw JSON, logs and traces from this sweep were not kept; only this report is archived (15 Dec 2026).
