# Zombie base defence: genre research

These notes are a survey of the zombie base-defence / colony-survival genre, made before any design work. Representative games include *They Are Billions*, *Diplomacy is Not an Option*, *Age of Darkness: Final Stand*, *7 Days to Die* (horde nights), *Project Zomboid* (base building), *Mindustry* and classic tower defence. *Last Lantern* takes the genre's conventions, not any one game's content.

## What defines the genre

1. **Build, expand, defend, with a clock.** You develop an economy by day while a visible countdown runs to the next wave. Waves grow over time and build to a final "last stand" wave. The tension comes from greed: every new building extends the perimeter you have to hold.
2. **Hordes that use pathfinding.** Large crowds of weak enemies. They find gaps, swarm whatever is undefended, and break through walls when there is no way round.
3. **Infection and snowballing.** One leak can turn houses or units into more zombies, so a small mistake grows.
4. **Noise and attention.** Combat, industry and gunfire draw dormant enemies from the map. Players manage noise as a resource.
5. **Layered defences.** Walls, gates, towers, traps and a mobile reserve of fighters. Chokepoints matter more than raw stats.
6. **A dependency chain in the economy.** Population, food, workers and materials depend on each other. Over-expanding without housing or food stalls everything.
7. **A clear enemy roster.** Each zombie type has a role: walker (fodder), runner (finds gaps), tank (breaks walls), spitter (outranges defenders), flier (ignores walls), exploder (area damage on death), plus a boss.

## Common player complaints

- **One leak loses an hour.** Infection cascades plus no mid-mission saves feel punishing rather than tense.
- **Slow, scripted openings** before anything interesting happens.
- **Not knowing where the next wave comes from**, so defeats feel random.
- **Being unable to pause and give orders** at real-time speed with hundreds of units.
- **Walls that are either useless or absolute**, depending on how the AI paths.
- **Performance collapsing** in late waves.

## How Last Lantern responds

| Finding | Design response |
| --- | --- |
| Build/defend with a clock | Day/night cycle. Each night's horde is bigger; the middle night and the final night add an Abomination. The final night comes from all four edges. |
| Pathing hordes | A Dijkstra flow field from your buildings, with walls costed by their remaining hp. The dead go round walls when there is a way and break through the weakest spot when there isn't. |
| Infection without unfair cascades | Houses fill a visible infection meter, with an alert at 50%, and take about 12 s of contact to turn. Fallen fighters rise. You lose ground, but you can see it coming. |
| Noise | Industry and gunfire wake dormant packs. Flares let you pull the dead away on purpose. |
| Layered defence | Palisades, stone walls, gates, spike traps, towers, ballistae, plus Wardens, Rangers and Marksmen trained at Barracks. |
| Economy chain | Colonists staff jobs, and a shortfall lowers efficiency. Food is a supply. Producers need nearby terrain. Building needs lamplight, so expansion means pushing the light out. |
| Enemy roster | Shambler, Runner, Brute, Spitter, Bloater, Gaunt (flier), Abomination (boss). |
| "One leak loses an hour" | The game snapshots every dawn. **Back to the dawn of day N** retries just that night. |
| Slow openings | You start with a Hall that produces and fights, three fighters, and resources for a first ring of buildings. The first dusk comes after about 2⅓ minutes. |
| Unknown spawn direction | At dusk the next horde's edges are announced, with red screen-edge arrows and a line on the minimap. |
| Pause-and-order | Space pauses, and the game still accepts every order. Speed runs from 0.5× to 3×. |
| Late-wave performance | Fixed-step sim, a spatial hash, one flow field shared by the whole horde, and a per-tick A* budget. Tested at about 190 zombies with no errors. |
