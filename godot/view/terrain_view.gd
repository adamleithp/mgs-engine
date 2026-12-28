class_name TerrainView
extends Node3D

const SHADER := preload("res://view/shaders/terrain.gdshader")


func _init(ground: GroundTextures) -> void:
	var terrain := ground.level.terrain
	var material := PropMaterials.textured(SHADER)
	material.set_shader_parameter("soft_cover", ground.soft_cover)
	material.set_shader_parameter("hard_cover", ground.hard_cover)
	material.set_shader_parameter("half_size", ground.half_size)
	_add(sheet(terrain.half_size, terrain.cells, terrain.heights), material)
	_add(sheet(terrain.skirt_half_size, terrain.skirt_cells, terrain.skirt), material)


func _add(mesh: ArrayMesh, material: Material) -> void:
	var view := MeshInstance3D.new()
	view.mesh = mesh
	view.material_override = material
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(view)


static func sheet(half: float, cells: int, heights: PackedFloat32Array) -> ArrayMesh:
	var row := cells + 1
	var step := half * 2.0 / cells
	var points := PackedVector3Array()
	var normals := PackedVector3Array()
	var indices := PackedInt32Array()
	points.resize(row * row)
	normals.resize(row * row)
	for j in row:
		for i in row:
			var at := j * row + i
			var left := heights[at - 1 if i > 0 else at]
			var right := heights[at + 1 if i < cells else at]
			var up := heights[at - row if j > 0 else at]
			var down := heights[at + row if j < cells else at]
			points[at] = Vector3(i * step - half, heights[at], j * step - half)
			normals[at] = Vector3(left - right, step * 2.0, up - down).normalized()
	for j in cells:
		for i in cells:
			var at := j * row + i
			indices.append_array([at, at + 1, at + row, at + 1, at + row + 1, at + row])
	var surface := []
	surface.resize(Mesh.ARRAY_MAX)
	surface[Mesh.ARRAY_VERTEX] = points
	surface[Mesh.ARRAY_NORMAL] = normals
	surface[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, surface)
	return mesh
