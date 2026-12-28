class_name Sight


static func distance(hidden: float) -> float:
	return 2.0 + 43.0 * pow(1.0 - clampf(hidden, 0.0, 100.0) / 100.0, 1.35)


static func reach(hidden: float, keen: bool) -> float:
	return distance(hidden) * (GuardTuning.ALERT_SIGHT if keen else 1.0)


static func attention(off_centre: float) -> float:
	if off_centre > GuardTuning.PERIPHERY:
		return 0.0
	return GuardTuning.PERIPHERAL_SIGHT if off_centre > GuardTuning.FOCUS else 1.0


static func furthest(reaches: float, off_centre: float) -> float:
	return maxf(reaches * attention(off_centre), GuardTuning.TOUCH_SIGHT)


static func glimpses(eye: Vector3, feet: Vector3, heights: Vector3, physics: PhysicsWorld) -> bool:
	return (
		not physics.blocked(eye, feet + Vector3.UP * heights.x)
		or not physics.blocked(eye, feet + Vector3.UP * heights.y)
		or not physics.blocked(eye, feet + Vector3.UP * heights.z)
	)


static func perceive(from: Vector3, heading: float, keen: bool, target: Target, physics: PhysicsWorld) -> float:
	var away := Flat.distance(from, target.position)
	if away > GuardTuning.FURTHEST_SIGHT:
		return 0.0
	var off := absf(angle_difference(heading, Flat.yaw_of(target.position - from)))
	var range_here := furthest(reach(target.hidden, keen), off)
	if away > range_here:
		return 0.0
	var eye := from + Vector3.UP * GuardTuning.EYE
	var visible := 0
	for point in target.outline:
		if not physics.blocked(eye, point):
			visible += 1
	if visible == 0:
		return 0.0
	var shown := (visible - 1.0) / (target.outline.size() - 1.0)
	return lerpf(0.3, 1.0, clampf(1.0 - away / range_here, 0.0, 1.0)) * lerpf(0.45, 1.0, shown)
