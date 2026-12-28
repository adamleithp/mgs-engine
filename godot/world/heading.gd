class_name Heading


static func between(from: Vector2, to: Vector2) -> float:
	return atan2(to.x - from.x, to.y - from.y)


static func along(yaw: float) -> Vector2:
	return Vector2(sin(yaw), cos(yaw))


static func toward(from: float, to: float, most: float) -> float:
	return wrapf(from + clampf(angle_difference(from, to), -most, most), -PI, PI)
