# Development

Use Node.js 22.12+ with npm. From the repository root, run `npm ci` and `npm run dev`. Frontend development uses the snapshot in [src/shared/game](../src/shared/game/). Python and a game installation are only needed to regenerate it. Snapshot tests require Python and Pillow.

## How data reaches the page

1. [Vite](../vite.config.ts) reads `game-data.json` and watches it for changes. The `virtual:planner-library` module supplies a compact catalog to the browser. The full database stays on the build machine.
2. [The compiler](../src/features/class-planner/library/compile.ts) resolves class slots, local tooltip links, filter groups and search terms. [The schema](../src/shared/data/schema.ts) defines the graph and its traversal. A path stops on a cycle, but two branches can reach the same table with different parameters.
3. [Text handling](../src/features/class-planner/library/text.ts) binds template arguments and converts supported game markup to text segments. Svelte renders these segments as text and components. Never inject game markup as HTML.
4. [The runtime library](../src/features/class-planner/library/index.ts) resolves image URLs, narrows results and checks slot compatibility. The modal preview and library share the same Match any / Match all predicate.

The planner loads transparent class symbols, stats and effect icons. Full portraits stay in the snapshot for future use. Vite resolves PNGs through a static glob, so include any new asset directory there before exposing it in the UI.

## Where to make changes

| Task | Entry point |
| --- | --- |
| Add a tool or change the default route | [routes.ts](../src/app/routes.ts) |
| Change selection, replacement or search state | [ClassPlannerPage.svelte](../src/features/class-planner/ClassPlannerPage.svelte) |
| Change the six slots or the Insight total | [BuildPanel.svelte](../src/features/class-planner/BuildPanel.svelte) and [types.ts](../src/features/class-planner/library/types.ts) |
| Change the trait card | [TraitCard.svelte](../src/features/class-planner/TraitCard.svelte) |
| Change the filter dialog or school aliases | [FilterDialog.svelte](../src/features/class-planner/FilterDialog.svelte) and [schools.ts](../src/features/class-planner/library/schools.ts) |
| Change nested effect rendering | [GameText.svelte](../src/features/class-planner/GameText.svelte) and [ReferencePopover.svelte](../src/features/class-planner/ReferencePopover.svelte) |
| Change colors or shared planner layouts | [theme.css](../src/shared/styles/theme.css) and [planner.css](../src/features/class-planner/planner.css) |

## Checks before merging

```sh
npm run check
npm test -- --run
npm run build
git diff --check
git diff --cached --check
git status --short
```

Vitest covers routing, graph traversal, the compiled catalog, linked descriptions, filter behavior and slot rules. For snapshot or importer changes, also run the [Python checks](game-data.md#import-on-linux). Inspect new files in Git status. Include the snapshot and its referenced images together. Keep local archives, virtual environments, intermediate exports and `dist/` out of commits.

Run `npm run preview` to inspect the static build. Check the following on desktop and a narrow mobile viewport.

- Open Filters, choose Lightning and add Divine Retribution. Reset filters and confirm the selection remains.
- Fill all six slots. Check descriptions, the Insight total, replacement and removal.
- Pin Aegis on Steady Cadence, then open Aegis Strike. Check that Escape dismisses the tooltip.
- Change a filter and cancel. Confirm the results are unchanged and the page has no horizontal overflow.
