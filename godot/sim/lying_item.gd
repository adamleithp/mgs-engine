class_name LyingItem
extends RefCounted

var kind: Items.Kind
var position: Vector3


func _init(what: Items.Kind, at: Vector3) -> void:
	kind = what
	position = at
