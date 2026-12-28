# Understory in Godot

The Godot version of the game. The browser version stays at the root of this repository and still works.

1. Install [Godot 4.8](https://godotengine.org/download), the standard build without .NET.
2. Open `godot/project.godot` in it and wait for the first import.
3. Press play (Cmd B on a Mac). The game opens in the world editor. Press P there to play, and F1 or Esc in play to come back.

From a terminal in the repository, `godot --path godot` opens the editor and `godot --path godot -- --play` goes straight into play.

| Folder | What it holds | Rule |
| --- | --- | --- |
| `sim` | Player, guards, camouflage, throwing, physics queries | Plain objects. Never draws, never reads the clock. Same commands in, same result out. |
| `world`, `schedule` | Levels, navigation, what every guard does at every tick | Data and pure functions |
| `view` | Ground, props, plants, grass and sky | Draws a level and follows its changes. Shared by play and the editor. |
| `play` | Input, camera, characters, display, sound | Reads the simulation, never changes it |
| `editor` | The world editor and its time scrubber | Changes a level only through `EditHistory`, so everything can be undone |

Distances are metres, up is +Y, and a yaw of 0 faces +Z.
## The world editor

Everything in a level happens on one clock of 60 frames a second. The timeline at the bottom has a lane for each guard, and the world above shows the exact frame under the playhead. What the editor shows at a frame is what an undisturbed guard does at that frame in play, because both read the same schedule.

| To | Do |
| --- | --- |
| Step through time | Left and Right for one frame, with Shift for one second. Space runs it. Drag the ruler to scrub. |
| Add a guard | 2, then click where they appear at this moment, then click each place they walk to. Hold Shift for a jog. Esc ends the walk. |
| Say where a guard is right now | Drag the guard. The schedule gains a stop at this frame. |
| Change when | Drag a block in the timeline, or its edges for the wait. With Shift, everything after it moves too. K and L make the selected stop arrive or leave at the playhead. |
| See what guards see | The cones are blocked by walls and shaped for the stance and hidden percentage chosen in the top bar. Watched shades the ground by how much of the level's time it is in someone's sight. |
| Try it | P plays from the selected checkpoint. Shift P plays from under the pointer at this moment. Back in the editor, your last run is drawn and can be scrubbed. |

H lists every key. The level's panel lists walks that cannot be made in the time given. Edits save themselves to `levels/<name>.json`, one line for each thing, so a change reads well in a diff.

### Saying where and when

Press C with the pointer over something to copy a reference such as `MV-G6.95 @00:25+00 guard-2 stop 3 (The gate)`.

- `MV` is the level, Marrow Valley.
- `G6` is a 10 m square: columns are lettered from west to east, rows numbered from north to south.
- `.95` is the metre inside it: 9 m east and 5 m south of the square's corner.
- `@00:25+00` is minutes, seconds and frames.
- `guard-2 stop 3` is what was selected.

G goes to any reference, time or name.

### Schedules

A guard has stops. Each has a place, the frame they arrive, how long they wait, and optionally where they face. At the end they stay, leave, or walk round again. The walk between two stops takes exactly the time between them, so its pace follows from the schedule. The route bends round obstacles by itself.

`Round.sample(tick, pose)` answers where a guard is at any frame without playing up to it, which is why scrubbing backwards costs the same as forwards.

## Tests

`godot --headless --path godot -s res://tests/run.gd` runs everything. Add `-- round timetable` for only those files.

The code carries no comments. Names say what it does and these documents say why.
