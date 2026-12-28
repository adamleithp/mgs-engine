class_name Checkpoint
extends Placement

const START := "start"

var name: String
var tick: int
var yaw: float
var stance: int
var uniform := "fieldcoat"
var carrying: Dictionary[String, int] = {}


func kind() -> Kind:
	return Kind.CHECKPOINT


func title() -> String:
	return name


func read(written: Dictionary) -> void:
	super(written)
	name = written.name
	tick = written.tick
	yaw = written.yaw
	stance = written.stance
	uniform = written.uniform
	carrying = {}
	var carried: Dictionary = written.carrying
	for item: String in carried:
		carrying[item] = int(carried[item])


func write() -> Dictionary:
	var written := super()
	written.name = name
	written.tick = tick
	written.yaw = snappedf(yaw, 0.0001)
	written.stance = stance
	written.uniform = uniform
	written.carrying = carrying.duplicate()
	return written
