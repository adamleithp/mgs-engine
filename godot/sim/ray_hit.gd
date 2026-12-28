class_name RayHit
extends RefCounted

var point: Vector3
var normal: Vector3
var distance: float
var surface: int


func _init(at: Vector3, facing: Vector3, how_far: float, what: int) -> void:
	point = at
	normal = facing
	distance = how_far
	surface = what
