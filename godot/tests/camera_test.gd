extends TestCase

const TURN := TAU / 240.0
const SAMPLES := 480


func test_floats_freely_round_someone_behind_a_low_wall() -> void:
	var pan := Pan.new(self, 1.0)
	pan.go_round()
	same(pan.sim.player.mode(), Activity.Mode.COVER, "leans on the wall")
	same(pan.times_inside, 0, "never enters the wall")
	check(pan.nearest > 2.0, "keeps its distance, came within %.2f" % pan.nearest)
	check(pan.biggest_jump < 0.13, "never snaps, jumped %.3f" % pan.biggest_jump)


func test_glides_along_a_tall_wall() -> void:
	var pan := Pan.new(self, 2.5)
	pan.go_round()
	same(pan.sim.player.mode(), Activity.Mode.COVER, "leans on the wall")
	same(pan.times_inside, 0, "never enters the wall")
	check(pan.times_close < SAMPLES * 0.12, "keeps the body in view, too close %d times" % pan.times_close)
	check(pan.biggest_jump < 0.2, "never snaps, jumped %.3f" % pan.biggest_jump)


func test_slides_out_past_the_end_of_a_wall() -> void:
	for height: float in [1.0, 2.5]:
		for way: float in [1.0, -1.0]:
			var pan := Pan.new(self, height, way)
			pan.rig.yaw = 0.0
			for i in 90:
				pan.draw()
			check(pan.rig.position.x * -way > 4.3, "sees past the edge of a %.1f m wall, at %.2f" % [height, pan.rig.position.x])


class Pan:
	var sim: Sim
	var rig := CameraRig.new()
	var nearest := INF
	var times_close := 0
	var biggest_jump := 0.0
	var times_inside := 0

	func _init(test: TestCase, wall_height: float, slide := 0.0) -> void:
		sim = test.play(Field.new(), [test.block(0.0, 2.0, 8.0, wall_height, 0.4)])
		rig.face(0.0)
		test.hold(sim, test.go(FORWARD), 1.5, draw)
		if slide != 0.0:
			test.hold(sim, test.go(Vector2(slide, 0.0)), 7.0, draw)
		test.hold(sim, test.go(), 1.5, draw)

	func _notification(what: int) -> void:
		if what == NOTIFICATION_PREDELETE:
			rig.free()

	func draw() -> void:
		rig.follow(sim.player, sim.player.position, LevelClock.TICK)

	func go_round() -> void:
		var last := rig.position
		for i in SAMPLES:
			rig.look(Vector2(-TURN, 0.0))
			draw()
			var away := Flat.distance(rig.position, sim.player.position)
			nearest = minf(nearest, away)
			biggest_jump = maxf(biggest_jump, rig.position.distance_to(last))
			if away < 0.7:
				times_close += 1
			if not sim.physics.sphere_clear(rig.position, 0.12):
				times_inside += 1
			last = rig.position
