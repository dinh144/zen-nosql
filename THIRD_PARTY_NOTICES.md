# Third-party registry source inventory

The shadcn CLI copied these sources into the repository on **14 Dec 2026**. The
URLs below identify the registries configured for that import.

| Registry | Source URL | Copied paths |
| --- | --- | --- |
| shadcn/ui (Base UI, Nova) | https://ui.shadcn.com/ | `components/ui/`, shared shadcn setup |
| AI Elements | `https://elements.ai-sdk.dev/api/registry/{name}.json` | `components/ai-elements/` |
| Dashboardblocks | `https://www.dashboardblocks.com/r/{style}/{name}.json` | `components/dashboardblocks/`, `hooks/`, `lib/dashboardblocks/` |
| tablecn | `https://table-cn.vercel.app/r/{style}/{name}.json` | `components/data-table/`, `components/filter/` |
| commercn | `https://www.commercn.com/r/{name}.json` | `components/commercn/` |

TODO (requires network): confirm the licence at the fetched revision for each
registry set and add the applicable copyright, licence and attribution text.
This inventory records source provenance. Licence notices for installed npm
packages are separate from the terms for copied registry source.

## Animate UI

`@animate-ui/react` version 2.5.1 (npm)

Copyright © 2025 Elliot Sutton

MIT with Commons Clause

The licence permits using the components in an application such as zen. The Commons Clause prohibits selling the components themselves. Retain the copyright notice, MIT licence and Commons Clause when redistributing the covered software. This notice applies to the npm package. The registry source verification above remains open.
