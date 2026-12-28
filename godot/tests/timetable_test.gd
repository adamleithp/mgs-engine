extends TestCase

var _level: Level
var _guard: GuardPost


func _init() -> void:
	_guard = Timetable.begin("", "Guard", Vector2(-8.0, 0.0), 60)
	_level = Field.new().with(_guard).open()
	_guard.ending = GuardPost.Ending.REPEAT
	for at: Vector2 in [Vector2(8.0, 0.0), Vector2(8.0, 10.0)]:
		Timetable.append_stop(_level.nav, _guard, at, Timetable.STROLL)


func _in_order() -> void:
	var last := -1
	for stop in _guard.stops:
		check(stop.arrives > last and stop.holds >= 0, "stop at %d follows %d" % [stop.arrives, last])
		last = stop.leaves
	if _guard.ending == GuardPost.Ending.REPEAT:
		check(_guard.back_at > last, "back at %d after %d" % [_guard.back_at, last])


func test_walks_take_as_long_as_their_pace_needs() -> void:
	_guard.plan(_level)
	near(_guard.round.legs[0].pace, Timetable.STROLL, 0.02, "pace of the first walk")
	Timetable.pace_leg(_level.nav, _guard, 0, Timetable.RUN)
	_guard.plan(_level)
	near(_guard.round.legs[0].pace, Timetable.RUN, 0.1, "pace after asking for a run")
	_in_order()


func test_moving_a_stop_in_time_stays_between_its_neighbours() -> void:
	for tick: int in [-500, 100000]:
		Timetable.arrive(_guard, 1, tick, false)
		_in_order()


func test_pushing_a_stop_carries_the_rest_along() -> void:
	var gap := _guard.stops[2].arrives - _guard.stops[1].leaves
	var back := _guard.back_at - _guard.stops[2].leaves
	Timetable.arrive(_guard, 1, _guard.stops[1].arrives + 300, true)
	same(_guard.stops[2].arrives - _guard.stops[1].leaves, gap, "gap to the next stop")
	same(_guard.back_at - _guard.stops[2].leaves, back, "walk home")
	_in_order()


func test_changing_the_wait_keeps_the_arrival() -> void:
	var arrives := _guard.stops[1].arrives
	Timetable.leave(_guard, 1, arrives + 600, true)
	same(_guard.stops[1].arrives, arrives, "arrival")
	same(_guard.stops[1].holds, 600, "wait")
	Timetable.start_hold(_guard, 1, arrives + 100)
	same(_guard.stops[1].leaves, arrives + 600, "leaving")
	_in_order()


func test_placing_a_guard_at_a_moment_puts_them_there() -> void:
	var pose := RoundPose.new()
	for tick: int in [10, 90, 500, 5000]:
		Timetable.pass_through(_level.nav, _guard, Vector2(0.0, 5.0), tick)
		var index := Timetable.stop_covering(_guard, tick)
		_guard.plan(_level)
		_guard.round.sample(tick, pose)
		near(Vector2(pose.position.x, pose.position.z).distance_to(Vector2(0.0, 5.0)), 0.0, 0.01, "distance at %d" % tick)
		check(_guard.stops[index].arrives <= tick and _guard.stops[index].leaves >= tick, "stop %d covers %d" % [index, tick])
		_in_order()
