extends TestCase

var _ahead := RoundPose.new()
var _pose := RoundPose.new()


func _patrol(ending := GuardPost.Ending.REPEAT) -> GuardPost:
	var field := Field.new()
	var guard := Timetable.begin("", "Guard", Vector2(-8.0, 0.0), 120)
	guard.ending = ending
	var level := field.with(guard).open()
	for at: Vector2 in [Vector2(8.0, 0.0), Vector2(8.0, 10.0)]:
		Timetable.append_stop(level.nav, guard, at, Timetable.STROLL)
	guard.plan(level)
	return guard


func test_a_guard_stands_at_each_stop_when_it_says_so() -> void:
	var guard := _patrol()
	for stop in guard.stops:
		for tick: int in [stop.arrives, stop.leaves]:
			guard.round.sample(tick, _pose)
			near(Vector2(_pose.position.x, _pose.position.z).distance_to(stop.at), 0.0, 0.01, "distance from the stop at %d" % tick)


func test_scrubbing_backwards_shows_what_playing_forwards_showed() -> void:
	var guard := _patrol()
	var seen: Array[Vector4] = []
	for tick in 4000:
		guard.round.sample(tick, _pose)
		seen.append(Vector4(_pose.position.x, _pose.position.z, _pose.facing, _pose.look))
	for tick in range(3999, -1, -1):
		guard.round.sample(tick, _pose)
		if seen[tick] != Vector4(_pose.position.x, _pose.position.z, _pose.facing, _pose.look):
			failures.append("tick %d differs" % tick)
			return


func test_nobody_jumps_or_snaps_round() -> void:
	var guard := _patrol()
	for tick in range(120, 4000):
		guard.round.sample(tick, _pose)
		guard.round.sample(tick + 1, _ahead)
		var step := _pose.position.distance_to(_ahead.position)
		var turn := absf(angle_difference(_pose.facing, _ahead.facing))
		if step > Timetable.STROLL * 1.05 * LevelClock.TICK or turn > Round.TURN * 1.01:
			failures.append("tick %d moves %.3f m and turns %.3f" % [tick, step, turn])
			return


func test_a_round_repeats_exactly() -> void:
	var guard := _patrol()
	for tick in range(120, 120 + guard.round.lap_ticks, 11):
		guard.round.sample(tick, _pose)
		guard.round.sample(tick + guard.round.lap_ticks, _ahead)
		near(_pose.position.distance_to(_ahead.position), 0.0, 0.001, "one lap on from %d" % tick)
	same(_ahead.lap, 1, "the lap")


func test_guards_come_and_go_with_their_schedule() -> void:
	var guard := _patrol(GuardPost.Ending.LEAVE)
	guard.round.sample(119, _pose)
	check(not _pose.on_duty, "not there before arriving")
	guard.round.sample(120, _pose)
	check(_pose.on_duty, "there on arriving")
	guard.round.sample(guard.stops[-1].leaves, _pose)
	check(not _pose.on_duty, "gone after the last stop")


func test_walks_go_round_what_stands_in_the_way() -> void:
	var field := Field.new()
	field.with(Prop.new_of("container", Vector2(0.0, 0.0)))
	var guard := Timetable.begin("", "Guard", Vector2(-10.0, 0.0), 0)
	var level := field.with(guard).open()
	Timetable.append_stop(level.nav, guard, Vector2(10.0, 0.0), Timetable.STROLL)
	guard.plan(level)
	check(guard.round.legs[0].length > 20.1, "the walk should bend round the container")
	for tick in guard.stops[1].arrives:
		guard.round.sample(tick, _pose)
		if level.props[0].covers(_pose.position.x, _pose.position.z, 0.0):
			failures.append("walks through the container at %d" % tick)
			return


func test_feet_keep_step_through_every_tick() -> void:
	var guard := _patrol()
	var most := Timetable.STROLL * 1.05 * LevelClock.TICK / Stance.stride_length(0.0, Timetable.STROLL)
	for tick in range(120, 120 + guard.round.lap_ticks * 2):
		guard.round.sample(tick, _pose)
		guard.round.sample(tick + 1, _ahead)
		var gone := _ahead.strides - _pose.strides
		if gone < -0.00001 or gone > most:
			failures.append("tick %d takes %.4f strides" % [tick, gone])
			return


func test_a_walk_takes_as_long_as_the_editor_promised() -> void:
	var guard := _patrol(GuardPost.Ending.STAY)
	var level := Field.new().open()
	var promised := Timetable.next_leg(level.nav, guard, Vector2(-9.0, 3.0), Timetable.BRISK)
	Timetable.append_stop(level.nav, guard, Vector2(-9.0, 3.0), Timetable.BRISK)
	same(guard.stops[-1].arrives, promised.ends, "arrival")
	near(promised.pace, Timetable.BRISK, 0.05, "pace")
