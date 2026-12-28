class_name Clay
extends RefCounted

const LOW := Vector3(-0.68, -0.03, -0.33)
const SPAN := Vector3(1.375, 1.8875, 0.6)
const REACH := 0.045
const EMPTY := 0.2
const LOOSE_CLOTH := 0.03
const SOLE := 0.004
const CORNERS: Array[Vector3i] = [
	Vector3i(0, 0, 0), Vector3i(1, 0, 0), Vector3i(0, 1, 0), Vector3i(1, 1, 0),
	Vector3i(0, 0, 1), Vector3i(1, 0, 1), Vector3i(0, 1, 1), Vector3i(1, 1, 1),
]
const EDGES: Array[Vector2i] = [
	Vector2i(0, 1), Vector2i(0, 2), Vector2i(0, 4), Vector2i(1, 3), Vector2i(1, 5), Vector2i(2, 3),
	Vector2i(2, 6), Vector2i(3, 7), Vector2i(4, 5), Vector2i(4, 6), Vector2i(5, 7), Vector2i(6, 7),
]

var points := PackedVector3Array()
var triangles := PackedInt32Array()

var _grain: float
var _size: Vector3i
var _field := PackedFloat32Array()
var _point_at := PackedInt32Array()


func _init(grain: float) -> void:
	_grain = grain
	_size = Vector3i((SPAN / grain).ceil())
	_field.resize(_size.x * _size.y * _size.z)
	_field.fill(EMPTY)


func add(lump: Lump) -> void:
	var around := lump.bounds().grow(maxf(REACH, _grain * 2.0))
	var from := Vector3i(((around.position - LOW) / _grain).floor()).max(Vector3i.ZERO)
	var to := Vector3i(((around.end - LOW) / _grain).ceil()).min(_size - Vector3i.ONE)
	for k in range(from.z, to.z + 1):
		for j in range(from.y, to.y + 1):
			for i in range(from.x, to.x + 1):
				_blend(lump, i, j, k)


func flatten_soles() -> void:
	for j in _size.y:
		var height := LOW.y + j * _grain
		if height >= 0.02:
			return
		for k in _size.z:
			for i in _size.x:
				var cell := _index(i, j, k)
				_field[cell] = maxf(_field[cell], SOLE - height)


func harden() -> void:
	_point_at.resize(_field.size())
	_point_at.fill(-1)
	for k in _size.z - 1:
		for j in _size.y - 1:
			for i in _size.x - 1:
				_place_point(i, j, k)
	for k in range(1, _size.z - 1):
		for j in range(1, _size.y - 1):
			for i in range(1, _size.x - 1):
				_stretch_skin(i, j, k)


func _index(i: int, j: int, k: int) -> int:
	return (k * _size.y + j) * _size.x + i


func _blend(lump: Lump, i: int, j: int, k: int) -> void:
	var cell := _index(i, j, k)
	var p := LOW + Vector3(i, j, k) * _grain
	var there := _field[cell]
	var distance := lump.distance(p)
	if lump.carves:
		_field[cell] = maxf(there, -distance)
		return
	if lump.melt > LOOSE_CLOTH:
		distance += Crumple.at(p)
	var blend := maxf(lump.melt - absf(there - distance), 0.0) / lump.melt
	_field[cell] = minf(there, distance) - blend * blend * lump.melt * 0.25


func _place_point(i: int, j: int, k: int) -> void:
	var value := PackedFloat32Array()
	var inside := 0
	for corner in CORNERS:
		var there := _field[_index(i + corner.x, j + corner.y, k + corner.z)]
		value.append(there)
		if there < 0.0:
			inside += 1
	if inside == 0 or inside == CORNERS.size():
		return
	var sum := Vector3.ZERO
	var crossings := 0
	for edge in EDGES:
		var a := value[edge.x]
		var b := value[edge.y]
		if (a < 0.0) == (b < 0.0):
			continue
		sum += Vector3(CORNERS[edge.x]).lerp(Vector3(CORNERS[edge.y]), a / (a - b))
		crossings += 1
	_point_at[_index(i, j, k)] = points.size()
	points.append(LOW + (Vector3(i, j, k) + sum / crossings) * _grain)


func _stretch_skin(i: int, j: int, k: int) -> void:
	var here := _field[_index(i, j, k)] < 0.0
	var o := _point_at[_index(i, j, k)]
	if here != (_field[_index(i + 1, j, k)] < 0.0):
		_add_square(_point_at[_index(i, j - 1, k - 1)], _point_at[_index(i, j, k - 1)], o, _point_at[_index(i, j - 1, k)], here)
	if here != (_field[_index(i, j + 1, k)] < 0.0):
		_add_square(_point_at[_index(i - 1, j, k - 1)], _point_at[_index(i - 1, j, k)], o, _point_at[_index(i, j, k - 1)], here)
	if here != (_field[_index(i, j, k + 1)] < 0.0):
		_add_square(_point_at[_index(i - 1, j - 1, k)], _point_at[_index(i, j - 1, k)], o, _point_at[_index(i - 1, j, k)], here)


func _add_square(a: int, b: int, c: int, d: int, outward: bool) -> void:
	if outward:
		triangles.append_array([a, c, b, a, d, c])
	else:
		triangles.append_array([a, b, c, a, c, d])
