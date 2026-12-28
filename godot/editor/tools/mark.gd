class_name Mark
extends RefCounted

var subject: Placement
var stop := Selection.NONE
var screen := Vector2.ZERO
var radius := 9.0
var is_body := false


static func of(placed: Placement, at: Vector2, size: float) -> Mark:
	var mark := Mark.new()
	mark.subject = placed
	mark.screen = at
	mark.radius = size
	return mark
