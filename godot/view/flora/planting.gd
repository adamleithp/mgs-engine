class_name Planting
extends Node3D

const LEAVES := preload("res://view/shaders/leaves.gdshader")
const PATCH := 28.0
const CROWNS: Array[int] = [3, 8]
const SEEDLING := 0.36
const SEEDLING_SUNK := 0.75

static var _kinds: Dictionary[String, Species] = {}


class Species:
	var meshes: Array[Mesh] = []
	var materials: Array[Material] = []
	var reach := 0.0
	var casts_shadow := true


class Plot:
	var plants: Array[Placement] = []
	var spreads: Array[MultiMeshInstance3D] = []


var _level: Level
var _plots: Dictionary[String, Plot] = {}
var _plot_of: Dictionary[String, String] = {}
var _stale: Dictionary[String, bool] = {}


func _init(level: Level) -> void:
	_level = level
	if _kinds.is_empty():
		_kinds = _all_species()
	for prop in level.props:
		put(prop)
	for plant in level.plants:
		put(plant)
	refresh()


static func grows(placed: Placement) -> bool:
	var prop := placed as Prop
	return placed is Plant or (prop != null and prop.made_as.role == PropKind.Role.TREE)


func put(placed: Placement) -> void:
	if not grows(placed):
		return
	take(placed)
	var key := "%s %d %d" % [_species_of(placed), floori(placed.x / PATCH), floori(placed.z / PATCH)]
	var plot: Plot = _plots.get_or_add(key, Plot.new())
	plot.plants.append(placed)
	_plot_of[placed.id] = key
	_stale[key] = true


func take(placed: Placement) -> void:
	if not _plot_of.has(placed.id):
		return
	var key := _plot_of[placed.id]
	_plots[key].plants.erase(placed)
	_plot_of.erase(placed.id)
	_stale[key] = true


func refresh() -> void:
	for key in _stale:
		_replant(_plots[key], _kinds[key.get_slice(" ", 0)])
	_stale.clear()


func _replant(plot: Plot, species: Species) -> void:
	for spread in plot.spreads:
		spread.queue_free()
	plot.spreads.clear()
	if plot.plants.is_empty():
		return
	for layer in species.meshes.size():
		var grid := MultiMesh.new()
		grid.transform_format = MultiMesh.TRANSFORM_3D
		grid.use_colors = true
		grid.mesh = species.meshes[layer]
		grid.instance_count = plot.plants.size()
		for i in plot.plants.size():
			grid.set_instance_transform(i, _rooted(plot.plants[i]))
			grid.set_instance_color(i, _tint(plot.plants[i]))
		var spread := MultiMeshInstance3D.new()
		spread.multimesh = grid
		spread.material_override = species.materials[layer]
		spread.visibility_range_end = species.reach + PATCH if species.reach > 0.0 else 0.0
		spread.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if species.casts_shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(spread)
		plot.spreads.append(spread)


func _rooted(placed: Placement) -> Transform3D:
	var ground := _level.height(placed.x, placed.z)
	var tree := placed as Prop
	if tree:
		var scale := Canopy.scale_of(tree)
		var foot := ground + tree.bottom + Canopy.ROOT
		return Transform3D(Basis(Vector3.UP, tree.yaw).scaled(Vector3.ONE * scale), Vector3(tree.x, foot, tree.z))
	var plant := placed as Plant
	var size := plant.size
	var sunk := 0.05
	if plant.species == "pine":
		sunk = SEEDLING_SUNK * size
		size *= SEEDLING
	var yaw := placed.id.hash() % 628 * 0.01
	return Transform3D(Basis(Vector3.UP, yaw).scaled(Vector3.ONE * size), Vector3(plant.x, ground - sunk, plant.z))


func _tint(placed: Placement) -> Color:
	var light := 0.8 + placed.id.hash() % 100 * 0.0035
	return Color(light * 1.03, light, light * 0.9)


func _species_of(placed: Placement) -> String:
	var plant := placed as Plant
	if plant and plant.species != "pine":
		return plant.species
	return "crown%d" % (placed.id.hash() % CROWNS.size())


static func _all_species() -> Dictionary[String, Species]:
	var spray := preload("res://view/textures/spray.png")
	var frond := preload("res://view/textures/frond.png")
	var needle := preload("res://view/textures/needle.png")
	var all: Dictionary[String, Species] = {
		bramble = _leafy(FloraMeshes.bush(71, 1.25, 1.15, 22, Color("e6e6a0")), spray, 0.028, 95.0),
		gorse = _leafy(FloraMeshes.bush(72, 0.95, 1.0, 19, Color("ffe79a")), spray, 0.022, 96.0),
		fern = _leafy(FloraMeshes.fern(73), frond, 0.05, 55.0),
	}
	all["fern"].casts_shadow = false
	var trunk := FloraMeshes.trunk()
	var bark := PropMaterials.surfaced("bark", {size = 1.1, bump = 2.0})
	for i in CROWNS.size():
		var tree := _leafy(FloraMeshes.crown(CROWNS[i]), needle, 0.006, 0.0)
		(tree.materials[0] as ShaderMaterial).set_shader_parameter("yields", 0.0)
		tree.meshes.append(trunk)
		tree.materials.append(bark)
		all["crown%d" % i] = tree
	return all


static func _leafy(mesh: Mesh, sprite: Texture2D, stiffness: float, reach: float) -> Species:
	var material := ShaderMaterial.new()
	material.shader = LEAVES
	material.set_shader_parameter("sprite", sprite)
	material.set_shader_parameter("stiffness", stiffness)
	var species := Species.new()
	species.meshes = [mesh]
	species.materials = [material]
	species.reach = reach
	return species
