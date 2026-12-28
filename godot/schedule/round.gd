class_name Round
extends RefCounted

const TURN := 4.0 * LevelClock.TICK
const SWAY_FADE := 60.0
const HOLD_SWAY := Vector2(0.9, 0.9)
const WALK_SWAY := Vector2(0.5, 0.35)

var legs: Array[Leg] = []
var lap_ticks := 0
var lap_length := 0.0

var _level: Level
var _stops: Array[Stop]
var _ending: GuardPost.Ending
var _phase: float
var _starts := PackedInt32Array()
var _strides := PackedFloat64Array([0.0])
var _arriving := PackedFloat32Array()
var _resting := PackedFloat32Array()
var _leaving := PackedFloat32Array()
var _turn_out := PackedInt32Array()


func _init(level: Level, post: GuardPost) -> void:
	_level = level
	_stops = post.stops
	_ending = post.ending
	_phase = post.id.hash() % 1000 * 0.01
	_plan_legs(post)
	_plan_turns()


func first_tick() -> int:
	return _stops[0].arrives


func lap_at(tick: int) -> int:
	return maxi(0, tick - first_tick()) / lap_ticks if lap_ticks else 0


func in_first_lap(tick: int) -> int:
	return tick - lap_at(tick) * lap_ticks


func sample(tick: int, into: RoundPose) -> void:
	into.on_duty = tick >= first_tick() and not (_ending == GuardPost.Ending.LEAVE and tick >= _stops[-1].leaves)
	into.lap = lap_at(tick)
	var local := maxi(first_tick(), in_first_lap(tick))
	var index := _starts.bsearch(local, false) - 1
	var elapsed := local - _starts[index]
	if index < _stops.size() and elapsed < _hold_of(index):
		_stand(index, elapsed, tick, into)
	elif index < legs.size():
		_walk(index, local - legs[index].starts, tick, into)
	else:
		_stand(index, elapsed, tick, into)
	into.strides += into.lap * _strides[-1]


func _plan_legs(post: GuardPost) -> void:
	for i in _stops.size():
		_starts.append(_stops[i].arrives)
		if i + 1 < _stops.size():
			_add_leg(_stops[i], _stops[i + 1], _stops[i + 1].arrives)
	if _ending == GuardPost.Ending.REPEAT:
		_add_leg(_stops[-1], _stops[0], maxi(post.back_at, _stops[-1].leaves + 1))
		lap_ticks = legs[-1].ends - first_tick()


func _add_leg(from: Stop, to: Stop, arrives: int) -> void:
	var rests := to.holds > 0 or (to == _stops[-1] and _ending == GuardPost.Ending.STAY)
	var leg := Leg.new(_level.nav, from, to, arrives, rests)
	legs.append(leg)
	lap_length += leg.length
	_strides.append(_strides[-1] + leg.strides_at(leg.length))


func _plan_turns() -> void:
	for i in _stops.size():
		var stop := _stops[i]
		var departing := legs[i].first_heading if i < legs.size() and legs[i].length > 0.0 else NAN
		var arriving := _arrival(i)
		if is_nan(arriving):
			arriving = stop.faces if not is_nan(stop.faces) else (departing if not is_nan(departing) else 0.0)
		var resting := stop.faces if not is_nan(stop.faces) else arriving
		if is_nan(departing):
			departing = resting
		var hold := _hold_of(i)
		var turn := mini(ceili(absf(angle_difference(resting, departing)) / TURN), hold / 2)
		if i >= legs.size():
			turn = 0
		_arriving.append(arriving)
		_resting.append(resting)
		_turn_out.append(turn)
		_leaving.append(_standing_heading(i, hold, departing))


func _arrival(index: int) -> float:
	var before := index - 1
	if index == 0:
		if _ending != GuardPost.Ending.REPEAT:
			return NAN
		before = legs.size() - 1
	return legs[before].last_heading if legs[before].length > 0.0 else NAN


func _hold_of(index: int) -> int:
	return _stops[index].holds


func _standing_heading(index: int, elapsed: int, departing: float) -> float:
	var settled := Heading.toward(_arriving[index], _resting[index], TURN * elapsed)
	var turning := elapsed - (_hold_of(index) - _turn_out[index])
	return Heading.toward(settled, departing, TURN * turning) if turning > 0 and _turn_out[index] else settled


func _stand(index: int, elapsed: int, tick: int, into: RoundPose) -> void:
	var departing := legs[index].first_heading if index < legs.size() else _resting[index]
	into.position = _level.standing_at(_stops[index].at)
	into.facing = _standing_heading(index, elapsed, departing)
	into.speed = 0.0
	into.strides = _strides[index]
	into.stop = index
	var left := _hold_of(index) - elapsed if index < legs.size() else roundi(SWAY_FADE)
	var settled := smoothstep(0.0, SWAY_FADE, minf(elapsed, left))
	into.look = lerpf(_sway(WALK_SWAY, tick), _sway(HOLD_SWAY, tick) if _stops[index].sweeps else 0.0, settled)


func _walk(index: int, elapsed: int, tick: int, into: RoundPose) -> void:
	var leg := legs[index]
	var distance := leg.travelled(elapsed)
	into.position = _level.standing_at(leg.point_at(distance))
	into.facing = Heading.toward(_leaving[index], leg.heading_at(distance), TURN * elapsed)
	into.speed = leg.speed(elapsed)
	into.strides = _strides[index] + leg.strides_at(distance)
	into.stop = RoundPose.WALKING
	into.look = _sway(WALK_SWAY, tick)


func _sway(rate_and_width: Vector2, tick: int) -> float:
	return sin((tick * LevelClock.TICK + _phase) * rate_and_width.x) * rate_and_width.y
