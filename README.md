# Fjord Tools

An English class planner for *No Rest for the Wicked*. Explore 384 traits across 24 classes, filter by damage school or effect, and build a six-slot loadout with a running Insight total.

## Run locally

Use Node.js 22.12+ and npm. The repository includes the generated data for PC revision 185812.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The planner is the default page at `/#/class-planner`.

## Documentation

- [Using the planner](docs/class-planner.md) covers builds, search, filters and tooltips.
- [Development](docs/development.md) explains the architecture, tests and pre-merge checks.
- [Updating game data](docs/game-data.md) covers Windows export, Linux import and patch validation.
