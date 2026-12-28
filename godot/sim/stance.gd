class_name Stance

enum Kind { STAND, CROUCH, PRONE }

const NAMES: Array[StringName] = [&"stand", &"crouch", &"prone"]


static func by_lowness(lowness: float, values: Vector3) -> float:
	if lowness <= 1.0:
		return lerpf(values.x, values.y, maxf(lowness, 0.0))
	return lerpf(values.y, values.z, minf(lowness - 1.0, 1.0))


static func stride_length(lowness: float, speed: float) -> float:
	return by_lowness(lowness, Vector3(0.75 + 0.475 * speed, 0.6 + 0.45 * speed, 0.95))
