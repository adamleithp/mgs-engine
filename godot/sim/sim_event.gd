class_name SimEvent
extends RefCounted

enum Type {
	STEP, LAND, NO_HEADROOM, NO_FLOOR_ROOM, TRAVERSE, DIVE, ROLL,
	CURIOUS, DOUBLE_TAKE, SLIPPED, ALERT, LOST, CALM,
	PICKUP, FULL, EMPTY, AIM, CANCEL, THROW, IMPACT, STRUCK,
	DISGUISE_ON, DISGUISE_OFF, BLEAT, UNIFORM, CAUGHT, REACHED,
}

var type: Type
var who := -1
var item := Items.Kind.ROCK
var position := Vector3.ZERO
var speed := 0.0
var heard := 0.0
var surface := -1
var broke := false


func _init(what: Type) -> void:
	type = what
