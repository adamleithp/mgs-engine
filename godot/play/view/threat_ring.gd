class_name ThreatRing
extends MeshInstance3D

const SHADER := preload("res://play/shaders/threat_ring.gdshader")
const PRIORITY := 120
const MOST_GUARDS := 32
const SEGMENTS := 144
const WAVES := 3
const CLOCK_LASTS := 6.0
const CLOSE := 3.0
const STANDING_STILL := 0.55
const FOOTFALL := 0.25
const EASING := 7.0
const FADING := 9.0
const UNSEEN := 0.01
const HEIGHT := 0.3
const CALM := Color("f3ead6")
const WARY := Color("ffd000")
const HUNTING := Color("f03a1c")

var stirs: Array[Vector4] = []
var tones := PackedColorArray()

var _ink := ShaderMaterial.new()
var _clock := 0.0
var _shown := 0.0


func _init() -> void:
	stirs.resize(MOST_GUARDS)
	tones.resize(MOST_GUARDS)
	tones.fill(CALM)
	_ink.shader = SHADER
	_ink.render_priority = PRIORITY
	_ink.set_shader_parameter("calm", CALM)
	mesh = _strands()
	material_override = _ink
	cast_shadow = SHADOW_CASTING_SETTING_OFF
	custom_aabb = AABB(Vector3.ONE * -3.0, Vector3.ONE * 6.0)
	visible = false


func update(sneaking: bool, at: Vector3, guards: Array[Guard], trails: Array[Trail], dt: float) -> void:
	_clock = fposmod(_clock + dt / CLOCK_LASTS, 1.0)
	_shown = Flat.damp(_shown, 1.0 if sneaking else 0.0, FADING, dt)
	visible = _shown > UNSEEN
	position = at + Vector3.UP * HEIGHT
	for i in mini(guards.size(), MOST_GUARDS):
		_feel(i, guards[i], trails[i].position, at, dt)
	if not visible:
		return
	_ink.set_shader_parameter("clock", _clock)
	_ink.set_shader_parameter("shown", _shown)
	_ink.set_shader_parameter("stirs", stirs)
	_ink.set_shader_parameter("tones", tones)


func _feel(i: int, guard: Guard, from: Vector3, at: Vector3, dt: float) -> void:
	var stir := stirs[i]
	var distance := Flat.distance(from, at)
	var mood := Mood.of(guard.state)
	var nearness := 1.0 - smoothstep(CLOSE, mood.reach, distance) if guard.present else 0.0
	var moving := clampf(guard.speed / GuardTuning.PATROL_SPEED, 0.0, 1.0)
	var footfall := 1.0 + FOOTFALL * sin(guard.gait * 2.0 * TAU)
	if distance > 0.0:
		stir.x = (from.x - at.x) / distance
		stir.y = (from.z - at.z) / distance
	stir.z = Flat.damp(stir.z, mood.swell * nearness * lerpf(STANDING_STILL, footfall, moving), EASING, dt)
	stir.w = Flat.damp(stir.w, mood.urgency * nearness, EASING, dt)
	stirs[i] = stir
	tones[i] = tones[i].lerp(mood.tone, 1.0 - exp(-EASING * dt))


static func _strands() -> ArrayMesh:
	var around := PackedVector3Array()
	var strand := PackedVector2Array()
	var triangles := PackedInt32Array()
	for wave in WAVES + 1:
		var first := around.size()
		for i in SEGMENTS:
			var out := Flat.heading(TAU * i / SEGMENTS)
			around.append_array([out, out])
			strand.append_array([Vector2(wave, -1.0), Vector2(wave, 1.0)])
			var a := first + i * 2
			var b := first + (i + 1) % SEGMENTS * 2
			triangles.append_array([a, a + 1, b, a + 1, b + 1, b])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = around
	arrays[Mesh.ARRAY_TEX_UV] = strand
	arrays[Mesh.ARRAY_INDEX] = triangles
	var made := ArrayMesh.new()
	made.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return made


class Mood:
	static var _calm := Mood.new(CALM, 24.0, 0.32, 0.0)
	static var _wary := Mood.new(WARY, 36.0, 0.42, 0.7)
	static var _hunting := Mood.new(HUNTING, 62.0, 0.55, 1.0)

	var tone: Color
	var reach: float
	var swell: float
	var urgency: float

	func _init(colour: Color, felt_from: float, bulge: float, hurry: float) -> void:
		tone = colour
		reach = felt_from
		swell = bulge
		urgency = hurry

	static func of(state: Guard.State) -> Mood:
		match state:
			Guard.State.PATROL, Guard.State.REJOIN:
				return _calm
			Guard.State.ALERT:
				return _hunting
		return _wary
