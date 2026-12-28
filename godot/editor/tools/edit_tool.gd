@abstract
class_name EditTool
extends RefCounted

var bench: Workbench


func _init(workbench: Workbench) -> void:
	bench = workbench


@abstract func name() -> String


@abstract func hint() -> String


func press(_at: Pointer, _picked: Handle) -> void:
	pass


func drag(_at: Pointer) -> void:
	pass


func release(_at: Pointer) -> void:
	pass


func hover(_at: Pointer) -> void:
	pass


func put_down() -> void:
	pass


func preview() -> PackedVector2Array:
	return PackedVector2Array()


func caption() -> String:
	return ""
