extends TestCase

const FAR := 40.0


func _high() -> Array[AABB]:
	return [block(0, 2, 6, 2.5, 0.4)]


func _low() -> Array[AABB]:
	return [block(0, 2, 6, 1, 0.4)]


func _loaded() -> Field:
	return Field.new().carry({"rock": 5})


func test_presses_slides_and_leaves() -> void:
	var sim := play(Field.new(), _high())
	hold(sim, go(FORWARD), 1.2)
	same(sim.player.mode(), Activity.Mode.COVER, "pressed")
	hold(sim, go(RIGHT), 1.0)
	same(sim.player.mode(), Activity.Mode.COVER, "sliding")
	check(sim.player.position.x < -0.8, "slid %.2f" % sim.player.position.x)
	hold(sim, go(BACK), 0.3)
	same(sim.player.mode(), Activity.Mode.GROUND, "left")


func test_ducks_behind_a_low_wall() -> void:
	var sim := play(Field.new(), _low())
	hold(sim, go(FORWARD), 1.5)
	same([sim.player.mode(), sim.player.stance], [Activity.Mode.COVER, Stance.Kind.CROUCH], "low")


func test_holding_on_stays_at_the_edge_looking_round() -> void:
	for wall: Array[AABB] in [_high(), _low()]:
		for way: float in [1.0, -1.0]:
			var sim := play(Field.new(), wall)
			hold(sim, go(FORWARD), 1.3)
			hold(sim, go(RIGHT * way), 6.0)
			same(sim.player.mode(), Activity.Mode.COVER, "stays")
			same(signf(sim.player.cover().edge_direction().x), -way, "looks out")
			hold(sim, go(), 2.0)
			check(sim.player.cover().edge != 0.0, "still looking after letting go")
			check(absf(sim.player.position.x) < 3.0, "behind the wall")
			hold(sim, go(LEFT * way), 0.6)
			same(sim.player.cover().edge, 0.0, "moving back")


func test_letting_go_and_pushing_again_steps_out() -> void:
	var sim := play(Field.new(), _high())
	hold(sim, go(FORWARD), 1.3)
	hold(sim, go(RIGHT), 6.0)
	hold(sim, go(), 0.3)
	hold(sim, go(RIGHT), 1.0)
	same(sim.player.mode(), Activity.Mode.GROUND, "out")
	check(sim.player.position.x < -3.0, "past the wall")


func test_throwing_over_a_low_wall_stays_put() -> void:
	var sim := play(_loaded(), _low())
	hold(sim, go(FORWARD), 1.5)
	var thrown := Throw.new(self, sim, 0.0)
	same(thrown.modes, {Activity.Mode.COVER: true}, "modes")
	near(thrown.furthest, 0.0, 0.1, "wandered")
	near(thrown.lowest, 0.6, 0.05, "rises")
	near(sim.player.lowness, 1.0, 0.01, "ducks again")
	check(thrown.landed.z > 8.0, "clears it, z %.2f" % thrown.landed.z)


func test_throwing_round_a_corner_steps_out_and_back() -> void:
	for way: float in [1.0, -1.0]:
		var sim := play(_loaded(), _high())
		hold(sim, go(FORWARD), 1.3)
		hold(sim, go(RIGHT * way), 6.0)
		var from := sim.player.position
		var thrown := Throw.new(self, sim, 0.0)
		same(thrown.modes, {Activity.Mode.COVER: true}, "modes")
		check(thrown.furthest > 0.4, "steps out %.2f" % thrown.furthest)
		check(thrown.landed.z > 8.0, "past the wall, z %.2f" % thrown.landed.z)
		near(thrown.landed.distance_to(thrown.mark), 0.0, 0.15, "lands on the mark")
		near(Flat.distance(sim.player.position, from), 0.0, 0.1, "steps back")
		check(sim.player.cover().edge != 0.0, "still at the edge")


func test_half_a_pace_back_lobs_over_a_high_wall() -> void:
	var sim := play(_loaded(), _high())
	hold(sim, go(FORWARD), 1.3)
	var from := sim.player.position
	var thrown := Throw.new(self, sim, -0.75)
	check(thrown.landed.z > 3.0, "over it, z %.2f" % thrown.landed.z)
	near(Flat.distance(sim.player.position, from), 0.0, 0.1, "back at the wall")


func test_cancelling_goes_back_to_the_wall() -> void:
	var sim := play(_loaded(), _high())
	hold(sim, go(FORWARD), 1.3)
	hold(sim, go(RIGHT), 6.0)
	var from := sim.player.position
	hold(sim, aim(), 0.8)
	var cancel := aim()
	cancel.pressed = Command.Press.CANCEL
	hold(sim, cancel, 1.2)
	same(sim.throwing.carried[Items.Kind.ROCK], 5, "kept")
	check(sim.player.cover() != null and sim.player.cover().pressed(), "pressed again")
	near(Flat.distance(sim.player.position, from), 0.0, 0.1, "same spot")


class Throw:
	extends RefCounted

	var modes: Dictionary[Activity.Mode, bool] = {}
	var furthest := 0.0
	var lowest := FAR
	var mark: Vector3
	var landed := Vector3.INF
	var _sim: Sim
	var _from: Vector3

	func _init(test: TestCase, sim: Sim, pitch: float) -> void:
		_sim = sim
		_from = sim.player.position
		test.hold(sim, test.aim(0.0, pitch), 1.0, _watch)
		mark = sim.throwing.predict(0.0, pitch, LevelClock.TICK).mark()
		test.hold(sim, test.facing(0.0, pitch), 4.0, _watch)

	func _watch() -> void:
		modes[_sim.player.mode()] = true
		furthest = maxf(furthest, Flat.distance(_sim.player.position, _from))
		lowest = minf(lowest, _sim.player.lowness)
		for event in _sim.events.list:
			if event.type == SimEvent.Type.IMPACT and landed == Vector3.INF:
				landed = event.position
