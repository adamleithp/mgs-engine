class_name LevelView
extends Node3D

const SKY := preload("res://view/shaders/sky.gdshader")
const HAZE := Color("c9b99a")
const PARTINGS: Array[StringName] = [&"parting_0", &"parting_1", &"parting_2", &"parting_3", &"parting_4", &"parting_5"]

var ground: GroundTextures
var environment: Environment

var _level: Level
var _props: Dictionary[String, MeshInstance3D] = {}
var _planting: Planting
var _grass: Array[GrassField] = []
var _repaint := Rect2()


func _init(level: Level) -> void:
	_level = level
	ground = GroundTextures.new(level)
	_light()
	add_child(TerrainView.new(ground))
	for prop in level.props:
		if not Planting.grows(prop):
			_draw_prop(prop)
	_planting = Planting.new(level)
	add_child(_planting)
	_sow()
	level.added.connect(_on_changed)
	level.changed.connect(_on_changed)
	level.removed.connect(_on_removed)


func look_from(eye: Vector3) -> void:
	for field in _grass:
		field.look_from(eye)


func part(player: Vector4, others: Array[Vector4]) -> void:
	RenderingServer.global_shader_parameter_set(PARTINGS[0], player)
	if others.size() >= PARTINGS.size():
		others.sort_custom(func(a: Vector4, b: Vector4) -> bool: return _apart(a, player) < _apart(b, player))
	for i in range(1, PARTINGS.size()):
		RenderingServer.global_shader_parameter_set(PARTINGS[i], others[i - 1] if i <= others.size() else Vector4.ZERO)


func show_grass(shown: bool) -> void:
	for field in _grass:
		field.visible = shown


func show_leaves(shown: bool) -> void:
	_planting.visible = shown


func _process(_delta: float) -> void:
	_planting.refresh()
	if _repaint.has_area():
		ground.repaint(_repaint)
		_repaint = Rect2()


func _on_changed(placed: Placement) -> void:
	var prop := placed as Prop
	if Planting.grows(placed):
		_planting.put(placed)
	elif prop:
		_disturb(prop)
		_draw_prop(prop)
		_disturb(prop)


func _on_removed(placed: Placement) -> void:
	_planting.take(placed)
	if _props.has(placed.id):
		_disturb(placed as Prop)
		_props[placed.id].queue_free()
		_props.erase(placed.id)


func _disturb(prop: Prop) -> void:
	if not _props.has(prop.id):
		return
	var shown := _props[prop.id].position
	var area := Rect2(shown.x, shown.z, 0.0, 0.0).grow(prop.reach() + 1.0)
	_repaint = _repaint.merge(area) if _repaint.has_area() else area


func _draw_prop(prop: Prop) -> void:
	if not _props.has(prop.id):
		var view := MeshInstance3D.new()
		_props[prop.id] = view
		add_child(view)
	_props[prop.id].mesh = PropMeshes.of(prop)
	_props[prop.id].transform = prop.placed(_level)


static func _apart(a: Vector4, b: Vector4) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length_squared()


func _sow() -> void:
	_grass = [
		_field(ClumpShape.tall_grass(), 4, 0.36, 62.0, 0.07, GroundTextures.Crop.TALL),
		_field(ClumpShape.reeds(), 4, 0.42, 60.0, 0.05, GroundTextures.Crop.REEDS),
		_field(ClumpShape.turf(), 5, 0.44, 30.0, 0.12, GroundTextures.Crop.TURF),
	]
	for field in _grass:
		add_child(field)


func _field(shape: ClumpShape, far_blades: int, spacing: float, reach: float, stiffness: float, crop: GroundTextures.Crop) -> GrassField:
	var growth := GrassField.Growth.new()
	growth.shape = shape
	growth.far_blades = far_blades
	growth.spacing = spacing
	growth.reach = reach
	growth.stiffness = stiffness
	growth.seed_value = 21.0 + crop
	growth.crop = crop
	return GrassField.new(ground, growth)


func _light() -> void:
	var sun := DirectionalLight3D.new()
	sun.light_color = Color("ffd7a0")
	sun.light_energy = 1.9
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 110.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.shadow_normal_bias = 1.2
	sun.basis = Basis.looking_at(-_level.sun)
	add_child(sun)
	var dome := ShaderMaterial.new()
	dome.shader = SKY
	dome.set_shader_parameter("haze", HAZE)
	var sky := Sky.new()
	sky.sky_material = dome
	sky.process_mode = Sky.PROCESS_MODE_QUALITY
	environment = Environment.new()
	environment.background_mode = Environment.BG_SKY
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	environment.ambient_light_energy = 0.9
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.tonemap_exposure = 0.82
	environment.fog_enabled = true
	environment.fog_light_color = HAZE
	environment.fog_mode = Environment.FOG_MODE_DEPTH
	environment.fog_density = 1.0
	environment.fog_depth_begin = 5.0
	environment.fog_depth_end = 190.0
	environment.fog_sky_affect = 0.0
	var holder := WorldEnvironment.new()
	holder.environment = environment
	add_child(holder)
