class_name Flat


static func yaw_of(v: Vector3) -> float:
	return atan2(v.x, v.z)


static func heading(yaw: float) -> Vector3:
	return Vector3(sin(yaw), 0.0, cos(yaw))


static func distance(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()


static func length(v: Vector3) -> float:
	return Vector2(v.x, v.z).length()


static func damp(from: float, to: float, rate: float, dt: float) -> float:
	return lerpf(from, to, 1.0 - exp(-rate * dt))
