class_name Clothing
extends RefCounted

const FABRICS := preload("res://play/textures/fabrics.png")
const CHANGE_TIME := 0.45

var _material: ShaderMaterial
var _worn: Uniforms.Id
var _sweep := 1.0


func _init(material: ShaderMaterial, wears: Uniforms.Id) -> void:
	_material = material
	_material.set_shader_parameter("fabrics", FABRICS)
	dress(wears)


func dress(id: Uniforms.Id) -> void:
	_worn = id
	_show(id, 1.0)


func change(to: Uniforms.Id) -> void:
	if to == _worn:
		return
	_show(_worn, 0.0)
	_worn = to
	_material.set_shader_parameter("worn_now", float(to))


func update(dt: float) -> void:
	if _sweep == 1.0:
		return
	_sweep = move_toward(_sweep, 1.0, dt / CHANGE_TIME)
	_material.set_shader_parameter("sweep", _sweep)


func _show(before: Uniforms.Id, sweep: float) -> void:
	_sweep = sweep
	_material.set_shader_parameter("worn_before", float(before))
	_material.set_shader_parameter("worn_now", float(_worn))
	_material.set_shader_parameter("sweep", sweep)
