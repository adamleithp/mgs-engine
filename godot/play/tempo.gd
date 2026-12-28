class_name Tempo
extends RefCounted

const DRESSING := 0.15
const CLOSE_CALL := 0.35
const SLOWING := 22.0
const RECOVERING := 7.0

var speed := 1.0


func update(dressing: bool, close_call: bool, dt: float) -> float:
	var target := DRESSING if dressing else CLOSE_CALL if close_call else 1.0
	speed = Flat.damp(speed, target, SLOWING if target < speed else RECOVERING, dt)
	return speed


func reset() -> void:
	speed = 1.0
