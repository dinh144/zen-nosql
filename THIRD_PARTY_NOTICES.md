# Third-party registry source inventory

The shadcn CLI copied these sources into the repository on **14 Dec 2026**. The
URLs below identify the registries configured for that import.

On 21 Dec 2026 the shadcn CLI added the remaining Base Nova components,
`hooks/use-highlighted-code.ts` and `lib/highlighter.tsx` from shadcn/ui
under the same MIT terms. Existing customized components were retained.

The chat renderer uses `react-markdown` 10.1.0 (MIT, copyright Espen
Hovlandsdal) and `remark-gfm` 4.0.1 (MIT, copyright Titus Wormer).
Neither CopilotKit nor assistant-ui is included in the shipped application.

| Registry | Source URL | Copied paths |
| --- | --- | --- |
| shadcn/ui (Base UI, Nova) | https://ui.shadcn.com/ | `components/ui/`, shared shadcn setup |
| AI Elements | `https://elements.ai-sdk.dev/api/registry/{name}.json` | `components/ai-elements/` |
| Dashboardblocks | `https://www.dashboardblocks.com/r/{style}/{name}.json` | `components/dashboardblocks/`, `hooks/`, `lib/dashboardblocks/` |
| tablecn | `https://table-cn.vercel.app/r/{style}/{name}.json` | `components/data-table/`, `components/filter/` |
| commercn | `https://www.commercn.com/r/{name}.json` | `components/commercn/` |

## AI Elements (Apache-2.0)

Copyright 2023 Vercel, Inc.

The [vercel/ai-elements](https://github.com/vercel/ai-elements) LICENSE file
specifies Apache 2.0 even though GitHub reports `NOASSERTION`. See the
[full licence](LICENSES/Apache-2.0.txt).

**Modification notice.** In `components/ai-elements/`, zen modified
`prompt-input.tsx` to remove file capture, drop and paste handling and adapt
event types for Base UI.

## MIT registry sources

The copied files have no copyright headers. The following notices come from
the upstream repositories, checked on 14 Dec 2026.

| Repository | Attribution |
| --- | --- |
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | Copyright (c) 2023 shadcn |
| [LGLabGreg/dashboardblocks](https://github.com/LGLabGreg/dashboardblocks) | Copyright (c) 2025 dashboardblocks |
| [sadmann7/tablecn](https://github.com/sadmann7/tablecn) | Copyright (c) 2024 Sadman Sakib |
| [Logging-Studio/Commercn](https://github.com/Logging-Studio/Commercn) | The README states MIT. The repository has no separate LICENSE file. |

### MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Animate UI

`@animate-ui/react` version 2.5.1 (npm)

Copyright © 2025 Elliot Sutton

MIT with Commons Clause

The licence permits using the components in an application such as zen. The Commons Clause prohibits selling the components themselves. Retain the copyright notice, MIT licence and Commons Clause when redistributing the covered software. This notice applies to the npm package.
