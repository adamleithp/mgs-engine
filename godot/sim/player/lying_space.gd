class_name LyingSpace
extends RefCounted

const FEELERS: Array[float] = [0.0, PlayerTuning.PRONE_PROBE + 0.06, -PlayerTuning.PRONE_PROBE - 0.06]
const HEADINGS_EACH_WAY := 8

var _physics: PhysicsWorld


func _init(physics: PhysicsWorld) -> void:
	_physics = physics


func fits(at: Vector3, facing: float) -> bool:
	var rise := _slope_along(at, facing)
	return (
		_physics.sphere_clear(_end(at, facing, 1.0, rise), PlayerTuning.PRONE_PROBE)
		and _physics.sphere_clear(_end(at, facing, -1.0, rise), PlayerTuning.PRONE_PROBE)
	)


func heading_near(at: Vector3, want: float) -> float:
	if fits(at, want):
		return want
	for i in range(1, HEADINGS_EACH_WAY + 1):
		for side: float in [1.0, -1.0]:
			var yaw := wrapf(want + side * i * PI / HEADINGS_EACH_WAY, -PI, PI)
			if fits(at, yaw):
				return yaw
	return NAN


func clamp_move(at: Vector3, facing: float, want: Vector3) -> Vector3:
	if want.x == 0.0 and want.z == 0.0:
		return want
	var rise := _slope_along(at, facing)
	for direction: float in [1.0, -1.0]:
		var end := _end(at, facing, direction, rise)
		if not _physics.sweep_sphere(end, PlayerTuning.PRONE_PROBE, Vector3(want.x, 0.0, want.z) * 1.5):
			continue
		var wall := _physics.sweep_normal
		if absf(wall.y) > 0.6:
			continue
		wall = Vector3(wall.x, 0.0, wall.z).normalized()
		want -= wall * minf(0.0, want.dot(wall))
	return want


func _end(at: Vector3, facing: float, direction: float, rise: float) -> Vector3:
	var along := Flat.heading(facing) * direction
	var end := at + along * PlayerTuning.PRONE_REACH
	var expected := at.y + rise * direction * PlayerTuning.PRONE_REACH
	var floor_height := -INF
	for extra in FEELERS:
		var level := expected + rise * direction * extra
		var from := end + along * extra
		var hit := _physics.ground(Vector3(from.x, level + 0.5, from.z), 1.3)
		if hit and hit.point.y < level + 0.42:
			floor_height = maxf(floor_height, hit.point.y)
	end.y = (expected if floor_height == -INF else floor_height) + PlayerTuning.PRONE_PROBE * 1.5
	return end


func _slope_along(at: Vector3, facing: float) -> float:
	var under := _physics.ground(at + Vector3.UP * 0.4, 1.2)
	if not under or under.normal.y <= 0.6:
		return 0.0
	return -under.normal.dot(Flat.heading(facing)) / under.normal.y
