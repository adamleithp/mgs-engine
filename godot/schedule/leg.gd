class_name Leg
extends RefCounted

const RAMP := 18
const CORNER := 0.45

var starts: int
var ticks: int
var length := 0.0
var reachable: bool
var points: PackedVector2Array

var ends: int:
	get:
		return starts + ticks
var pace: float:
	get:
		return length / (maxf(1.0, ticks - (_ramp_in + _ramp_out) * 0.5) * LevelClock.TICK)
var first_heading: float:
	get:
		return heading_at(0.0)
var last_heading: float:
	get:
		return heading_at(length)

var _reach := PackedFloat32Array([0.0])
var _ramp_in := 0.0
var _ramp_out := 0.0


func _init(nav: NavMap, from: Stop, to: Stop, arrives: int, rests_after: bool) -> void:
	starts = from.leaves
	ticks = maxi(1, arrives - starts)
	points = nav.path(from.at, to.at)
	reachable = not points.is_empty() and points[-1].distance_to(to.at) < NavMap.CELL
	if not reachable:
		points = PackedVector2Array([from.at, to.at])
	for i in range(1, points.size()):
		length += points[i].distance_to(points[i - 1])
		_reach.append(length)
	_ramp_in = minf(RAMP, ticks * 0.5) if from.holds > 0 else 0.0
	_ramp_out = minf(RAMP, ticks * 0.5) if rests_after else 0.0


static func ticks_for(distance: float, speed: float, ramps: int) -> int:
	return maxi(1, ceili(distance / speed * LevelClock.TICKS_PER_SECOND + ramps * RAMP * 0.5))


func ramps() -> int:
	return int(_ramp_in > 0.0) + int(_ramp_out > 0.0)


func travelled(elapsed: float) -> float:
	var top := length / maxf(1.0, ticks - (_ramp_in + _ramp_out) * 0.5)
	if elapsed < _ramp_in:
		return top * elapsed * elapsed / (2.0 * _ramp_in)
	var left := ticks - elapsed
	if left < _ramp_out:
		return length - top * left * left / (2.0 * _ramp_out)
	return top * (elapsed - _ramp_in * 0.5)


func speed(elapsed: float) -> float:
	var share := 1.0
	if elapsed < _ramp_in:
		share = elapsed / _ramp_in
	elif ticks - elapsed < _ramp_out:
		share = (ticks - elapsed) / _ramp_out
	return pace * share


func point_at(distance: float) -> Vector2:
	if length == 0.0:
		return points[0]
	var next := clampi(_reach.bsearch(distance), 1, points.size() - 1)
	var span := _reach[next] - _reach[next - 1]
	return points[next - 1].lerp(points[next], clampf((distance - _reach[next - 1]) / maxf(span, 0.0001), 0.0, 1.0))


func heading_at(distance: float) -> float:
	var behind := point_at(maxf(0.0, distance - CORNER))
	var ahead := point_at(minf(length, distance + CORNER))
	return Heading.between(behind, ahead)
