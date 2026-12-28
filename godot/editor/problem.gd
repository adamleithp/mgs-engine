class_name Problem
extends RefCounted

const SLOWEST := 0.35
const FASTEST := 4.6

var text: String
var guard: GuardPost
var stop: int
var tick: int


static func all_in(level: Level) -> Array[Problem]:
	var found: Array[Problem] = []
	for guard in level.guards:
		for i in guard.stops.size():
			var at := guard.stops[i].at
			if not level.nav.walkable(at.x, at.y):
				found.append(_make(guard, i, "stop %d is inside something or off the map" % (i + 1)))
		for i in guard.round.legs.size():
			var leg := guard.round.legs[i]
			var to := i + 1 if i + 1 < guard.stops.size() else 0
			if not leg.reachable:
				found.append(_make(guard, i, "no way to walk from stop %d to stop %d" % [i + 1, to + 1]))
			elif leg.pace > FASTEST:
				found.append(_make(guard, i, "must move at %.1f m/s from stop %d to stop %d" % [leg.pace, i + 1, to + 1]))
			elif leg.length > 1.0 and leg.pace < SLOWEST:
				found.append(_make(guard, i, "creeps at %.2f m/s from stop %d to stop %d" % [leg.pace, i + 1, to + 1]))
		if guard.round.first_tick() > level.length:
			found.append(_make(guard, 0, "arrives after the level's timeline ends"))
	return found


static func _make(post: GuardPost, at_stop: int, what: String) -> Problem:
	var problem := Problem.new()
	problem.guard = post
	problem.stop = at_stop
	problem.tick = post.stops[at_stop].leaves
	problem.text = "%s: %s" % [post.name, what]
	return problem
