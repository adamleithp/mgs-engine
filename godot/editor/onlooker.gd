class_name Onlooker
extends RefCounted

signal changed

var hidden := 35.0:
	set(value):
		hidden = value
		changed.emit()
var stance := Stance.Kind.CROUCH:
	set(value):
		stance = value
		changed.emit()

var heights: Vector3:
	get:
		return Silhouette.heights(stance)
var reach: float:
	get:
		return Sight.reach(hidden, false)
