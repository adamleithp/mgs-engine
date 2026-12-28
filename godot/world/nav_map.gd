class_name NavMap
extends RefCounted

const CELL := 0.8
const CLEARANCE := 0.45
const APRON := CELL
const HEADROOM := 1.8
const STEP_UP := 0.3
const EDGE_DROP := 0.4
const MAX_SLOPE := 0.9
const MAP_EDGE := 5.0
const LONGEST_SHORTCUT := 24
const SEARCH_RINGS := 8

var _level: Level
var _half: float
var _across: int
var _grid := AStarGrid2D.new()


func _init(level: Level) -> void:
	_level = level
	_half = level.half_size
	_across = int(_half * 2.0 / CELL)
	_grid.region = Rect2i(0, 0, _across, _across)
	_grid.cell_size = Vector2.ONE * CELL
	_grid.offset = Vector2.ONE * (CELL * 0.5 - _half)
	_grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	_grid.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	_grid.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	_grid.update()
	refresh(Rect2(-_half, -_half, _half * 2.0, _half * 2.0))


func refresh(area: Rect2) -> bool:
	var differs := false
	var least := _cell_of(area.position)
	var most := _cell_of(area.end)
	for j in range(least.y, most.y + 1):
		for i in range(least.x, most.x + 1):
			var cell := Vector2i(i, j)
			var solid := not _is_open(_grid.get_point_position(cell))
			if solid != _grid.is_point_solid(cell):
				_grid.set_point_solid(cell, solid)
				differs = true
	return differs


func walkable(x: float, z: float) -> bool:
	return not _grid.is_point_solid(_cell_of(Vector2(x, z)))


func nearest(p: Vector2) -> Vector2:
	var centre := _cell_of(p)
	for ring in SEARCH_RINGS + 1:
		var best := Vector2.INF
		for cell in _ring(centre, ring):
			if not _grid.is_in_boundsv(cell) or _grid.is_point_solid(cell):
				continue
			var found := _grid.get_point_position(cell)
			if found.distance_squared_to(p) < best.distance_squared_to(p):
				best = found
		if best != Vector2.INF:
			return best
	return Vector2.INF


func path(from: Vector2, to: Vector2) -> PackedVector2Array:
	var start := nearest(from)
	var goal := nearest(to)
	if start == Vector2.INF or goal == Vector2.INF:
		return PackedVector2Array()
	if _straight(from, to):
		return PackedVector2Array([from, to])
	var steps := _grid.get_point_path(_cell_of(start), _cell_of(goal))
	if steps.is_empty():
		return steps
	if walkable(from.x, from.y):
		steps[0] = from
	if walkable(to.x, to.y):
		steps[steps.size() - 1] = to
	var way := _shorten(steps)
	if way[0] != from:
		way.insert(0, from)
	if way[-1] != to:
		way.append(to)
	return way


func _is_open(at: Vector2) -> bool:
	if maxf(absf(at.x), absf(at.y)) > _half - MAP_EDGE:
		return false
	var ground := _level.height(at.x, at.y)
	var on_floor := false
	for placed in _level.props_around(at.x, at.y):
		var prop := placed as Prop
		if not prop.covers(at.x, at.y, APRON if prop.made_as.role == PropKind.Role.FLOOR else CLEARANCE):
			continue
		var base := _level.height(prop.x, prop.z)
		var top := base + prop.top
		if prop.made_as.role == PropKind.Role.FLOOR:
			var inside := prop.covers(at.x, at.y, 0.0)
			on_floor = on_floor or inside
			if not inside and absf(top - ground) > EDGE_DROP:
				return false
		elif top >= ground + STEP_UP and base + prop.bottom <= ground + HEADROOM:
			return false
	return on_floor or _level.slope(at.x, at.y) < MAX_SLOPE


func _ring(centre: Vector2i, ring: int) -> Array[Vector2i]:
	if ring == 0:
		return [centre]
	var cells: Array[Vector2i] = []
	for along in range(-ring, ring):
		cells.append(centre + Vector2i(along, -ring))
		cells.append(centre + Vector2i(ring, along))
		cells.append(centre + Vector2i(-along, ring))
		cells.append(centre + Vector2i(-ring, -along))
	return cells


func _shorten(steps: PackedVector2Array) -> PackedVector2Array:
	var kept := PackedVector2Array([steps[0]])
	var here := 0
	while here < steps.size() - 1:
		var next := here + 1
		for ahead in range(mini(here + LONGEST_SHORTCUT, steps.size() - 1), here + 1, -1):
			if _straight(steps[here], steps[ahead]):
				next = ahead
				break
		kept.append(steps[next])
		here = next
	return kept


func _straight(from: Vector2, to: Vector2) -> bool:
	var checks := maxi(1, ceili(from.distance_to(to) / (CELL * 0.4)))
	for check in checks + 1:
		var at := from.lerp(to, float(check) / checks)
		if not walkable(at.x, at.y):
			return false
	return true


func _cell_of(p: Vector2) -> Vector2i:
	var cell := Vector2i(((p + Vector2.ONE * _half) / CELL).floor())
	return cell.clampi(0, _across - 1)
