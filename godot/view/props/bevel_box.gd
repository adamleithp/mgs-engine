class_name BevelBox

const CORNERS: Array[Vector3] = [Vector3(-1, -1, 0), Vector3(-1, 1, 0), Vector3(1, 1, 0), Vector3(1, -1, 0)]


static func mesh(size: Vector3, bevel: float) -> ArrayMesh:
	var half := size * 0.5
	var inner := (half - Vector3.ONE * bevel).max(Vector3.ZERO)
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for axis in 3:
		for side: float in [-1.0, 1.0]:
			_face(tool, axis, side, half, inner)
	for axis in 3:
		for a: float in [-1.0, 1.0]:
			for b: float in [-1.0, 1.0]:
				_edge(tool, axis, a, b, half, inner)
	for x: float in [-1.0, 1.0]:
		for y: float in [-1.0, 1.0]:
			for z: float in [-1.0, 1.0]:
				_corner(tool, Vector3(x, y, z), half, inner)
	tool.index()
	return tool.commit()


static func _face(tool: SurfaceTool, axis: int, side: float, half: Vector3, inner: Vector3) -> void:
	var outward := _along(axis, side)
	var points: Array[Vector3] = []
	for corner in CORNERS:
		var point := Vector3.ZERO
		point[axis] = side * half[axis]
		point[(axis + 1) % 3] = corner.x * inner[(axis + 1) % 3]
		point[(axis + 2) % 3] = corner.y * inner[(axis + 2) % 3]
		points.append(point)
	_quad(tool, points, [outward, outward, outward, outward])


static func _edge(tool: SurfaceTool, axis: int, a: float, b: float, half: Vector3, inner: Vector3) -> void:
	var first := (axis + 1) % 3
	var second := (axis + 2) % 3
	var points: Array[Vector3] = []
	var normals: Array[Vector3] = []
	for step: Vector2 in [Vector2(-1, 0), Vector2(1, 0), Vector2(1, 1), Vector2(-1, 1)]:
		var point := Vector3.ZERO
		point[axis] = step.x * inner[axis]
		point[first] = a * (half[first] if step.y == 0.0 else inner[first])
		point[second] = b * (inner[second] if step.y == 0.0 else half[second])
		points.append(point)
		normals.append(_along(first, a) if step.y == 0.0 else _along(second, b))
	_quad(tool, points, normals)


static func _corner(tool: SurfaceTool, sign: Vector3, half: Vector3, inner: Vector3) -> void:
	var points: Array[Vector3] = []
	var normals: Array[Vector3] = []
	for axis in 3:
		var point := inner * sign
		point[axis] = half[axis] * sign[axis]
		points.append(point)
		normals.append(_along(axis, sign[axis]))
	_triangle(tool, points, normals, 0, 1, 2)


static func _along(axis: int, side: float) -> Vector3:
	var direction := Vector3.ZERO
	direction[axis] = side
	return direction


static func _quad(tool: SurfaceTool, points: Array[Vector3], normals: Array[Vector3]) -> void:
	_triangle(tool, points, normals, 0, 1, 2)
	_triangle(tool, points, normals, 0, 2, 3)


static func _triangle(tool: SurfaceTool, points: Array[Vector3], normals: Array[Vector3], a: int, b: int, c: int) -> void:
	var outward := normals[a] + normals[b] + normals[c]
	var wound := (points[b] - points[a]).cross(points[c] - points[a]).dot(outward) < 0.0
	for i: int in [a, b, c] if wound else [a, c, b]:
		tool.set_normal(normals[i])
		tool.add_vertex(points[i])
