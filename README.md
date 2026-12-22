# Fjord Tools

Fjord Tools is a browser-based class planner for *No Rest for the Wicked*. Search 384 traits across 24 classes by name, description, or effect. Filter by class or category and track the total Insight cost of your build.

A build has six slots — two Offensive, two Defensive, one Utility, and one Ascension. Select a slot to see compatible traits, or use **Add** to fill the first available slot. Reloading the page clears your build.

## Run locally

The app uses Svelte 5, TypeScript, and Vite. With Node.js and npm installed, run the following commands from the project root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The planner is the default page and is also available at `/#/class-planner`.

## Check and build

| Command | Purpose |
| --- | --- |
| `npm run check` | Check TypeScript and Svelte components |
| `npm test -- --run` | Run the Vitest suite once |
| `npm run build` | Build the static app in `dist/` |
| `npm run preview` | Preview the production build locally |

## Project structure

- `src/App.svelte` renders the app shell and navigation.
- `src/app/routes.ts` defines the routes and default page.
- `src/features/class-planner/` contains the planner page, trait descriptions, search logic, and slot rules.
- `src/shared/` contains reusable components, styles, icons, and game data. Keep shared code independent of individual features and routes.

To add a tool, create its page under `src/features/<tool-name>/` and register it in the `routes` array. Use a leading slash in the route path, such as `/class-planner`. The navigation menu appears automatically when a second tool is registered.

## Update game data

Edit `src/shared/data/game.yaml` directly. It is the single source of truth for traits, effects, and skills. The catalog is based on experimental revision 184993. The planner displays the game's Augment category as Ascension.

- **Effects and skills** use stable IDs that must be unique across both sections. Edit `name` or `description` to update every reference.
- **Traits** are grouped by class and trait name. Edit `description`, `cost`, and `tier` to reflect balance changes. Use references such as `{fervor}` in descriptions or tags. Effects can also reference skills.
- **Tags** appear on trait cards. Optional `keywords` provide additional search terms. Review them when updating a trait.

The loader supports nested YAML mappings with two-space indentation, standalone comments, and single-line values. Use double quotes around descriptions and `\n` for line breaks. Lists, anchors, and multiline scalars are unsupported.

After editing, run `npm test -- --run`. To verify a shared effect in the browser, search for **Relentless Hunt** and check its **Fervor** description.

## Icons

Class icons are stored in `src/shared/icons/classes/`. Elemental effects use local PNG or WebP files from `src/shared/icons/effects/wiki/` and fall back to symbols when files are missing.
