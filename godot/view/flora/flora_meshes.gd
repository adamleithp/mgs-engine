class_name FloraMeshes

const FRONDS := 9
const TIERS := 13


static func clump(shape: ClumpShape) -> ArrayMesh:
	var random := SeededRandom.new(shape.seed_value)
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_normal(Vector3.UP)
	var first := 0
	for blade in shape.blades:
		var root := Heading.along(random.next() * TAU) * sqrt(random.next()) * shape.spread
		var face := Heading.along(random.next() * TAU)
		var lean := (0.12 + random.next() * 0.4) * shape.height
		var leaning := Heading.along(random.next() * TAU)
		var tall := shape.height * random.within(0.65, 1.1)
		var wide := shape.width * random.within(0.7, 1.3)
		var shade := random.within(0.75, 1.15)
		for segment in shape.segments + 1:
			var t := float(segment) / shape.segments
			var seeded := shape.has_plume and blade % 3 == 0 and t > 0.6
			var half := wide * (1.0 - t * 0.75) * 0.5 * (1.7 if seeded else 1.0)
			var colour := shape.base.lerp(shape.plume if seeded else shape.tip, t) * shade
			tool.set_color(Color(colour.r, colour.g, colour.b).srgb_to_linear())
			for side: float in [0.0] if segment == shape.segments else [-1.0, 1.0]:
				var at := root + leaning * lean * t * t + face * half * side
				tool.add_vertex(Vector3(at.x, tall * t * (1.0 - 0.1 * t), at.y))
		for segment in shape.segments:
			var i := first + segment * 2
			for index: int in [i, i + 1, i + 2]:
				tool.add_index(index)
			if segment < shape.segments - 1:
				for index: int in [i + 1, i + 3, i + 2]:
					tool.add_index(index)
		first += shape.segments * 2 + 1
	return tool.commit()


static func bush(seed_value: int, height: float, width: float, cards: int, tint: Color) -> ArrayMesh:
	var random := SeededRandom.new(seed_value)
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in cards:
		var angle := float(i) / cards * PI * 6.0 + random.next()
		var out := sqrt(random.next()) * width * 0.62
		var wide := width * random.within(0.75, 1.15)
		var tall := height * random.within(0.6, 1.02) * (1.0 - out / width * 0.4)
		var turned := Basis(Vector3.UP, angle + random.next() - 0.5) * Basis(Vector3.RIGHT, out / width * 0.75)
		var at := Vector3(sin(angle) * out, 0.0, cos(angle) * out)
		_card(tool, 2, func(u: float, v: float) -> Vector3: return at + turned * Vector3((u - 0.5) * wide, (v - 0.02) * tall, 0.0),
			func(p: Vector3) -> Color: return (tint * lerpf(0.5, 1.0, clampf(p.y / height, 0.0, 1.0))),
			func(p: Vector3) -> Vector3: return Vector3(p.x / width, 0.5 + clampf(p.y / height, 0.0, 1.0) * 0.8, p.z / width).normalized())
	return tool.commit()


static func fern(seed_value: int) -> ArrayMesh:
	var random := SeededRandom.new(seed_value)
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in FRONDS:
		var length := random.within(0.75, 1.05)
		var turned := Basis(Vector3.UP, float(i) / FRONDS * TAU + random.next() * 0.4)
		_card(tool, 5, func(u: float, v: float) -> Vector3: return turned * Vector3((u - 0.5) * 0.42, sin(v * 2.1) * 0.5 * length, v * length * 0.85),
			func(p: Vector3) -> Color:
				var t := minf(1.0, Vector2(p.x, p.z).length())
				return Color(0.75 + t * 0.6, 0.78 + t * 0.5, 0.6 + t * 0.2),
			func(_p: Vector3) -> Vector3: return Vector3.UP)
	return tool.commit()


static func crown(seed_value: int) -> ArrayMesh:
	var random := SeededRandom.new(seed_value)
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for tier in TIERS:
		var t := float(tier) / (TIERS - 1)
		var reach := lerpf(2.45, 0.5, pow(t, 0.85)) * random.within(0.9, 1.1)
		var branches := roundi(lerpf(9.0, 4.0, t))
		for i in branches:
			var turned := (
				Basis(Vector3.UP, (i + random.next() * 0.7) / branches * TAU + tier * 1.9)
				* Basis(Vector3.BACK, random.spread(0.5))
				* Basis(Vector3.RIGHT, 0.12 - t * 0.35 + random.spread(0.3))
			)
			var at := Vector3(0.0, lerpf(3.1, 9.2, t) + random.spread(0.25), 0.0)
			_card(tool, 2, func(u: float, v: float) -> Vector3:
				var along := 1.0 - v
				var side := (u - 0.5) * reach * 0.95
				return at + turned * Vector3(side, -along * along * reach * 0.42 - absf(side) * 0.22, along * reach + 0.05),
				func(p: Vector3) -> Color:
					var light := lerpf(0.42, 1.15, minf(1.0, Vector2(p.x, p.z).length() * 0.5)) * random.within(0.85, 1.15)
					return Color(light, light, light * 0.92),
				func(p: Vector3) -> Vector3: return Vector3(p.x, (p.y - 5.0) * 0.35 + 1.1, p.z).normalized())
	return tool.commit()


static func trunk() -> ArrayMesh:
	var rod := CylinderMesh.new()
	rod.top_radius = 0.05
	rod.bottom_radius = 0.3
	rod.height = 9.6
	rod.radial_segments = 8
	rod.rings = 1
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.append_from(rod, 0, Transform3D(Basis.IDENTITY, Vector3.UP * 4.4))
	return tool.commit()


static func _card(tool: SurfaceTool, segments: int, place: Callable, colour: Callable, normal: Callable) -> void:
	for segment in segments:
		var low := float(segment) / segments
		var high := float(segment + 1) / segments
		for corner: Vector2 in [Vector2(0, low), Vector2(1, low), Vector2(1, high), Vector2(0, low), Vector2(1, high), Vector2(0, high)]:
			var at: Vector3 = place.call(corner.x, corner.y)
			tool.set_uv(Vector2(corner.x, 1.0 - corner.y))
			tool.set_color(colour.call(at) as Color)
			tool.set_normal(normal.call(at) as Vector3)
			tool.add_vertex(at)
