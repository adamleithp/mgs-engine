class_name Timetable

const STROLL := 1.25
const BRISK := 2.1
const RUN := 4.5
const SHORTEST_LEG := 1
const NEW_HOLD := LevelClock.TICKS_PER_SECOND * 2


static func copy(post: GuardPost) -> GuardPost:
	var twin := GuardPost.new()
	twin.read(post.write())
	return twin


static func begin(id: String, name: String, at: Vector2, tick: int) -> GuardPost:
	var post := GuardPost.new()
	post.id = id
	post.name = name
	post.stops = [_stop(at, tick, NEW_HOLD)]
	post.move_to(at)
	return post


static func ticks_between(nav: NavMap, from: Stop, to: Stop, speed: float) -> int:
	var leg := Leg.new(nav, from, to, from.leaves + 1000, to.holds > 0)
	return Leg.ticks_for(leg.length, speed, leg.ramps())


static func append_stop(nav: NavMap, post: GuardPost, at: Vector2, speed: float) -> int:
	var last := post.stops[-1]
	var stop := _stop(at, last.leaves + 1, NEW_HOLD)
	stop.arrives = last.leaves + ticks_between(nav, last, stop, speed)
	post.stops.append(stop)
	_close_round(nav, post, speed)
	return post.stops.size() - 1


static func pass_through(nav: NavMap, post: GuardPost, at: Vector2, tick: int) -> int:
	var first := post.stops[0]
	if tick < first.arrives:
		post.stops.insert(0, _stop(at, tick, 0))
		return 0
	for i in post.stops.size():
		var stop := post.stops[i]
		if tick >= stop.arrives and tick <= stop.leaves:
			stop.at = at
			return i
		if tick < stop.arrives:
			post.stops.insert(i, _stop(at, tick, 0))
			return i
	post.stops.append(_stop(at, tick, 0))
	if post.ending == GuardPost.Ending.REPEAT and post.back_at <= tick:
		_close_round(nav, post, STROLL)
	return post.stops.size() - 1


static func remove_stop(post: GuardPost, index: int) -> void:
	post.stops.remove_at(index)


static func arrive(post: GuardPost, index: int, tick: int, ripple: bool) -> void:
	var stop := post.stops[index]
	var least := post.stops[index - 1].leaves + SHORTEST_LEG if index > 0 else 0
	var target := maxi(tick, least)
	if not ripple:
		target = mini(target, latest_leave(post, index) - stop.holds)
	target = maxi(target, least)
	var shift := target - stop.arrives
	stop.arrives = target
	if ripple:
		_shift_after(post, index, shift)


static func leave(post: GuardPost, index: int, tick: int, ripple: bool) -> void:
	var stop := post.stops[index]
	var target := maxi(tick, stop.arrives)
	if not ripple:
		target = mini(target, latest_leave(post, index))
	var shift := target - stop.leaves
	stop.holds = target - stop.arrives
	if ripple:
		_shift_after(post, index, shift)


static func start_hold(post: GuardPost, index: int, tick: int) -> void:
	var stop := post.stops[index]
	var leaves := stop.leaves
	var least := post.stops[index - 1].leaves + SHORTEST_LEG if index > 0 else 0
	stop.arrives = clampi(tick, least, leaves)
	stop.holds = leaves - stop.arrives


static func return_at(post: GuardPost, tick: int) -> void:
	post.back_at = maxi(tick, post.stops[-1].leaves + SHORTEST_LEG)


static func pace_leg(nav: NavMap, post: GuardPost, leg: int, speed: float) -> void:
	var from := post.stops[leg]
	if leg + 1 < post.stops.size():
		var to := post.stops[leg + 1]
		arrive(post, leg + 1, from.leaves + ticks_between(nav, from, to, speed), true)
	elif post.ending == GuardPost.Ending.REPEAT:
		_close_round(nav, post, speed)


static func end_with(nav: NavMap, post: GuardPost, ending: GuardPost.Ending) -> void:
	post.ending = ending
	if ending == GuardPost.Ending.REPEAT and post.back_at <= post.stops[-1].leaves:
		_close_round(nav, post, STROLL)


static func latest_leave(post: GuardPost, index: int) -> int:
	if index + 1 < post.stops.size():
		return post.stops[index + 1].arrives - SHORTEST_LEG
	if post.ending == GuardPost.Ending.REPEAT:
		return post.back_at - SHORTEST_LEG
	return LevelClock.TICKS_PER_MINUTE * 60


static func key_ticks(post: GuardPost) -> PackedInt32Array:
	var ticks := PackedInt32Array()
	for stop in post.stops:
		ticks.append(stop.arrives)
		if stop.holds > 0:
			ticks.append(stop.leaves)
	if post.ending == GuardPost.Ending.REPEAT:
		ticks.append(post.back_at)
	return ticks


static func _close_round(nav: NavMap, post: GuardPost, speed: float) -> void:
	if post.ending == GuardPost.Ending.REPEAT:
		post.back_at = post.stops[-1].leaves + ticks_between(nav, post.stops[-1], post.stops[0], speed)


static func _shift_after(post: GuardPost, index: int, shift: int) -> void:
	for later in range(index + 1, post.stops.size()):
		post.stops[later].arrives += shift
	post.back_at += shift


static func _stop(at: Vector2, tick: int, holds: int) -> Stop:
	var stop := Stop.new()
	stop.at = at
	stop.arrives = tick
	stop.holds = holds
	return stop
