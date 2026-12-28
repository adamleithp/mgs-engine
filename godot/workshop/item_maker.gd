class_name ItemMaker

const SIDES := 16
const BOTTLE: Array[Vector2] = [
	Vector2(0.0, -0.12), Vector2(0.036, -0.12), Vector2(0.038, -0.11), Vector2(0.038, 0.02), Vector2(0.03, 0.05),
	Vector2(0.014, 0.075), Vector2(0.013, 0.125), Vector2(0.016, 0.13), Vector2(0.0, 0.13),
]
const TIN: Array[Vector2] = [
	Vector2(0.0, -0.055), Vector2(0.038, -0.055), Vector2(0.04, -0.05), Vector2(0.037, -0.045),
	Vector2(0.037, 0.045), Vector2(0.04, 0.05), Vector2(0.038, 0.055), Vector2(0.0, 0.05),
]


static func rock() -> ArrayMesh:
	var random := SeededRandom.new(8)
	var sphere := SphereMesh.new()
	sphere.radius = 0.075
	sphere.height = 0.15
	sphere.radial_segments = 9
	sphere.rings = 5
	var arrays := sphere.get_mesh_arrays()
	var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var bumps: Dictionary[Vector3, float] = {}
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_smooth_group(-1)
	for corner in arrays[Mesh.ARRAY_INDEX] as PackedInt32Array:
		var point := points[corner]
		var bump := bumps.get_or_add(point.snappedf(0.001), random.within(0.8, 1.2)) as float
		tool.add_vertex(point * Vector3(1.15, 0.8, 1.0) * bump)
	return _finished(tool, _material("8f8b80", 0.95))


static func brick() -> ArrayMesh:
	var box := BoxMesh.new()
	box.size = Vector3(0.22, 0.075, 0.105)
	var tool := SurfaceTool.new()
	tool.append_from(box, 0, Transform3D.IDENTITY)
	return _finished(tool, _material("7a4334", 0.95))


static func bottle() -> ArrayMesh:
	var glass := _material("3f6a4a", 0.12, 0.1)
	glass.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glass.albedo_color.a = 0.86
	return _finished(_turned(BOTTLE), glass)


static func tin() -> ArrayMesh:
	return _finished(_turned(TIN), _material("c3c0b4", 0.35, 0.75))


static func _turned(outline: Array[Vector2]) -> SurfaceTool:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_smooth_group(0)
	for i in outline.size() - 1:
		for side in SIDES:
			var lower := _around(outline[i], side)
			var lower_next := _around(outline[i], side + 1)
			var upper := _around(outline[i + 1], side)
			var upper_next := _around(outline[i + 1], side + 1)
			for corner: Vector3 in [lower, upper, upper_next, lower, upper_next, lower_next]:
				tool.add_vertex(corner)
	return tool


static func _around(point: Vector2, side: int) -> Vector3:
	var angle := TAU * (side % SIDES) / SIDES
	return Vector3(cos(angle) * point.x, point.y, sin(angle) * point.x)


static func _finished(tool: SurfaceTool, material: Material) -> ArrayMesh:
	tool.generate_normals()
	tool.index()
	var mesh := tool.commit()
	mesh.surface_set_material(0, material)
	return mesh


static func _material(colour: String, roughness: float, metalness := 0.0) -> StandardMaterial3D:
	var made := StandardMaterial3D.new()
	made.albedo_color = Color(colour)
	made.roughness = roughness
	made.metallic = metalness
	return made
