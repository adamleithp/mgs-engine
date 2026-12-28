class_name Tube

const SIDES := 28
const LENGTHS := 8


static func add(kit: PropKit, outer: String, inner: String, rim: String, ragged: Callable, wobble: Callable) -> void:
	var radius := kit.half.y
	kit.add(outer, _wall(kit.half.x, radius, 1.0, 1.0, ragged, wobble))
	kit.add(inner, _wall(kit.half.x, radius - PropKind.PIPE_WALL, 0.6, -1.0, ragged, wobble))
	for end in PropKit.ENDS:
		kit.add(rim, _rim(kit.half.x, radius, end, ragged))


static func _wall(half_length: float, radius: float, roughness: float, outward: float, ragged: Callable, wobble: Callable) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for ring in LENGTHS + 1:
		var share := ring * 2.0 / LENGTHS - 1.0
		for side in SIDES + 1:
			var angle := side * TAU / SIDES
			var x := share * half_length
			if absf(share) == 1.0:
				x *= ragged.call(angle) as float
			var reach := radius * (1.0 + (wobble.call(x, angle) as float) * roughness)
			var direction := Vector3(0.0, sin(angle), cos(angle))
			tool.set_normal(direction * outward)
			tool.add_vertex(Vector3(x, 0.0, 0.0) + direction * reach)
	for ring in LENGTHS:
		for side in SIDES:
			var a := ring * (SIDES + 1) + side
			var b := a + SIDES + 1
			for index: int in [a, a + 1, b, b, a + 1, b + 1] if outward > 0.0 else [a, b, a + 1, b, b + 1, a + 1]:
				tool.add_index(index)
	return tool.commit()


static func _rim(half_length: float, radius: float, end: float, ragged: Callable) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_normal(Vector3(end, 0.0, 0.0))
	for side in SIDES + 1:
		var angle := side * TAU / SIDES
		var x := end * half_length * (ragged.call(angle) as float)
		for reach: float in [radius - PropKind.PIPE_WALL, radius]:
			tool.add_vertex(Vector3(x, sin(angle) * reach, cos(angle) * reach))
	for side in SIDES:
		var a := side * 2
		for index: int in [a, a + 1, a + 2, a + 2, a + 1, a + 3] if end < 0.0 else [a, a + 2, a + 1, a + 2, a + 3, a + 1]:
			tool.add_index(index)
	return tool.commit()
