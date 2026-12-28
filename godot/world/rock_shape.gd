class_name RockShape

const POINTS := 26
const GOLDEN_ANGLE := 2.39996


static func points(prop: Prop) -> PackedVector3Array:
	var random := SeededRandom.new(prop.seed_value)
	var radius := prop.size.x * 0.5
	var squash := prop.size.y / prop.size.x
	var cloud := PackedVector3Array()
	for i in POINTS:
		var y := 1.0 - 2.0 * (i + 0.5) / POINTS
		var angle := i * GOLDEN_ANGLE + random.next() * 0.5
		var out := sqrt(1.0 - y * y)
		var reach := radius * (0.78 + random.next() * 0.32)
		cloud.append(Vector3(cos(angle) * out, y * squash, sin(angle) * out) * reach)
	return cloud
