class_name Handle
extends RefCounted

var subject: Placement
var stop := Selection.NONE
var screen := Vector2.ZERO
var radius := 9.0
var is_body := false


static func of(placed: Placement, at: Vector2, size: float) -> Handle:
	var handle := Handle.new()
	handle.subject = placed
	handle.screen = at
	handle.radius = size
	return handle
