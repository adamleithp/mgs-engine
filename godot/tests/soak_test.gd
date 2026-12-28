extends TestCase

const TICKS := LevelClock.TICKS_PER_MINUTE
const MOVES_ON_AFTER := 300
const FURTHEST_FROM_PROP := 3.0
const STUCK_FOR := 30
const MOST_STEP := 0.3

var _level := LevelStore.load_level("marrow_valley")


func test_the_valley_survives_random_play() -> void:
	var modes: Dictionary[Activity.Mode, bool] = {}
	for seed_value: int in [1, 2, 3, 4, 5, 6]:
		_play_at_random(seed_value, modes)
	for mode: Activity.Mode in Activity.Mode.values():
		check(modes.has(mode), "some run should use mode %s" % Activity.Mode.find_key(mode))


func test_the_same_commands_play_the_same_run() -> void:
	var commands: Array[Command] = []
	var masher := Masher.new(77)
	for i in TICKS:
		commands.append(masher.next())
	same(_what_happens(commands), _what_happens(commands), "second time")


func _what_happens(commands: Array[Command]) -> PackedStringArray:
	var sim := Sim.new(_level, _level.spawn)
	var told := PackedStringArray()
	for command in commands:
		sim.step(command)
		for event in sim.events.list:
			told.append("%d %s %d %s" % [sim.tick, SimEvent.Type.find_key(event.type), event.who, event.position])
	told.append("%s %s %s" % [sim.player.position, sim.player.facing, sim.camouflage.hidden])
	for guard in sim.guards:
		told.append("%s %s %s" % [guard.position, guard.facing, guard.notice])
	return told


func _play_at_random(seed_value: int, modes: Dictionary[Activity.Mode, bool]) -> void:
	var sim := Sim.new(_level, _level.spawn)
	var player := sim.player
	var masher := Masher.new(seed_value)
	var random := RandomNumberGenerator.new()
	random.seed = seed_value
	var before := player.position
	var stuck := 0
	for i in TICKS:
		if i % MOVES_ON_AFTER == 0 or sim.phase != Sim.Phase.PLAYING:
			_start_somewhere(sim, random)
			before = player.position
		sim.step(masher.next())
		modes[player.mode()] = true
		var at := player.position
		var where := "seed %d, tick %d, %s at %s" % [seed_value, i, Activity.Mode.find_key(player.mode()), at]
		check(at.is_finite() and player.velocity.is_finite(), "not a number: " + where)
		check(at.y > _level.height(at.x, at.z) - 0.35, "under the ground: " + where)
		check(maxf(absf(at.x), absf(at.z)) < _level.half_size, "off the map: " + where)
		check(Flat.distance(at, before) < MOST_STEP, "jumped: " + where)
		check(sim.camouflage.hidden >= 0.0 and sim.camouflage.hidden <= 100.0, "hidden out of range: " + where)
		var free := player.traverse() != null or sim.physics.sphere_clear(at + Vector3.UP * 0.36, PlayerTuning.RADIUS - 0.14)
		stuck = 0 if free else stuck + 1
		check(stuck != STUCK_FOR, "stuck inside something: " + where)
		for item in sim.throwing.lying:
			check(item.position.y > _level.height(item.position.x, item.position.z) - 0.3, "an item sank: %s" % item.position)
		if not failures.is_empty():
			return
		before = at


func _start_somewhere(sim: Sim, random: RandomNumberGenerator) -> void:
	var start := Checkpoint.new()
	start.carrying = {"rock": 5, "bottle": 3}
	start.tick = random.randi_range(0, _level.length)
	for attempt in 50:
		var near := _level.props[random.randi_range(0, _level.props.size() - 1)]
		var away := Vector2.from_angle(random.randf() * TAU) * random.randf_range(0.6, FURTHEST_FROM_PROP)
		start.move_to(Vector2(near.x, near.z) + away)
		if _level.nav.walkable(start.x, start.z):
			sim.reset(start)
			if sim.player.fits(Stance.Kind.STAND, sim.player.position + Vector3.UP * 0.03):
				return
