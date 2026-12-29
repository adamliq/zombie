# Last Lantern

An isometric real-time strategy game of base defence against the dead. It runs in the browser with no build step or dependencies: open `index.html`.

You hold a colony at the centre of a fogged frontier. By day you gather, build and push the lamplight outwards. At dusk the game announces which edges tonight's horde will come from. At night the horde arrives. Survive every night of the campaign (6, 9 or 12) to win. Each night is bigger than the last. The middle night and the final night bring an Abomination, and the final night comes from all four edges.

It reuses the RTS view from **Kilnblood** (`adamliq/remake`). That covers the 2:1 isometric projection, the terrain baked onto a canvas once, camera pan and zoom, depth sorting, the fog texture, the minimap, box select and the bottom command tablet. The game is built on that view as a new design.

## How to play

- **Economy.** Colonists (shown as *pop*, from the Hall and Shacks) staff your buildings. When fewer colonists than jobs exist, everything works at reduced efficiency. Food comes from Farms and Hunter's Lodges. Sawmills, Quarries and Mines produce only if forest, crag/hill or ore lies within their radius.
- **Lamplight.** You can only build inside lit ground. Lamps extend it. Light also drives back the night overlay.
- **Walls.** Drag to lay a palisade or stone wall line. The dead route around walls when a way round exists, and batter through the weakest point when one doesn't. Gates let your fighters through.
- **Infection.** Zombies clawing at a Shack build up an infection meter on it. At 100% the residents turn. Defend houses or keep them inside the walls.
- **Noise.** Sawmills, quarries, mines and gunfire make noise that wakes dormant packs in the fog. A Flare (V) makes a loud noise somewhere else on purpose, pulling the dead away.
- **Nests** breed wanderers until you burn them out. **Crates** in the wilds hold supplies.
- **Upgrades.** Select any building and press `U` to raise it a tier. It keeps working while it upgrades, and the look changes: shutters, stone and then a chimney on shacks; a second archer, fire arrows and then a stone Lantern Tower with a searchlight; a windmill on the top farm; spikes on Bastion walls; a portcullis on the gate. Upgrading a wall upgrades the whole connected line, paid per segment. A building's second upgrade needs a Fortified Hall and its third needs a Lantern Keep. Third upgrades: Stone House, Windmill Farm, Bastion, Lantern Tower, Siege Engine.
- **Arms and armour.** A Barracks sells three weapon and three armour upgrades for each fighter type. Level 2 needs a Drill Yard and level 3 a War College.
- **Research.** Select the Hall and press `R` to open its research page. Eighteen items in all; what you have learned drops off the page. Some need a better Hall:

  | Research | Needs | Does |
  |---|---|---|
  | Field Surgeons | | Fighters heal 3× as fast in lamplight, at night too |
  | Lime Mortar | | Buildings mend twice as fast, and at night once left alone |
  | Phosphor Flares | | Flares recharge twice as fast, burn longer, pull from further |
  | Bounty Rolls | | 1 coin per kill, 10 for the big ones |
  | Tar Pots | Fortified Hall | Walls and gates burn whatever strikes them |
  | Alarm Bells | Fortified Hall | 30 seconds more warning, and the horde's size |
  | Hardtack Rations | Fortified Hall | Fighters eat half as much |
  | Lens Grinders | Lantern Keep | +1 range for towers, Bolt Throwers and the Hall; +1 light for every lamp |
  | Officers' Mess | Lantern Keep | Kills count double toward ranks |
- **Ranks.** Fighters become Veterans after 5 kills and Elites after 15, with more health and damage and gold chevrons over their heads. A War College trains recruits as Veterans.
- If a night goes wrong, the pause menu offers **Back to the dawn of day N**.

### Controls

| Input | Action |
| --- | --- |
| Left-click / drag | Select / box select |
| Right-click | Move, attack, or set the barracks rally point |
| Edge pan, middle-drag, arrow keys | Move the camera |
| Mouse wheel | Zoom |
| `+` / `-` | Game speed (0.5× to 3×) |
| `B` then a letter | Build palette (Q W E R T Y A S D F G Z X C) |
| `V` | Flare |
| `A` / `S` / `H` | Attack-move / stop / hold |
| Ctrl+0–9, 0–9 | Set / recall a control group (double-tap to centre on it) |
| `Tab` | Select all fighters |
| `.` | Next idle fighter |
| `Home` | Centre on the Hall |
| `U` | Upgrade the selected building |
| `R` (Hall selected) | Open the research page |
| `Del` | Demolish the selected building |
| Space / `P` | Pause (orders still work while paused) |
| `Esc` | Cancel / deselect / pause menu |
| `F1` | Help and bestiary |

### On a phone or tablet

The game works on touchscreens. On a phone held sideways the commands sit down the right edge and the map takes the rest; held upright, they sit under the map.

| Gesture | Does |
|---|---|
| Tap | Select a fighter or building. With fighters selected, tapping the ground sends them there and tapping the dead attacks |
| Drag / pinch | Look around / zoom |
| Hold, then drag | Box-select fighters |
| Touch a selected fighter and drag | Send the group to where you let go (let go on a zombie to attack it) |
| **All** / squad buttons on the map's edge | Tap to select, tap twice to look at them, hold to save the selected fighters as that squad |
| Two-finger tap | Deselect |
| Double-tap or hold a fighter | Select all of that kind on screen |
| Building | Pick it, drag its ghost into place, then tap **✓ Place** |
| Walls and spike pits | Drag one piece to where the line starts and tap **Start here**, then drag to where it ends and tap **✓ Place**. **Back** moves the start again |
| Research, upgrades, demolish | Tap once to see the cost, tap again to confirm |

On a touchscreen, taps and drags send fighters with an attack-move, so they stop to fight whatever they meet. The **Fight on / Just go** button on the fighters' card switches to a plain move, for pulling back.

The ⛶ button in the top bar goes full screen where the browser allows it.

## Code map

| File | Contents |
| --- | --- |
| `js/data.js` | Terrain, biomes, buildings, units, zombies, research, upgrades and ranks, difficulty |
| `js/map.js` | Procedural map: clearing, guaranteed resources, river, roads, nests, packs |
| `js/sim.js` | Fixed-step simulation: economy, light, flow field, combat, hordes, day/night |
| `js/render.js` | Iso renderer, fog, night lighting, edge warnings, minimap (from Kilnblood) |
| `js/scenery.js` | Terrain painter (from Kilnblood) and building art |
| `js/sprites.js` | Survivors and the dead |
| `js/audio.js` | Synthesised Web Audio sound effects and night music |
| `js/ui.js` | Input, selection, command card, HUD |
| `js/main.js` | App shell: menus, setup, loop, dawn snapshots, end screen |
| `docs/RESEARCH.md` | Genre research and how it shaped the design |
