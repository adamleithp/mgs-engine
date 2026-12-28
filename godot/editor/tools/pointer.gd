class_name Pointer
extends RefCounted

var screen := Vector2.ZERO
var ground := Vector2.INF
var snapped := false
var hurried := false

var spot: Vector2:
	get:
		return ground.round() if snapped else ground
var on_ground: bool:
	get:
		return ground.is_finite()
