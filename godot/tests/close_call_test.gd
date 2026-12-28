extends TestCase


func _watched(distance: float, walls: Array[AABB] = [], field := Field.new()) -> Sim:
	return play(field.post(Vector2(0.0, distance), PI), walls)


func _until_double_take(sim: Sim) -> void:
	for i in 1200:
		if sim.close_call():
			break
		sim.step(go())
	check(sim.close_call() == sim.guards[0], "a guard looks twice")


func _heard(sim: Sim, how: Command, seconds: float) -> Dictionary[SimEvent.Type, bool]:
	var types: Dictionary[SimEvent.Type, bool] = {}
	hold(sim, how, seconds, func() -> void:
		for event in sim.events.list:
			types[event.type] = true)
	return types


func test_doing_nothing_ends_in_an_alarm() -> void:
	var sim := _watched(16.0)
	_until_double_take(sim)
	same(sim.times_spotted, 0, "not spotted yet")
	var heard := _heard(sim, go(), GuardTuning.DOUBLE_TAKE + 0.1)
	check(heard.has(SimEvent.Type.ALERT), "alarm")
	same([sim.guards[0].state, sim.times_spotted], [Guard.State.ALERT, 1], "spotted")
	check(sim.close_call() == null, "the moment has passed")


func test_diving_behind_a_wall_slips_away() -> void:
	var sim := _watched(14.0, [block(4.5, 2.0, 5.0, 1.2, 0.5)])
	_until_double_take(sim)
	var heard := _heard(sim, pressing(Command.Press.ACTION, LEFT), GuardTuning.DOUBLE_TAKE + 0.2)
	check(heard.has(SimEvent.Type.DIVE) and heard.has(SimEvent.Type.SLIPPED), "dives and slips away")
	check(not heard.has(SimEvent.Type.ALERT), "no alarm")
	same([sim.guards[0].state, sim.times_spotted], [Guard.State.CURIOUS, 0], "they come to look")


func test_a_second_chance_is_not_given_until_they_calm_down() -> void:
	var sim := _watched(12.0, [block(4.5, 2.0, 5.0, 1.2, 0.5)])
	_until_double_take(sim)
	hold(sim, pressing(Command.Press.ACTION, LEFT), 1.5)
	same(sim.guards[0].state, Guard.State.CURIOUS, "slipped")
	sim.player.place(0.0, 0.0, 0.0)
	var heard := _heard(sim, go(), 3.0)
	check(not heard.has(SimEvent.Type.DOUBLE_TAKE), "no second look")
	check(heard.has(SimEvent.Type.ALERT), "straight to the alarm")


func test_a_standing_dive_goes_the_way_you_push() -> void:
	var sim := play(Field.new())
	hold(sim, pressing(Command.Press.ACTION, RIGHT), 1.2)
	same(sim.player.stance, Stance.Kind.PRONE, "lands lying down")
	check(sim.player.position.x < -2.5 and absf(sim.player.position.z) < 0.3, "to the right: %s" % sim.player.position)
