class_name Pointer
extends RefCounted

var screen := Vector2.ZERO
var ground := Vector2.INF
var shifted := false

var spot: Vector2:
	get:
		return ground.round() if shifted else ground
var on_ground: bool:
	get:
		return ground.is_finite()
