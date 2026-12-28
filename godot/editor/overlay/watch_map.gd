class_name WatchMap
extends RefCounted

signal grown

const CELL := 2.0
const EVERY := 30
const BUDGET_USEC := 3000
const REDRAW_MSEC := 250

var texture: ImageTexture
var progress := 1.0

var _level: Level
var _physics: PhysicsWorld
var _onlooker: Onlooker
var _across: int
var _counts := PackedInt32Array()
var _marked := PackedInt32Array()
var _points := PackedVector3Array()
var _ground_known := false
var _tick := 0
var _guard := 0
var _pose := RoundPose.new()
var _drawn_at := 0


func _init(level: Level, physics: PhysicsWorld, onlooker: Onlooker) -> void:
	_level = level
	_physics = physics
	_onlooker = onlooker
	_across = int(level.half_size * 2.0 / CELL)
	texture = ImageTexture.create_from_image(Image.create_empty(_across, _across, false, Image.FORMAT_RF))
	_counts.resize(_across * _across)
	_marked.resize(_across * _across)
	_points.resize(_across * _across)
	forget_ground()


func forget_ground() -> void:
	_ground_known = false
	restart()


func restart() -> void:
	progress = 0.0
	_tick = 0
	_guard = 0
	_counts.fill(0)
	_marked.fill(-1)


func step() -> void:
	if progress >= 1.0:
		return
	if not _ground_known:
		_measure_ground()
	var until := Time.get_ticks_usec() + BUDGET_USEC
	while Time.get_ticks_usec() < until and _tick <= _level.length:
		if _guard < _level.guards.size():
			_look(_level.guards[_guard])
			_guard += 1
		else:
			_guard = 0
			_tick += EVERY
	progress = minf(1.0, float(_tick) / _level.length)
	if progress >= 1.0 or Time.get_ticks_msec() - _drawn_at > REDRAW_MSEC:
		_draw()


func share_at(at: Vector2) -> float:
	var cell := Vector2i(((at + Vector2.ONE * _level.half_size) / CELL).floor())
	if cell.clampi(0, _across - 1) != cell:
		return 0.0
	return float(_counts[cell.y * _across + cell.x]) / maxi(1, _tick / EVERY)


func _measure_ground() -> void:
	_ground_known = true
	for cell in _points.size():
		var x := (cell % _across + 0.5) * CELL - _level.half_size
		var z := (cell / _across + 0.5) * CELL - _level.half_size
		_points[cell] = Vector3(x, _level.stand_height(x, z) + _onlooker.height, z)


func _look(guard: GuardPost) -> void:
	guard.round.sample(_tick, _pose)
	if not _pose.on_duty:
		return
	var reach := _onlooker.reach
	var eye := _pose.position + Vector3.UP * GuardTuning.EYE
	var least := _cell(eye.x - reach, eye.z - reach)
	var most := _cell(eye.x + reach, eye.z + reach)
	for j in range(least.y, most.y + 1):
		for i in range(least.x, most.x + 1):
			var cell := j * _across + i
			if _marked[cell] == _tick:
				continue
			var point := _points[cell]
			var away := Vector2(point.x - eye.x, point.z - eye.z)
			var off := absf(angle_difference(_pose.heading, atan2(away.x, away.y)))
			if away.length() <= reach * Sight.attention(off) and not _physics.blocked(eye, point):
				_counts[cell] += 1
				_marked[cell] = _tick


func _cell(x: float, z: float) -> Vector2i:
	return Vector2i(int((x + _level.half_size) / CELL), int((z + _level.half_size) / CELL)).clampi(0, _across - 1)


func _draw() -> void:
	_drawn_at = Time.get_ticks_msec()
	var shares := PackedFloat32Array()
	shares.resize(_counts.size())
	var samples := float(maxi(1, _tick / EVERY))
	for cell in _counts.size():
		shares[cell] = _counts[cell] / samples
	texture.update(Image.create_from_data(_across, _across, false, Image.FORMAT_RF, shares.to_byte_array()))
	grown.emit()
