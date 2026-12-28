class_name SheepTailor

const TUFTS := 88
const GOLDEN_ANGLE := 2.39996
const WOOL := Color("e6dcc4")
const FELT := Color("2b2622")


static func fleece() -> ArrayMesh:
	var random := SeededRandom.new(404)
	var tool := _begin()
	_ball(tool, WOOL, Vector3(0.38, 0.33, 0.58))
	for i in TUFTS:
		var y := 1.0 - (2.0 * (i + 0.5)) / TUFTS
		if y < -0.72:
			continue
		var around := i * GOLDEN_ANGLE
		var ring := sqrt(1.0 - y * y)
		var size := random.within(0.12, 0.18)
		var shade := WOOL.srgb_to_linear() * (0.72 + 0.22 * (y * 0.5 + 0.5) + random.next() * 0.12)
		var turned := Basis(Vector3.UP, random.next() * 6.0)
		_ball(tool, shade.linear_to_srgb(), Vector3.ONE * size, Vector3(cos(around) * ring * 0.4, y * 0.33, sin(around) * ring * 0.6), turned, 8)
	_ball(tool, WOOL, Vector3(0.09, 0.13, 0.09), Vector3(0.0, 0.08, -0.72), Basis.IDENTITY, 10)
	return tool.commit()


static func mask() -> ArrayMesh:
	var tool := _begin()
	_ball(tool, FELT, Vector3(0.165, 0.2, 0.2))
	_ball(tool, FELT, Vector3(0.105, 0.1, 0.17), Vector3(0.0, 0.02, 0.2))
	_ball(tool, Color("c98d7c"), Vector3(0.045, 0.022, 0.02), Vector3(0.0, 0.055, 0.365), Basis.IDENTITY, 10)
	for side: float in [1.0, -1.0]:
		var drooping := Basis(Vector3.BACK, side * -0.45)
		_ball(tool, FELT, Vector3(0.15, 0.035, 0.065), Vector3(side * 0.24, 0.12, 0.0), drooping, 10)
	_button(tool, 1.0, 0.05, Color("efe6cf"))
	_button(tool, -1.0, 0.034, Color("b5482f"))
	for i in 4:
		_ball(tool, WOOL, Vector3(0.075, 0.07, 0.08), Vector3([-0.11, -0.04, 0.04, 0.11][i] as float, 0.27 + (i % 2) * 0.02, 0.03), Basis.IDENTITY, 10)
	return tool.commit()


static func _button(tool: SurfaceTool, side: float, size: float, colour: Color) -> void:
	_ball(tool, colour, Vector3(size, size, size * 0.45), Vector3(side * 0.092, 0.155, 0.225), Basis(Vector3.UP, side * 0.35), 10)
	_ball(tool, Color("15120f"), Vector3(size * 0.3, size * 0.3, size * 0.5), Vector3(side * 0.1, 0.155, 0.245), Basis.IDENTITY, 6)


static func _begin() -> SurfaceTool:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	return tool


static func _ball(tool: SurfaceTool, colour: Color, radii: Vector3, at := Vector3.ZERO, turned := Basis.IDENTITY, sides := 18) -> void:
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = sides
	sphere.rings = maxi(3, sides / 2 - 1)
	var arrays := sphere.get_mesh_arrays()
	var colours := PackedColorArray()
	colours.resize((arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size())
	colours.fill(colour)
	arrays[Mesh.ARRAY_COLOR] = colours
	arrays[Mesh.ARRAY_TANGENT] = null
	arrays[Mesh.ARRAY_TEX_UV] = null
	var painted := ArrayMesh.new()
	painted.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	tool.append_from(painted, 0, Transform3D(turned * Basis.from_scale(radii), at))
