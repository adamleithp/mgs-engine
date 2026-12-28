class_name RunTrail
extends RefCounted

const APART := 0.25

var starts := 0

var _positions := PackedVector3Array()


func note(tick: int, at: Vector3) -> void:
	if is_empty() or tick < ends() - 1:
		starts = tick
		_positions = [at]
	var from := _positions[-1]
	var gap := tick - ends() + 1
	for step in gap:
		_positions.append(from.lerp(at, float(step + 1) / gap))


func ends() -> int:
	return starts + _positions.size()


func is_empty() -> bool:
	return _positions.is_empty()


func at_tick(tick: int) -> Vector3:
	var index := tick - starts
	return _positions[index] if index >= 0 and index < _positions.size() else Vector3.INF


func draw_on(ribbon: Ribbon) -> void:
	ribbon.start()
	var along := 0.0
	var from := _positions[0]
	for at in _positions:
		var gone := from.distance_to(at)
		if gone < APART:
			continue
		ribbon.segment(from, at, along, Look.INK)
		along += gone
		from = at
	ribbon.finish()
