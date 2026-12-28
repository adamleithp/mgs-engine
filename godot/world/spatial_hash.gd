class_name SpatialHash
extends RefCounted

const NOTHING: Array[Placement] = []

var _cell: float
var _cells: Dictionary[Vector2i, Array] = {}


func _init(cell: float) -> void:
	_cell = cell


func add(placed: Placement, reach: float) -> void:
	for cell in _touched(placed.at, reach):
		if not _cells.has(cell):
			var lot: Array[Placement] = []
			_cells[cell] = lot
		_cells[cell].append(placed)


func around(x: float, z: float) -> Array[Placement]:
	return _cells.get(Vector2i(floori(x / _cell), floori(z / _cell)), NOTHING)


func _touched(at: Vector2, reach: float) -> Array[Vector2i]:
	var least := Vector2i(((at - Vector2.ONE * reach) / _cell).floor())
	var most := Vector2i(((at + Vector2.ONE * reach) / _cell).floor())
	var cells: Array[Vector2i] = []
	for i in range(least.x, most.x + 1):
		for j in range(least.y, most.y + 1):
			cells.append(Vector2i(i, j))
	return cells
