class_name Field
extends RefCounted

const HALF := 40
const COVER_CELLS := 4

var level: Level
var spawn := Checkpoint.new()
var _heights := PackedFloat32Array()
var _covers := PackedByteArray()
var _contents: Array[Placement] = []


func _init() -> void:
	_shape(func(_z: float) -> float: return 0.0)
	for cell in COVER_CELLS * COVER_CELLS:
		_covers.append_array([255, 0, 0, 0, 0, 0, 0, 0])
	spawn.id = Checkpoint.START
	var goal := Place.new()
	goal.id = Place.GOAL
	goal.radius = 1.0
	goal.move_to(Vector2(30.0, 30.0))
	_contents = [spawn, goal]


func sloping(steepness: float) -> Field:
	return _shape(func(z: float) -> float: return z * steepness)


func rolling(size: float) -> Field:
	return _shape(func(z: float) -> float: return sin(z * 0.3) * size)


func overgrown() -> Field:
	for cell in COVER_CELLS * COVER_CELLS:
		_covers[cell * TerrainMap.COVERS + TerrainMap.Cover.TALL_GRASS] = 255
	return self


func carry(items: Dictionary[String, int]) -> Field:
	spawn.carrying = items
	return self


func with(placed: Placement) -> Field:
	placed.id = "placed-%d" % _contents.size()
	_contents.append(placed)
	return self


func post(at: Vector2, faces: float) -> Field:
	var guard := GuardPost.new()
	guard.name = "Guard"
	guard.move_to(at)
	guard.stops = [Stop.from({x = at.x, z = at.y, arrives = 0, holds = 0, faces = faces, sweeps = false})]
	return with(guard)


func open() -> Level:
	var terrain := TerrainMap.new()
	terrain.half_size = HALF
	terrain.cells = HALF * 2
	terrain.heights = _heights
	terrain.cover_cells = COVER_CELLS
	terrain.covers = _covers
	level = Level.new()
	level.length = LevelClock.TICKS_PER_MINUTE
	level.sun = Vector3(0.6, 0.8, 0.0)
	level.open(terrain, _contents)
	return level


func _shape(height: Callable) -> Field:
	_heights.clear()
	for z in range(-HALF, HALF + 1):
		for x in range(-HALF, HALF + 1):
			var rise: float = height.call(float(z))
			_heights.append(rise)
	return self
