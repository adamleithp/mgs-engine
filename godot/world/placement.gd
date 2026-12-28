class_name Placement
extends RefCounted

enum Kind { PROP, PLANT, PICKUP, PLACE, CHECKPOINT, GUARD }

var id: String
var x: float
var z: float

var at: Vector2:
	get:
		return Vector2(x, z)


func kind() -> Kind:
	return Kind.PROP


func title() -> String:
	return id


func read(written: Dictionary) -> void:
	id = written.id
	x = written.x
	z = written.z


func write() -> Dictionary:
	return {id = id, x = snappedf(x, 0.001), z = snappedf(z, 0.001)}


func move_to(target: Vector2) -> void:
	x = target.x
	z = target.y
