class_name Puffs
extends Node3D

const DUST := Color("a08a64")
const WOOL := Color("e6dcc4")

var _dust := Cloud.new(Cloud.Stuff.new(1.5, 0.35, 0.8).drifting(0.3, 3.0).looking(0.22, 0.92, 0.32, 1.0))
var _chips := Cloud.new(Cloud.Stuff.new(2.4, 2.2, 0.7).drifting(9.8, 0.0).looking(0.045, 0.045, 1.0, 0.33))
var _wool := Cloud.new(Cloud.Stuff.new(1.9, 1.4, 1.3).drifting(1.6, 1.6).looking(0.1, 0.15, 0.85, 0.5))


func _init() -> void:
	for cloud: Cloud in [_dust, _chips, _wool]:
		add_child(cloud)


func dust(at: Vector3, amount: float) -> void:
	_dust.throw_up(at, int(amount), DUST)


func chips(at: Vector3, amount: int, tint: Color) -> void:
	_chips.throw_up(at, amount, tint)


func wool(at: Vector3, amount: int) -> void:
	_wool.throw_up(at, amount, WOOL)


func slow_to(pace: float) -> void:
	for cloud: Cloud in get_children():
		cloud.speed_scale = pace


class Cloud:
	extends GPUParticles3D

	const MOST := 64
	const REACH := AABB(Vector3.ONE * -400.0, Vector3.ONE * 800.0)

	var _stuff: Stuff
	var _behaviour: ParticleProcessMaterial

	func _init(stuff: Stuff) -> void:
		_stuff = stuff
		emitting = false
		amount = MOST
		lifetime = stuff.lasts
		local_coords = false
		visibility_aabb = REACH
		cast_shadow = SHADOW_CASTING_SETTING_OFF
		_behaviour = stuff.behaviour()
		process_material = _behaviour
		draw_pass_1 = QuadMesh.new()
		material_override = stuff.appearance()

	func throw_up(at: Vector3, count: int, tint: Color) -> void:
		_behaviour.color = tint
		for i in count:
			var out := Flat.heading(randf() * TAU) * randf() * _stuff.spread
			var up := Vector3.UP * _stuff.rise * randf_range(0.4, 1.4)
			emit_particle(Transform3D(Basis.IDENTITY, at), out + up, Color.WHITE, Color.WHITE, EMIT_FLAG_POSITION | EMIT_FLAG_VELOCITY)

	class Stuff:
		var spread: float
		var rise: float
		var lasts: float
		var _gravity := 0.0
		var _drag := 0.0
		var _size := 0.0
		var _final_size := 0.0
		var _opacity := 1.0
		var _fades_from := 0.0

		func _init(flies_out: float, flies_up: float, seconds: float) -> void:
			spread = flies_out
			rise = flies_up
			lasts = seconds

		func drifting(gravity: float, drag: float) -> Stuff:
			_gravity = gravity
			_drag = drag
			return self

		func looking(size: float, final_size: float, opacity: float, fades_over: float) -> Stuff:
			_size = size
			_final_size = final_size
			_opacity = opacity
			_fades_from = 1.0 - fades_over
			return self

		func behaviour() -> ParticleProcessMaterial:
			var made := ParticleProcessMaterial.new()
			made.gravity = Vector3.DOWN * _gravity
			made.damping_min = _drag
			made.damping_max = _drag
			made.lifetime_randomness = 0.4
			var growth := Curve.new()
			growth.max_value = _final_size
			growth.add_point(Vector2(0.0, _size))
			growth.add_point(Vector2(1.0, _final_size))
			var grows := CurveTexture.new()
			grows.curve = growth
			made.scale_curve = grows
			var fade := Gradient.new()
			fade.offsets = PackedFloat32Array([_fades_from, 1.0])
			fade.colors = PackedColorArray([Color(1.0, 1.0, 1.0, _opacity), Color(1.0, 1.0, 1.0, 0.0)])
			var fades := GradientTexture1D.new()
			fades.gradient = fade
			made.color_ramp = fades
			return made

		func appearance() -> ShaderMaterial:
			var made := ShaderMaterial.new()
			made.shader = preload("res://play/shaders/speck.gdshader")
			return made
