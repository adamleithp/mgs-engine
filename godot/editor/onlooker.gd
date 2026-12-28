class_name Onlooker
extends RefCounted

signal changed

const HEIGHTS: Array[float] = [1.2, 0.75, 0.3]

var hidden := 35.0:
	set(value):
		hidden = value
		changed.emit()
var stance := Stance.Kind.CROUCH:
	set(value):
		stance = value
		changed.emit()

var height: float:
	get:
		return HEIGHTS[stance]
var reach: float:
	get:
		return Sight.reach(hidden, false)
