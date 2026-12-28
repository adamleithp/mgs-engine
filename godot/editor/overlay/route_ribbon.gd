class_name RouteRibbon
extends Ribbon

const STEP := 0.6
const TOO_SLOW := Color("8fa3ad")
const HURRIED := Color("f5b53f")
const IMPOSSIBLE := Color("ff4b33")


func _init() -> void:
	super(2.4)


func trace(level: Level, guard: GuardPost, colour: Color) -> void:
	start()
	var along := 0.0
	for leg in guard.round.legs:
		var steps := maxi(1, ceili(leg.length / STEP))
		var from := level.standing_at(leg.point_at(0.0))
		var paint := pace_colour(leg, colour)
		for step in range(1, steps + 1):
			var to := level.standing_at(leg.point_at(leg.length * step / steps))
			segment(from, to, along, paint)
			along += from.distance_to(to)
			from = to
	finish()


static func pace_colour(leg: Leg, usual: Color) -> Color:
	if not leg.reachable or leg.pace > Problem.FASTEST:
		return IMPOSSIBLE
	if leg.pace > Timetable.BRISK * 1.1:
		return HURRIED
	return TOO_SLOW if leg.pace < Problem.SLOWEST and leg.length > 1.0 else usual
