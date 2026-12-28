class_name Ribbon
extends MeshInstance3D

const SHADER := preload("res://editor/shaders/route.gdshader")
const LIFT := 0.12

var _paint := ShaderMaterial.new()
var _points := PackedVector3Array()
var _ways := PackedVector3Array()
var _uvs := PackedVector2Array()
var _colours := PackedColorArray()


func _init(width: float, dash := 0.0) -> void:
	_paint.shader = SHADER
	_paint.set_shader_parameter("width", width)
	_paint.set_shader_parameter("dash", dash)
	_paint.render_priority = 1
	material_override = _paint
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func fade(strength: float) -> void:
	_paint.set_shader_parameter("strength", strength)


func start() -> void:
	_points.clear()
	_ways.clear()
	_uvs.clear()
	_colours.clear()


func segment(from: Vector3, to: Vector3, along: float, colour: Color) -> void:
	var way := (to - from).normalized()
	var further := along + from.distance_to(to)
	for corner: Vector2 in [Vector2(0, -1), Vector2(0, 1), Vector2(1, 1), Vector2(0, -1), Vector2(1, 1), Vector2(1, -1)]:
		_points.append((to if corner.x > 0.0 else from) + Vector3.UP * LIFT)
		_ways.append(way)
		_uvs.append(Vector2(further if corner.x > 0.0 else along, corner.y))
		_colours.append(colour)


func finish() -> void:
	var surface := []
	surface.resize(Mesh.ARRAY_MAX)
	surface[Mesh.ARRAY_VERTEX] = _points
	surface[Mesh.ARRAY_NORMAL] = _ways
	surface[Mesh.ARRAY_TEX_UV] = _uvs
	surface[Mesh.ARRAY_COLOR] = _colours
	var drawn := ArrayMesh.new()
	if not _points.is_empty():
		drawn.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, surface)
	mesh = drawn
