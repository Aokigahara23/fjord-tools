# Using the Class Planner

Open `/#/class-planner`. The library lists classes alphabetically and keeps each class's 16 traits in game order. You can combine classes freely. Factions have no effect on selection.

## Build a loadout

Select **Add** to fill the first compatible slot. A build holds two Offensive, two Defensive, one Utility and one Ascension trait. Ascension is the interface label for the game's Augment category.

Select a filled slot to replace it. The library switches to that category and compatible cards show **Replace**. Select **Cancel** to leave the slot unchanged. You cannot equip the same trait twice.

The build panel shows descriptions and total Insight. Use **×** to remove a single trait or **Clear all** to empty the build. **Reset filters** keeps the build. Reloading the page restores the selected traits.

## Share a build

Copy the address from your browser after adding, replacing or removing a trait. Opening the link restores the same traits in the same slots, including gaps. Search, filters and the slot selected for editing stay out of the link. Clear all removes the build code.

For example, `/#/class-planner/v1.mem5n3tb80gr` equips Steady Cadence in the first Offensive slot. Invalid or unavailable traits cause the whole link to be rejected with a warning.

## Find a trait

Search matches words across the class, category, trait name, description, linked effects and indexed terms. For example, try `guardian poise 25%` to find Steady Cadence through its Aegis Strike bonus.

Class, search and category narrow the pool shown in **Filters**. Damage schools opens by default. Search for `shocking` to find Lightning or `freezing` to find Ice.

| Filter | What it includes |
| --- | --- |
| Damage schools | Traits associated with Fire, Ice, Lightning, Bleed, Plague or Physical through descriptions, effects, stats or damage data |
| Stats | Individual characteristics mentioned in descriptions or modified by a mechanic |
| Mechanics | Action terms from game text, such as Perfect Dodge |
| Effects | Named effects associated with the trait, including indirect links |
| Grants and Removes | Actions that give or remove a status, including actions in helper branches |
| Requires and Requires absence | Positive and inverted status checks |
| Scales with and Unlocks | Stack dependencies and stage transitions |

**Divine Retribution** deals Lightning retaliation damage. Find it under **Damage schools → Lightning** or **Stats → Retaliation Damage**. The narrower **Stats → Lightning Damage** filter covers a different characteristic.

Each option shows its count in the current pool. The **Show traits** button previews the combined result. Choose **Match any** to include any selected option, or **Match all** to require every option. For example, select **Grants → Slipstream** and **Removes → Slipstream** with **Match all** to find Tailwind. Applying the changes adds removable chips above the results. Cancel or press Escape to discard the draft.

## Read the effects

Hover over an underlined effect or click to pin its tooltip. Follow links inside a tooltip for nested effects. Press Escape to dismiss it. Filters group same-name effects for discovery, while the tooltip follows the local game reference when available.

The planner describes possible interactions. A result can depend on equipment, a particular event or an effect already being active. It does not predict combat outcomes. Some descriptions omit unverified values and carry a warning. See [data limitations](game-data.md#known-limitations).
