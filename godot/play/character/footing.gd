class_name Footing
extends RefCounted

const FOOT_REACH := 1.4
const KNEE := 0.55

var _physics: PhysicsWorld


func _init(physics: PhysicsWorld) -> void:
	_physics = physics


func rise(body: Vector3, at: Vector3) -> float:
	var knee := body.y + KNEE
	var over := Vector3(at.x, knee, at.z)
	if _physics.blocked(Vector3(body.x, knee, body.z), over):
		return 0.0
	var under := _physics.ground(over, FOOT_REACH)
	return under.point.y - body.y if under else 0.0
