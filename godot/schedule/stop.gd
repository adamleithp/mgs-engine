class_name Stop
extends RefCounted

var at: Vector2
var arrives: int
var holds: int
var faces := NAN
var sweeps := true

var leaves: int:
	get:
		return arrives + holds


static func from(written: Dictionary) -> Stop:
	var stop := Stop.new()
	stop.at.x = written.x
	stop.at.y = written.z
	stop.arrives = written.arrives
	stop.holds = written.holds
	stop.faces = written.get("faces", NAN)
	stop.sweeps = written.get("sweeps", true)
	return stop


func write() -> Dictionary:
	var written := {x = snappedf(at.x, 0.001), z = snappedf(at.y, 0.001), arrives = arrives, holds = holds}
	if not is_nan(faces):
		written.faces = snappedf(faces, 0.0001)
	if not sweeps:
		written.sweeps = false
	return written
