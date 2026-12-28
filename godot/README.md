# Understory in Godot

The Godot version of the game. The browser version stays at the root of this repository and still works.

Open `godot/project.godot` with Godot 4.8 (the standard build, no .NET) and press play.

| Folder | What it holds | Rule |
| --- | --- | --- |
| `sim` | Player, guards, camouflage, throwing, physics queries | Plain objects. Never draws, never reads the clock. Same commands in, same result out. |
| `world`, `schedule` | Levels, navigation, what every guard does at every tick | Data and pure functions |
| `play` | Input, camera, characters, display, sound | Reads the simulation, never changes it |
| `editor` | The world editor and its time scrubber | |

Distances are metres, up is +Y, and a yaw of 0 faces +Z.
The code carries no comments. Names say what it does and these documents say why.
