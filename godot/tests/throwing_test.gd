extends TestCase

const ALL: Dictionary[String, int] = {"rock": 5, "brick": 5, "bottle": 5, "tin": 5}


func _carrying(rocks: int) -> Field:
	return Field.new().carry({"rock": rocks})


func test_lands_where_the_arc_said() -> void:
	var level := LevelStore.load_level("marrow_valley")
	level.guards.clear()
	var start := Checkpoint.new()
	start.carrying = ALL
	var sim := Sim.new(level, start)
	var checked := 0
	for stance: Stance.Kind in Stance.Kind.values():
		for kind: Items.Kind in Items.Kind.values():
			for from: Vector4 in [Vector4(2, 47, 3, 0), Vector4(0, 12, 2, -0.5), Vector4(1, -24, 3.1, 0.3), Vector4(-22, -30, 1.5, -0.7)]:
				sim.reset(start)
				sim.player.place(from.x, from.y, from.z)
				sim.player.set_stance(stance)
				sim.throwing.select(kind)
				hold(sim, aim(from.z, from.w), 1.4)
				var arc := sim.throwing.predict(from.z, from.w, LevelClock.TICK)
				var landed := _first_impact(sim, facing(from.z, from.w))
				if not arc.lands or landed == Vector3.INF:
					continue
				near(landed.distance_to(arc.mark()), 0.0, 0.05, "stance %d item %d from %s" % [stance, kind, from])
				checked += 1
	check(checked > 40, "checked %d" % checked)


func _first_impact(sim: Sim, command: Command) -> Vector3:
	var found: Array[Vector3] = [Vector3.INF]
	hold(sim, command, 5.0, func() -> void:
		for event in sim.events.list:
			if event.type == SimEvent.Type.IMPACT and found[0] == Vector3.INF:
				found[0] = event.position)
	return found[0]


func test_throws_on_release_and_a_quick_click_still_throws() -> void:
	var sim := play(_carrying(3))
	hold(sim, aim(), 1.0)
	same(sim.throwing.carried[0], 3, "holding")
	hold(sim, go(), 0.4)
	same([sim.throwing.carried[0], sim.throwing.flying.size()], [2, 1], "thrown")
	hold(sim, aim(), 0.03)
	hold(sim, go(), 0.5)
	same(sim.throwing.carried[0], 1, "clicked")


func test_every_press_backs_out_and_does_nothing_else() -> void:
	for press: Command.Press in Command.Press.values():
		var sim := play(_carrying(3))
		hold(sim, aim(), 0.6)
		var both := aim()
		both.pressed = press
		hold(sim, both, 1.0)
		same([sim.throwing.aiming(), sim.throwing.carried[0], sim.player.stance], [false, 3, Stance.Kind.STAND], "press %d" % press)
		hold(sim, go(), 0.5)
		hold(sim, aim(), 0.5)
		check(sim.throwing.aiming(), "aims again after %d" % press)


func test_says_so_when_empty_handed() -> void:
	var sim := play(Field.new())
	var said: Array[int] = [0]
	hold(sim, aim(), 1.0, func() -> void:
		for event in sim.events.list:
			said[0] += int(event.type == SimEvent.Type.EMPTY))
	same([said[0], sim.throwing.aiming()], [1, false], "once")


func test_picks_up_to_the_limit() -> void:
	var field := Field.new()
	for i in 7:
		field.with(Pickup.new_of("brick", Vector2(0.3 + i * 0.05, 0.5)))
	var sim := play(field)
	for i in 7:
		hold(sim, pressing(Command.Press.INTERACT), 0.1)
	same([sim.throwing.carried[1], sim.throwing.lying.size(), sim.throwing.selected], [Items.CARRY_LIMIT, 2, Items.Kind.BRICK], "taken")
	hold(sim, aim(0.0, 0.5), 0.5)
	hold(sim, facing(0.0, 0.5), 5.0)
	same([sim.throwing.carried[1], sim.throwing.lying.size()], [Items.CARRY_LIMIT - 1, 3], "thrown and lying")


func test_cannot_reach_through_a_wall() -> void:
	var sim := play(Field.new().with(Pickup.new_of("rock", Vector2(0, 1))), [block(0, 0.6, 6, 3, 0.2)])
	check(sim.throwing.nearest() == null, "out of reach")


func test_a_noise_draws_a_guard_who_then_goes_back() -> void:
	var sim := play(Field.new().carry({"brick": 1}).post(Vector2(14, 18), 0.0), [block(8, 8, 26, 1.1, 0.4)])
	sim.player.set_stance(Stance.Kind.PRONE)
	hold(sim, aim(), 1.2)
	var mark := sim.throwing.predict(0.0, 0.0, LevelClock.TICK).mark()
	hold(sim, go(), 1.6)
	same(sim.guards[0].state, Guard.State.CURIOUS, "heard it")
	hold(sim, go(), 14.0)
	check(Flat.distance(sim.guards[0].position, mark) < 3.5, "went to look")
	hold(sim, go(), 30.0)
	same([sim.guards[0].state, sim.times_spotted], [Guard.State.PATROL, 0], "went back")


func test_a_direct_hit_makes_them_look_for_the_thrower() -> void:
	var sim := play(Field.new().overgrown().carry({"rock": 5}).post(Vector2(0, 9), 0.0))
	sim.camouflage.wear(Uniforms.Id.STRAWGRASS)
	var struck: Array[bool] = [false]
	for step in 40:
		sim.reset(_at(0.24))
		hold(sim, aim(0.0, -0.1 + step * 0.015), 0.6)
		hold(sim, facing(0.0, -0.1 + step * 0.015), 1.5, func() -> void:
			for event in sim.events.list:
				struck[0] = struck[0] or event.type == SimEvent.Type.STRUCK)
		if struck[0]:
			break
	check(struck[0], "some pitch hits")
	check(sim.guards[0].state != Guard.State.PATROL, "reacts")
	check(Flat.distance(sim.guards[0].last_known, sim.player.position) < 1.0, "knows where from")


func _at(x: float) -> Checkpoint:
	var start := Checkpoint.new()
	start.x = x
	start.carrying = {"rock": 5}
	return start
