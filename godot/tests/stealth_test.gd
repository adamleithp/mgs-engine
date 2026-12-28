extends TestCase


func _hidden(around: Concealment, uniform := Uniforms.Id.FIELDCOAT) -> float:
	return around.in_uniform(uniform)


func _around(lowness := 0.0, speed := 0.0, foliage := 0.0, shade := false) -> Concealment:
	var around := Concealment.new()
	around.lowness = lowness
	around.speed = speed
	around.still_for = 5.0
	around.foliage = foliage
	around.in_shade = shade
	return around


func test_rewards_lower_slower_grass_and_shade() -> void:
	check(_hidden(_around(1.0)) > _hidden(_around(0.0)), "crouched")
	check(_hidden(_around(2.0)) > _hidden(_around(1.0)), "prone")
	check(_hidden(_around(0.0, 1.0)) < _hidden(_around()), "moving")
	check(_hidden(_around(0.0, 5.0)) < _hidden(_around(0.0, 2.0)), "running")
	check(_hidden(_around(1.0, 0.0, 1.0)) > _hidden(_around(1.0)), "grass")
	check(_hidden(_around(0.0, 0.0, 0.0, true)) > _hidden(_around()), "shade")


func test_no_uniform_is_enough_on_its_own() -> void:
	check(_hidden(_around(), Uniforms.Id.STRAWGRASS) < 70.0, "standing")
	same(_hidden(_around(2.0, 0.0, 1.0), Uniforms.Id.STRAWGRASS), 100.0, "prone in grass")


func test_every_special_uniform_wins_somewhere() -> void:
	var winners: Dictionary[Uniforms.Id, bool] = {Uniforms.Id.FIELDCOAT: true}
	for surface: Surface.Kind in Surface.Kind.values():
		for shade: bool in [false, true]:
			var around := _around(0.0, 0.0, 0.0, shade)
			around.surface = surface
			var best := Uniforms.Id.FIELDCOAT
			for uniform: Uniforms.Id in Uniforms.Id.values():
				if _hidden(around, uniform) > _hidden(around, best):
					best = uniform
			winners[best] = true
	same(winners.size(), Uniforms.Id.size(), "winners")


func test_hiding_shortens_sight() -> void:
	for hidden in range(1, 101):
		check(Sight.distance(hidden) < Sight.distance(hidden - 1), "at %d" % hidden)


func test_changing_uniform_matches_its_preview() -> void:
	var sim := play(Field.new())
	hold(sim, sprint(), 0.7)
	for uniform: Uniforms.Id in Uniforms.Id.values():
		var promised := sim.camouflage.previews()[uniform]
		sim.camouflage.wear(uniform)
		sim.camouflage.reset()
		near(sim.camouflage.hidden, promised, 0.001, "uniform %d" % uniform)


func test_shade_comes_from_trees_and_roofs() -> void:
	var tree := Prop.new_of("tree", Vector2(5.0, 0.0))
	var sim := play(Field.new().with(tree), [block(20, 0, 4, 0.2, 4, 3)])
	check(_shade_at(sim, 0.8, 0.0) > 0.0, "tree")
	same(_shade_at(sim, 0.0, 9.0), 0.0, "open")
	check(_shade_at(sim, 17.5, 0.0) > 0.0, "roof")


func _shade_at(sim: Sim, x: float, z: float) -> float:
	sim.player.place(x, z, 0.0)
	hold(sim, go(), 0.1)
	return sim.camouflage.here.parts[Concealment.Part.SHADE]


func test_guard_spots_a_runner_but_not_someone_prone_in_grass() -> void:
	var open := play(Field.new().post(Vector2(0, 20), PI))
	hold(open, sprint(), 1.5)
	check(open.guards[0].state != Guard.State.PATROL, "runner")
	var grass := play(Field.new().overgrown().post(Vector2(0, 20), PI))
	grass.camouflage.wear(Uniforms.Id.STRAWGRASS)
	grass.player.set_stance(Stance.Kind.PRONE)
	hold(grass, go(), 10.0)
	same([grass.guards[0].state, grass.guards[0].notice], [Guard.State.PATROL, 0.0], "hidden")


func test_guard_cannot_see_through_walls_or_behind() -> void:
	var walled := play(Field.new().post(Vector2(0, 14), PI), [block(0, 7, 20, 3, 0.4)])
	hold(walled, go(), 5.0)
	same(walled.guards[0].notice, 0.0, "wall")
	var behind := play(Field.new().post(Vector2(0, 14), 0.0))
	hold(behind, go(), 5.0)
	same(behind.guards[0].notice, 0.0, "behind")


func test_guard_catches_and_the_level_restarts() -> void:
	var field := Field.new().post(Vector2(0, 9), PI)
	var sim := play(field)
	hold(sim, go(), 12.0)
	same(sim.phase, Sim.Phase.CAUGHT, "caught")
	sim.reset(field.spawn)
	same([sim.phase, sim.guards[0].state], [Sim.Phase.PLAYING, Guard.State.PATROL], "restarted")


func test_guard_loses_you_searches_and_rejoins_the_round() -> void:
	var sim := play(Field.new().post(Vector2(0, 18), PI), [block(6, 0, 0.4, 3, 12), block(12, -6, 12, 3, 0.4)])
	hold(sim, sprint(), 0.8)
	hold(sim, go(), 1.0)
	var seen: Dictionary[Guard.State, bool] = {}
	var watch := func() -> void: seen[sim.guards[0].state] = true
	hold(sim, sprint(BACK), 2.0, watch)
	sim.player.place(20.0, -30.0, 0.0)
	hold(sim, pressing(Command.Press.PRONE), 60.0, watch)
	check(seen.has(Guard.State.ALERT), "alert")
	check(seen.has(Guard.State.SEARCH), "search")
	same(sim.guards[0].state, Guard.State.PATROL, "back")
	near(Flat.distance(sim.guards[0].position, Vector3(0, 0, 18)), 0.0, 0.01, "at their post")


func test_a_guard_catches_up_with_a_moving_round() -> void:
	var walker := GuardPost.new()
	walker.name = "Walker"
	walker.move_to(Vector2(-10, 20))
	walker.stops = [
		Stop.from({x = -10, z = 20, arrives = 0, holds = 0}),
		Stop.from({x = 10, z = 20, arrives = 960, holds = 60}),
	]
	walker.ending = GuardPost.Ending.REPEAT
	walker.back_at = 1980
	var sim := play(Field.new().overgrown().with(walker))
	sim.camouflage.wear(Uniforms.Id.STRAWGRASS)
	hold(sim, pressing(Command.Press.PRONE), 2.0)
	sim.guards[0].hear(Disturbance.new(Vector3(0, 0, 28), 40.0, Disturbance.Source.OBJECT))
	hold(sim, go(), 40.0)
	same(sim.guards[0].state, Guard.State.PATROL, "back on the round")
	var pose := RoundPose.new()
	walker.round.sample(sim.tick, pose)
	same(sim.guards[0].position, pose.position, "exactly where the schedule says")


func test_starting_late_matches_the_schedule() -> void:
	var level := LevelStore.load_level("marrow_valley")
	var late := Checkpoint.new()
	late.x = 2.0
	late.z = 47.0
	late.tick = 3000
	var sim := Sim.new(level, late)
	var from_the_start := Sim.new(level, level.spawn)
	for i in 3000:
		from_the_start.step(Command.new())
	for guard in sim.guards:
		near(guard.position.distance_to(from_the_start.guards[guard.id].position), 0.0, 0.001, "guard %d" % guard.id)
