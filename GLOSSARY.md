# Understory

A stealth game about crossing a guarded valley unseen. These are the words the code, the tests and the documents share.

## Language

### You

**Player**:
The person in the valley whom the **Guards** are looking for. Drawn as the scout.
_Avoid_: Hero, agent, character

**Stance**:
How upright the **Player** is: standing, crouched or prone.
_Avoid_: Posture, pose

**Sneaking**:
Being crouched, prone or in cover.
_Avoid_: Stealth mode, hiding

**Activity**:
The one thing the **Player**'s body is busy with: moving, cover, diving, rolling or getting over something.
_Avoid_: State, action

**Press**:
A button pushed once. While a throw is being aimed, every press cancels it.
_Avoid_: Input, key

### Being hidden

**Uniform**:
The pattern the **Player** wears, which suits some surfaces and not others.
_Avoid_: Camo, outfit, skin

**Hidden**:
How hard the **Player** is to see, from 0 to 100. It sets how far away a **Guard** can notice them.
_Avoid_: Camo index, visibility

**Shade**:
Being out of the sun, behind something solid or under a tree.
_Avoid_: Shadow, darkness

**Disguise**:
The pantomime sheep. While it is worn, **Hidden** depends on behaving like a sheep instead of on the **Uniform**.
_Avoid_: Costume, box

### Guards

**Guard**:
Someone patrolling the valley.
_Avoid_: Soldier, enemy, NPC

**Notice**:
How sure a **Guard** is that they have seen someone.
_Avoid_: Suspicion, awareness, detection

**Double take**:
A **Guard**'s second look before raising the alarm.
_Avoid_: Reaction time

**Close call**:
What a **Double take** is to the **Player**: a short slowed moment to get out of sight.
_Avoid_: Reflex mode, bullet time

**Noise**:
A sound with a place and a distance it carries.
_Avoid_: Loudness, sound

**Threat ring**:
The faint ring around the **Player** while sneaking, swelling towards each **Guard** nearby.
_Avoid_: Radar, sonar, awareness ring

**Known**:
Said of a **Guard** the **Player** has had in clear view since the run began. The sense view shows known guards.
_Avoid_: Tagged, marked, sensed

### Between runs

**Run**:
One attempt at the valley, ending in being caught or reaching the goal.
_Avoid_: Game, session, level

**Experience**:
What the **Guards** remember from past **Runs**. It fades.
_Avoid_: Memory, save

**Orders**:
How the **Guards** will behave for the whole of the next **Run**, drawn up from **Experience**.
_Avoid_: AI settings, difficulty

**Lesson**:
One change in the **Orders** that the **Player** is told about.
_Avoid_: Hint, tip

### The schedule

**Round**:
Everything a **Guard** does from appearing to the end of their last **Stop**, worked out from their stops. It can start again.
_Avoid_: Patrol, route, path

**Stop**:
A place in a **Round** where a **Guard** arrives, waits and leaves, each at a set moment.
_Avoid_: Waypoint, node, keyframe

**Leg**:
The walk between two **Stops**. It takes exactly the time between them, so its pace follows from the schedule.
_Avoid_: Segment, path

**Tick**:
One sixtieth of a second, the step in which everything in the valley happens.
_Avoid_: Frame, step

### Making a level

**Checkpoint**:
A place, a moment and what the **Player** carries, from which a **Run** can start.
_Avoid_: Spawn, save point

**Whereabouts**:
A place, a moment and what is selected, written on one line, such as `MV-G6.95 @00:25+00 guard-2 stop 3`.
_Avoid_: Coordinates, reference, location

**Edit**:
One change to the level that is undone in one go, however many things it touches. A drag is one edit from press to release.
_Avoid_: Command, action, transaction

**Onlooker**:
The imagined **Player**, of a chosen **Stance** and **Hidden**, for whom the editor draws what the **Guards** can see.
_Avoid_: Dummy, viewer

**Silhouette**:
The three heights on a body that a **Guard** looks for. They sink as the body does.
_Avoid_: Hitbox, sample points
