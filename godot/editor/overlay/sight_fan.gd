class_name SightFan
extends MeshInstance3D

const SHADER := preload("res://editor/shaders/sight_fan.gdshader")
const ANGLES := 48
const RINGS := 12
const SMOOTH_ANGLES := 96
const SMOOTH_RINGS := 24

static var _sheet: ArrayMesh

var _paint := ShaderMaterial.new()
var _seen := PackedByteArray()
var _image: Image
var _texture: ImageTexture
var _level: Level
var _physics: PhysicsWorld
var _onlooker: Onlooker
var _shown := Vector4.INF
var _stale := true


func _init(ground: GroundTextures, physics: PhysicsWorld, onlooker: Onlooker, colour: Color) -> void:
	_level = ground.level
	_physics = physics
	_onlooker = onlooker
	_seen.resize(ANGLES * RINGS)
	_image = Image.create_from_data(ANGLES, RINGS, false, Image.FORMAT_R8, _seen)
	_texture = ImageTexture.create_from_image(_image)
	if not _sheet:
		_sheet = _fan()
	mesh = _sheet
	_paint.shader = SHADER
	_paint.set_shader_parameter("heights", ground.heights)
	_paint.set_shader_parameter("half_size", ground.half_size)
	_paint.set_shader_parameter("colour", colour)
	_paint.set_shader_parameter("seen", _texture)
	_paint.set_shader_parameter("periphery", GuardTuning.PERIPHERY)
	_paint.set_shader_parameter("focus", GuardTuning.FOCUS)
	material_override = _paint
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	custom_aabb = AABB(Vector3.ONE * -1000.0, Vector3.ONE * 2000.0)


func look_from(pose: RoundPose, strength: float) -> void:
	visible = pose.on_duty
	if not visible:
		return
	_paint.set_shader_parameter("strength", strength)
	var looking := Vector4(pose.position.x, pose.position.y, pose.position.z, pose.heading)
	if looking.is_equal_approx(_shown):
		return
	_shown = looking
	_stale = true
	_paint.set_shader_parameter("watcher", pose.position)
	_paint.set_shader_parameter("heading", pose.heading)
	_paint.set_shader_parameter("reach", _onlooker.reach)
	_paint.set_shader_parameter("side_reach", Sight.furthest(_onlooker.reach, GuardTuning.PERIPHERY) / _onlooker.reach)


func forget() -> void:
	_shown = Vector4.INF


func survey() -> bool:
	if not _stale or not visible:
		return false
	_stale = false
	var eye := Vector3(_shown.x, _shown.y + GuardTuning.EYE, _shown.z)
	var heading := _shown.w
	var reach := _onlooker.reach
	var heights := _onlooker.heights
	for column in ANGLES:
		var off := ((column + 0.5) / ANGLES * 2.0 - 1.0) * GuardTuning.PERIPHERY
		var way := Heading.along(heading + off)
		var limit := Sight.furthest(reach, absf(off)) + reach / RINGS
		for ring in RINGS:
			var away := (ring + 0.5) / RINGS * reach
			var clear := away <= limit and Sight.glimpses(eye, _level.standing_at(Vector2(eye.x, eye.z) + way * away), heights, _physics)
			_seen[ring * ANGLES + column] = 255 if clear else 0
	_image.set_data(ANGLES, RINGS, false, Image.FORMAT_R8, _seen)
	_texture.update(_image)
	return true


static func _fan() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for ring in SMOOTH_RINGS + 1:
		for column in SMOOTH_ANGLES + 1:
			tool.set_uv(Vector2(float(column) / SMOOTH_ANGLES, float(ring) / SMOOTH_RINGS))
			tool.add_vertex(Vector3.ZERO)
	for ring in SMOOTH_RINGS:
		for column in SMOOTH_ANGLES:
			var at := ring * (SMOOTH_ANGLES + 1) + column
			for index: int in [at, at + 1, at + SMOOTH_ANGLES + 1, at + 1, at + SMOOTH_ANGLES + 2, at + SMOOTH_ANGLES + 1]:
				tool.add_index(index)
	return tool.commit()
