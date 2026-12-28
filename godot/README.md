# Understory in Godot

The Godot version of the game. The browser version stays at the root of this repository and still works.

Open `godot/project.godot` with Godot 4.8 (the standard build, no .NET) and press play.

| Folder | What it holds | Rule |
| --- | --- | --- |
| `sim` | Player, guards, camouflage, throwing, physics queries | Plain objects. Never draws, never reads the clock. Same commands in, same result out. |
| `world`, `schedule` | Levels, navigation, what every guard does at every tick | Data and pure functions |
| `play` | Input, camera, characters, display, sound | Reads the simulation, never changes it |
| `workshop` | Scripts that build the character, item and sound files the game loads | Run by hand, never by the game |
| `editor` | The world editor and its time scrubber | |

Distances are metres, up is +Y, and a yaw of 0 faces +Z.
The code carries no comments. Names say what it does and these documents say why.

## Playing

The game starts at the first checkpoint. The keys are listed on the pause menu (P). Esc leaves the session.
A gamepad works as well: left stick to move, right stick to look, triggers to look closer and to throw.

`PlaySession.open(level, checkpoint, view)` plays from any checkpoint and never changes the level.

## Checks

    godot --headless --path godot -s tests/run.gd
    godot --headless --path godot -s tests/run.gd -- movement cover

The first line runs every test, the second only the ones named.

## Rebuilding models and sounds

    godot --headless --path godot -s workshop/make_models.gd
    godot --headless --path godot -s workshop/make_sounds.gd

The characters are sculpted from the shapes in `workshop/outfits.gd`. The fabric pictures come from the browser version.

## Why it is built this way

- The simulation runs at a fixed 60 steps a second and the picture is blended between steps, so it stays smooth on a 120 Hz screen and the same input always gives the same result.
- Slow motion feeds the simulation less time. It never changes the length of a step.
- The simulation asks the physics engine questions and moves bodies itself. Nothing is left to a physics step.
- A character's 17 bones are all placed directly, without parents, because the pose is solved in the space of the body.
- Cloth is coloured from where each point sits on the resting body, so patterns stay put as the body bends.
- The sense view and its yellow guards are always in the scene, so nothing has to be compiled when Q is first pressed.

## Not carried over from the browser version

Guards do not learn between runs. In the browser version they changed where they stood, and here the schedule in the level decides that.
