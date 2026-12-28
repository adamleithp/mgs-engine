class_name Command
extends RefCounted

enum Press { CROUCH = 1, PRONE = 2, ACTION = 4, INTERACT = 8, DISGUISE = 16, CANCEL = 32 }
enum Hands { FREE, AIMING, FULL }

const DEAD_ZONE := 0.08

var move := Vector2.ZERO
var yaw := 0.0
var pitch := 0.0
var aim := false
var sprint := false
var slow := false
var pressed := 0


func pressing(press: Press) -> bool:
	return pressed & press != 0


func wish() -> Vector3:
	var amount := minf(1.0, move.length())
	if amount < DEAD_ZONE:
		return Vector3.ZERO
	var s := sin(yaw)
	var c := cos(yaw)
	return Vector3(s * move.y - c * move.x, 0.0, c * move.y + s * move.x).normalized() * amount
