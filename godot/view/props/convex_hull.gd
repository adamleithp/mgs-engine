class_name ConvexHull

const FLAT := 0.0001


static func mesh(points: PackedVector3Array) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var count := points.size()
	for a in count - 2:
		for b in range(a + 1, count - 1):
			for c in range(b + 1, count):
				var normal := _outward(points, a, b, c)
				if normal == Vector3.ZERO:
					continue
				var wound := (points[b] - points[a]).cross(points[c] - points[a]).dot(normal) < 0.0
				tool.set_normal(normal)
				for corner: int in [a, b, c] if wound else [a, c, b]:
					tool.add_vertex(points[corner])
	tool.index()
	return tool.commit()


static func _outward(points: PackedVector3Array, a: int, b: int, c: int) -> Vector3:
	var origin := points[a]
	var normal := (points[b] - origin).cross(points[c] - origin).normalized()
	var side := 0.0
	for point in points:
		var above := normal.dot(point - origin)
		if absf(above) < FLAT:
			continue
		if side == 0.0:
			side = signf(above)
		elif signf(above) != side:
			return Vector3.ZERO
	return normal * -side
