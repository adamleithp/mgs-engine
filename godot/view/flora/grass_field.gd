class_name GrassField
extends Node3D

const SHADER := preload("res://view/shaders/grass.gdshader")
const TILE := 14.0
const FAR_SHARE := 0.42
const FAR_FROM := 14.0
const TALLEST := 2.0


class Growth:
	var shape: ClumpShape
	var far_blades: int
	var spacing: float
	var reach: float
	var stiffness: float
	var seed_value: float
	var crop: GroundTextures.Crop


class Tile:
	var near: MultiMeshInstance3D
	var far: MultiMeshInstance3D
	var centre: Vector2


var _lots: Array[Tile] = []
var _reach: float


func _init(ground: GroundTextures, growth: Growth) -> void:
	_reach = growth.reach
	var material := ShaderMaterial.new()
	material.shader = SHADER
	material.set_shader_parameter("heights", ground.heights)
	material.set_shader_parameter("density", ground.density)
	material.set_shader_parameter("half_size", ground.half_size)
	material.set_shader_parameter("spacing", growth.spacing)
	material.set_shader_parameter("reach", growth.reach)
	material.set_shader_parameter("stiffness", growth.stiffness)
	material.set_shader_parameter("seed", growth.seed_value)
	material.set_shader_parameter("crop", growth.crop)
	var across := roundi(TILE / growth.spacing)
	var cells := _shuffled(across)
	var near := _grid(FloraMeshes.clump(growth.shape), cells, across, cells.size())
	var far := _grid(FloraMeshes.clump(growth.shape.from_afar(growth.far_blades)), cells, across, int(cells.size() * FAR_SHARE))
	var tiles := ceili(ground.half_size * 2.0 / TILE)
	for i in tiles:
		for j in tiles:
			var corner := Vector2(i, j) * TILE - Vector2.ONE * ground.half_size
			if ground.densest(Rect2(corner, Vector2.ONE * TILE), growth.crop) > 0.0:
				_lay(corner, near, far, material, ground.level)


func look_from(eye: Vector3) -> void:
	var from := Vector2(eye.x, eye.z)
	for tile in _lots:
		var away := maxf(0.0, tile.centre.distance_to(from) - TILE * 0.7)
		tile.near.visible = away < FAR_FROM
		tile.far.visible = away >= FAR_FROM and away < _reach


func _lay(corner: Vector2, near: MultiMesh, far: MultiMesh, material: ShaderMaterial, level: Level) -> void:
	var tile := Tile.new()
	tile.centre = corner + Vector2.ONE * TILE * 0.5
	tile.near = _spread(near, corner, material, level)
	tile.far = _spread(far, corner, material, level)
	_lots.append(tile)


func _spread(grid: MultiMesh, corner: Vector2, material: ShaderMaterial, level: Level) -> MultiMeshInstance3D:
	var spread := MultiMeshInstance3D.new()
	spread.multimesh = grid
	spread.material_override = material
	spread.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	spread.position = Vector3(corner.x, 0.0, corner.y)
	spread.custom_aabb = _bounds(corner, level)
	spread.visible = false
	add_child(spread)
	return spread


func _bounds(corner: Vector2, level: Level) -> AABB:
	var least := INF
	var most := -INF
	for i in 5:
		for j in 5:
			var ground := level.height(corner.x + i * TILE * 0.25, corner.y + j * TILE * 0.25)
			least = minf(least, ground)
			most = maxf(most, ground)
	return AABB(Vector3(-1.0, least - TALLEST, -1.0), Vector3(TILE + 2.0, most - least + TALLEST * 2.0, TILE + 2.0))


static func _shuffled(across: int) -> PackedInt32Array:
	var cells := PackedInt32Array(range(across * across))
	var random := SeededRandom.new(across)
	for i in range(cells.size() - 1, 0, -1):
		var j := int(random.next() * (i + 1))
		var held := cells[i]
		cells[i] = cells[j]
		cells[j] = held
	return cells


static func _grid(mesh: ArrayMesh, cells: PackedInt32Array, across: int, count: int) -> MultiMesh:
	var step := TILE / across
	var grid := MultiMesh.new()
	grid.transform_format = MultiMesh.TRANSFORM_3D
	grid.mesh = mesh
	grid.instance_count = count
	for i in count:
		var cell := cells[i]
		var at := Vector3((cell % across + 0.5) * step, 0.0, (cell / across + 0.5) * step)
		grid.set_instance_transform(i, Transform3D(Basis.IDENTITY, at))
	return grid
