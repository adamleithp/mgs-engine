extends TestCase

const LONGEST := LevelClock.TICKS_PER_MINUTE * 9
const QUIET_WAY: Array[Vector2] = [
	Vector2(-14.0, 21.0), Vector2(-14.0, 9.0), Vector2(-24.0, -6.0), Vector2(-23.0, -37.3),
	Vector2(-17.6, -37.3), Vector2(-17.0, -49.5), Vector2(-6.0, -51.0),
]
const CRAWLS: Array[int] = [4, 7]
const WAITS_AT := 6
const CLEAR := 15.0
const WARY_WITHIN := 13.0
const FROZEN_WITHIN := 7.0

var _level := LevelStore.load_level("marrow_valley")


func test_a_careful_player_crosses_unseen() -> void:
	var way := QUIET_WAY.duplicate()
	way.append(_level.goal)
	var sim := _cross(way, true)
	same([sim.phase, sim.times_spotted], [Sim.Phase.REACHED, 0], "after %.0f s at %s" % [sim.tick * LevelClock.TICK, sim.player.position])


func test_running_straight_at_it_gets_you_spotted() -> void:
	check(_cross([_level.goal], false).times_spotted > 0, "spotted")


func _cross(way: Array[Vector2], careful: bool) -> Sim:
	var sim := Sim.new(_level, _level.spawn)
	var player := sim.player
	var leg := 0
	var path := PackedVector2Array()
	var next := 0
	var waiting := careful
	for t in LONGEST:
		if sim.phase != Sim.Phase.PLAYING or leg >= way.size():
			break
		var at := Vector2(player.position.x, player.position.z)
		if at.distance_to(way[leg]) < 1.2 and leg + 1 < way.size():
			leg += 1
			path.clear()
		var crawls := careful and CRAWLS.has(leg)
		if next >= path.size() or t % 240 == 0:
			path = PackedVector2Array([way[leg]]) if crawls else _level.nav.path(at, way[leg])
			next = 0
		while next + 1 < path.size() and at.distance_to(path[next]) < 0.6:
			next += 1
		var to := path[next] if next < path.size() else way[leg]
		var command := go()
		command.yaw = Heading.between(at, to)
		command.sprint = not careful
		var frozen := false
		if careful:
			var nearest := INF
			var worry := 0.0
			for guard in sim.guards:
				var away := Flat.distance(guard.position, player.position)
				nearest = minf(nearest, away)
				if away < CLEAR * 2.0:
					worry = maxf(worry, guard.notice)
			if leg == WAITS_AT and nearest > CLEAR:
				waiting = false
			frozen = (leg == WAITS_AT and waiting) or worry > 0.03 or (nearest < FROZEN_WITHIN and not crawls)
			var wanted := Stance.Kind.PRONE if crawls or worry > 0.05 or nearest < WARY_WITHIN else Stance.Kind.CROUCH
			if t % 20 == 0 and player.stance != wanted:
				command.pressed = Command.Press.PRONE if wanted == Stance.Kind.PRONE else Command.Press.CROUCH
			if t % 10 == 0:
				sim.camouflage.wear(_best_uniform(sim))
		command.move = Vector2.ZERO if frozen else FORWARD
		sim.step(command)
	return sim


func _best_uniform(sim: Sim) -> Uniforms.Id:
	var values := sim.camouflage.previews()
	var best := Uniforms.Id.FIELDCOAT
	for id: Uniforms.Id in Uniforms.Id.values():
		if values[id] > values[best]:
			best = id
	return best
