class_name ThrowArc
extends RefCounted

var points := PackedVector3Array()
var lands := false
var normal := Vector3.UP
var heard := 0.0


func mark() -> Vector3:
	return points[-1]
