class_name Trail
extends RefCounted

const TELEPORT := 1.0

var position := Vector3.ZERO
var facing := 0.0
var lowness := 0.0
var gait := 0.0
var behind := 0.0

var _before := Mark.new()
var _now := Mark.new()


func jump(to: Vector3, yaw: float, low := 0.0) -> void:
	_now.put(to, yaw, low, 0.0)
	_before.copy(_now)
	sample(1.0)


func note(at: Vector3, yaw: float, low: float, stride: float) -> void:
	_before.copy(_now)
	_now.put(at, yaw, low, stride)
	if Flat.distance(_before.position, at) > TELEPORT:
		_before.copy(_now)


func sample(of_tick: float) -> void:
	behind = (1.0 - of_tick) * LevelClock.TICK
	position = _before.position.lerp(_now.position, of_tick)
	facing = lerp_angle(_before.facing, _now.facing, of_tick)
	lowness = lerpf(_before.lowness, _now.lowness, of_tick)
	gait = fposmod(_before.gait + (fposmod(_now.gait - _before.gait + 0.5, 1.0) - 0.5) * of_tick, 1.0)


class Mark:
	var position := Vector3.ZERO
	var facing := 0.0
	var lowness := 0.0
	var gait := 0.0

	func put(at: Vector3, yaw: float, low: float, stride: float) -> void:
		position = at
		facing = yaw
		lowness = low
		gait = stride

	func copy(other: Mark) -> void:
		put(other.position, other.facing, other.lowness, other.gait)
