extends TestCase


func test_playing_never_changes_the_level() -> void:
	var level := LevelStore.load_level("marrow_valley")
	var before := _written(level)
	var sim := Sim.new(level, level.spawn)
	hold(sim, aim(PI), 0.5)
	hold(sim, facing(PI, 0.0, FORWARD), 4.0)
	hold(sim, pressing(Command.Press.INTERACT), 0.2)
	sim.reset(level.spawn)
	same(_written(level), before, "the level reads the same afterwards")


func test_the_ring_swells_towards_a_guard_who_is_after_you() -> void:
	var field := Field.new().post(Vector2(0.0, 6.0), PI)
	var sim := play(field)
	var trails: Array[Trail] = [Trail.new()]
	var ring := ThreatRing.new()
	trails[0].jump(sim.guards[0].position, PI)
	for i in 60:
		ring.update(true, sim.player.position, sim.guards, trails, LevelClock.TICK)
	var calm := ring.stirs[0]
	near(calm.y, 1.0, 0.01, "points at the guard")
	near(calm.w, 0.0, 0.01, "calm guards make no waves")
	hold(sim, go(), 3.0)
	for i in 60:
		ring.update(true, sim.player.position, sim.guards, trails, LevelClock.TICK)
	same(sim.guards[0].state, Guard.State.ALERT, "he has seen you")
	check(ring.stirs[0].z > calm.z and ring.stirs[0].w > 0.5, "the ring swells and makes waves")
	near(ring.tones[0].r, ThreatRing.HUNTING.r, 0.05, "and turns red")
	ring.free()


func test_movement_between_ticks_is_smooth_and_jumps_are_not() -> void:
	var trail := Trail.new()
	trail.jump(Vector3.ZERO, 3.0)
	trail.note(Vector3(0.1, 0.0, 0.0), -3.0, 0.0, 0.95)
	trail.sample(0.5)
	near(trail.position.x, 0.05, 1e-4, "halfway along")
	near(absf(trail.facing), PI, 0.01, "turns the short way")
	near(trail.gait, 0.975, 1e-4, "strides the short way")
	trail.note(Vector3(20.0, 0.0, 0.0), 0.0, 0.0, 0.0)
	trail.sample(0.5)
	near(trail.position.x, 20.0, 1e-4, "never glides across the map")


func _written(level: Level) -> String:
	var all: Array[Dictionary] = []
	for placed in level.everything():
		all.append(placed.write())
	return JSON.stringify(all)
