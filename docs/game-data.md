# Updating game data

The checked-in snapshot targets **PC revision 185812**. A normal frontend build reads it directly. Regenerate it when updating the importer or reviewing a game patch. The current importer rejects unverified revisions before replacing output.

## Export on Windows

Let Steam finish the update. Use PowerShell 5.1 or later with `tar.exe` on PATH. The [exporter](../scripts/export-game-data.ps1) is standalone. Point `-GamePath` at the directory containing `NoRestForTheWicked_Data`. Use a separate output directory with about 2 GB free for this revision.

```powershell
.\scripts\export-game-data.ps1 `
  -GamePath 'D:\Steam\steamapps\common\NoRestForTheWicked' `
  -Destination 'D:\Exports'
```

The exporter creates the destination, reads `SvnRevision` from `StreamingAssets/build_version.json` and writes `fjord-game-data-185812.tar`. It preserves existing archives. For another export of the same revision, choose a different folder or move the previous file.

The TAR contains build information, the Quantum database, IL2CPP metadata, the Addressables catalog, Unity resources and `class-data.zip`. The ZIP contains selected objects and texture bytes from five Unity bundles. The manifest records file sizes, SHA-256 digests, bundle names and warnings.

Review warnings before transferring the TAR intact to Linux. Add `-Mode Diagnostic` for a separate `-diagnostic.tar` with layout details, script IDs, settings and the catalog hash. Both modes require a supported Unity layout.

## Import on Linux

Use Python 3.14 for the standard library Zstandard decoder. Create the environment once from the repository root.

```sh
python3.14 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
```

Run the importer with a trusted TAR and verify the resulting snapshot.

```sh
.venv/bin/python scripts/import-game-data.py ~/Downloads/fjord-game-data-185812.tar
.venv/bin/python tests/test_game_import.py
npm run check
npm test -- --run
npm run build
```

[The importer](../scripts/import-game-data.py) validates archive membership, revision, file sizes and checksums. It builds a temporary QDB index, decodes Unity resources and stages output beside the existing snapshot. Generation and coverage checks run before the directory swap. Keep custom files outside `src/shared/game/`. The standalone test suite runs after publication, so review the diff before committing.

| Generated path under `src/shared/game/` | Expected content for PC 185812 |
| --- | --- |
| `game-data.json` | 6 factions, 24 classes, 384 active traits, 1,315 reachable entities and 2,568 reference occurrences |
| `assets/class-icons/` | 24 transparent symbols referenced by class `display.icon` |
| `assets/classes/` | 24 full portraits referenced by class `display.portrait` |
| `assets/effects/` | 83 textures shared by 148 modifier views |
| `assets/stats/` | 57 icons cropped from the game atlas |

## Reading the snapshot

Follow `factions[].classes[].slots[]` into `entities` by string GUID. Each trait points to its direct modifier. Slot order, category and Insight cost come from the game. Keep IDs as strings even when they look numeric. Different effects can have identical display names.

Each entity retains serialized fields in `source.raw` and ordered nonzero references in `source.refs`. Branches expose common events, conditions and actions. Conditions retain their scope and inversion. Grants, removals, stack scaling, stage changes and tooltip keywords have distinct meanings. For example, Steady Cadence grants one Aegis stack. Its keyword link does not grant another stack. Aegis Strike supplies the Poise Damage bonus.

Quantities record raw values, units and encoding. Divide fixed-point values by 65,536. Stack counts are integers. The English templates retain game markup and numbered arguments. A number can mean different things in different templates. Check each binding against the corresponding modifier.

## Supporting a new patch

1. Review the export manifest. If collection fails, inspect the UnityFS and serialized file layout, script IDs and sprite offsets in the PowerShell exporter.
2. Check [database.py](../scripts/game_import/database.py) for changes to the QDB frame, Zstandard dictionary and IL2CPP tables. Check [unity.py](../scripts/game_import/unity.py) for bundle indices, object offsets, sprite references and texture formats.
3. Review [planner.py](../scripts/game_import/planner.py) for new types or enum values. Compare class slots, links, texts, icons and missing targets against the previous snapshot. Update the supported revision and coverage checks only after explaining the differences.
4. Recheck template bindings and damage schools in the [frontend library](../src/features/class-planner/library/). Run both test suites, compare repeated imports of the same archive and complete the [browser checks](development.md#checks-before-merging).

## Known limitations

- Tier assignment remains unverified. The snapshot uses `null` and the page omits tiers.
- The snapshot has 72 trait templates with placeholders. Groundbreaker and Veiled Presence still have partial values, as does the Tempo effect.
- One animation reference remains unresolved at `Animations[0].ActorRef` on object `2713165183109980875`. It is recorded in `unresolved` and checked explicitly.
- The graph represents possible paths. Runtime timing, nonlinear curves and the order of stacked bonuses have not been verified in combat.
