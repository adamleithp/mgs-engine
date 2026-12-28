class_name SenseView
extends MeshInstance3D

const DRAIN_PRIORITY := 100
const GLOW_PRIORITY := 110
const FADING := 12.0
const UNSEEN := 0.01

var sensing := false
var glow := ShaderMaterial.new()

var _drain := ShaderMaterial.new()
var _amount := 0.0


func _init() -> void:
	var screen := QuadMesh.new()
	screen.size = Vector2(2.0, 2.0)
	mesh = screen
	_drain.shader = preload("res://play/shaders/sense.gdshader")
	_drain.render_priority = DRAIN_PRIORITY
	glow.shader = preload("res://play/shaders/known_guard.gdshader")
	glow.render_priority = GLOW_PRIORITY
	material_override = _drain
	cast_shadow = SHADOW_CASTING_SETTING_OFF
	extra_cull_margin = 16384.0
	visible = false


func update(dt: float) -> void:
	_amount = Flat.damp(_amount, 1.0 if sensing else 0.0, FADING, dt)
	visible = _amount > UNSEEN
	_drain.set_shader_parameter("amount", _amount)
	glow.set_shader_parameter("amount", _amount if visible else 0.0)
