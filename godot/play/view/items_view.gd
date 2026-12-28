class_name ItemsView
extends Node3D

const GLINT_REACH := 18.0
const GLINT_FADE := 5.0
const GLINT_IN_REACH := 0.62
const GLINT_LYING := 0.34
const GLINT_PIXELS := 64

var _glint := _glint_material()
var _lying: Dictionary[LyingItem, Lying] = {}
var _flying: Dictionary[FlyingItem, MeshInstance3D] = {}
var _time := 0.0


func update(throwing: Throwing, eye: Vector3, behind: float, dt: float) -> void:
	_time += dt
	_sync_lying(throwing.lying)
	_sync_flying(throwing.flying)
	var in_reach := throwing.nearest()
	for item in _lying:
		_lying[item].glint(Flat.distance(item.position, eye), GLINT_IN_REACH if item == in_reach else GLINT_LYING, _time)
	for item in _flying:
		var view := _flying[item]
		view.position = item.position - item.velocity * behind
		var spin := Flat.length(item.velocity) * dt
		view.rotation += Vector3(spin * 0.9, 0.0, spin * 0.5)


func _sync_lying(items: Array[LyingItem]) -> void:
	for item: LyingItem in _lying.keys():
		if not items.has(item):
			_lying[item].queue_free()
			_lying.erase(item)
	for item in items:
		if not _lying.has(item):
			_lying[item] = Lying.new(item, _glint)
			add_child(_lying[item])


func _sync_flying(items: Array[FlyingItem]) -> void:
	for item: FlyingItem in _flying.keys():
		if not items.has(item):
			_flying[item].queue_free()
			_flying.erase(item)
	for item in items:
		if not _flying.has(item):
			_flying[item] = ItemModels.of(item.kind)
			add_child(_flying[item])


static func _glint_material() -> StandardMaterial3D:
	var glow := Gradient.new()
	glow.offsets = PackedFloat32Array([0.0, 0.25, 1.0])
	glow.colors = PackedColorArray([Color("fff6dc"), Color(1.0, 0.91, 0.71, 0.45), Color(1.0, 0.89, 0.63, 0.0)])
	var picture := GradientTexture2D.new()
	picture.gradient = glow
	picture.fill = GradientTexture2D.FILL_RADIAL
	picture.fill_from = Vector2(0.5, 0.5)
	picture.fill_to = Vector2(1.0, 0.5)
	picture.width = GLINT_PIXELS
	picture.height = GLINT_PIXELS
	var made := StandardMaterial3D.new()
	made.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	made.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	made.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	made.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	made.billboard_keep_scale = true
	made.albedo_texture = picture
	return made


class Lying:
	extends Node3D

	const SEEN_FROM := GLINT_REACH * 2.0

	var _shine := MeshInstance3D.new()
	var _phase: float

	func _init(item: LyingItem, material: Material) -> void:
		_phase = item.position.x
		position = item.position + Vector3.DOWN * 0.02
		var body := ItemModels.of(item.kind)
		body.rotation = Vector3(0.0, item.position.x * 7.0 + item.position.z * 3.0, PI * 0.5 if ItemModels.lies_on_its_side(item.kind) else 0.0)
		body.visibility_range_end = SEEN_FROM
		add_child(body)
		_shine.mesh = QuadMesh.new()
		_shine.material_override = material
		_shine.position.y = 0.06
		_shine.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(_shine)

	func glint(distance: float, size: float, time: float) -> void:
		_shine.visible = distance < GLINT_REACH
		if _shine.visible:
			var pulse := 0.75 + 0.25 * sin(time * 3.0 + _phase)
			_shine.scale = Vector3.ONE * maxf(0.001, size * pulse * minf(1.0, (GLINT_REACH - distance) / GLINT_FADE))
