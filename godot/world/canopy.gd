class_name Canopy
extends RefCounted

const LIFT := 5.6
const SPREAD := 2.3
const TRUNK_RADIUS := 0.24
const ROOT := 0.4

var position: Vector3
var radius: float


static func over(tree: Prop, ground: float) -> Canopy:
	var canopy := Canopy.new()
	var scale := scale_of(tree)
	canopy.position = Vector3(tree.x, ground + LIFT * scale, tree.z)
	canopy.radius = SPREAD * scale
	return canopy


static func scale_of(tree: Prop) -> float:
	return tree.size.x * 0.5 / TRUNK_RADIUS
