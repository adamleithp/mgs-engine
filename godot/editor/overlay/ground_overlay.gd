class_name GroundOverlay
extends MeshInstance3D

const SHADER := preload("res://editor/shaders/ground_overlay.gdshader")

var _paint := ShaderMaterial.new()
var _half: float


func _init(level: Level) -> void:
	_half = level.half_size
	_paint.shader = SHADER
	_paint.set_shader_parameter("half_size", _half)
	_paint.set_shader_parameter("square", float(GridRef.SQUARE))
	mesh = TerrainView.sheet(_half, level.terrain.cells, level.terrain.heights)
	material_override = _paint
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func hover(at: Vector2) -> void:
	_paint.set_shader_parameter("hovered", at + Vector2.ONE * _half if at.is_finite() else Vector2.ONE * -9999.0)


func show_grid(shown: bool) -> void:
	_paint.set_shader_parameter("grid", 1.0 if shown else 0.0)


func show_watch(shown: bool, map: Texture2D) -> void:
	_paint.set_shader_parameter("watch", 1.0 if shown else 0.0)
	_paint.set_shader_parameter("watched", map)
