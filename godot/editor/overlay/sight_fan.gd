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
	_paint.set_shader_parameter("side_reach", GuardTuning.PERIPHERAL_SIGHT)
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
	_paint.set_shader_parameter("watcher", pose.position)
	_paint.set_shader_parameter("heading", pose.heading)
	_paint.set_shader_parameter("reach", _onlooker.reach)
	_survey(pose.position + Vector3.UP * GuardTuning.EYE, pose.heading)


func forget() -> void:
	_shown = Vector4.INF


func _survey(eye: Vector3, heading: float) -> void:
	var reach := _onlooker.reach
	var height := _onlooker.height
	for column in ANGLES:
		var off := ((column + 0.5) / ANGLES * 2.0 - 1.0) * GuardTuning.PERIPHERY
		var way := Heading.along(heading + off)
		var limit := GuardTuning.PERIPHERAL_SIGHT if absf(off) > GuardTuning.FOCUS else 1.0
		for ring in RINGS:
			var share := (ring + 0.5) / RINGS
			var clear := false
			if share <= limit + 1.0 / RINGS:
				var x := eye.x + way.x * share * reach
				var z := eye.z + way.y * share * reach
				clear = not _physics.blocked(eye, Vector3(x, _level.stand_height(x, z) + height, z))
			_seen[ring * ANGLES + column] = 255 if clear else 0
	_image.set_data(ANGLES, RINGS, false, Image.FORMAT_R8, _seen)
	_texture.update(_image)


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
