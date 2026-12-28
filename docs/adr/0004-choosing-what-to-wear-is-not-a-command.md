# Choosing what to wear is not a command

Everything else the player does reaches the simulation as a command, once a step. The uniform and the item to throw are set directly, between steps. Putting them in the command would make a recorded run complete, and we considered it. But they are chosen in the switcher, where time is slowed until steps are about a tenth of a second apart, so every choice would show up late under the player's thumb.
