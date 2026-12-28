class_name Crumple

const WORD := 0xffffffff
const DEPTH := 0.0028


static func at(p: Vector3) -> float:
	var folds := _noise(Vector2(p.x * 16.0 + 9.0, p.z * 16.0 + p.y * 9.0))
	return DEPTH * sin(p.y * 38.0 + (p.x + p.z) * 25.0 + folds * 9.0)


static func _noise(at_point: Vector2) -> float:
	var cell := Vector2i(at_point.floor())
	var within := at_point - Vector2(cell)
	var u := within.x * within.x * (3.0 - 2.0 * within.x)
	var v := within.y * within.y * (3.0 - 2.0 * within.y)
	var near := lerpf(_scatter(cell.x, cell.y), _scatter(cell.x + 1, cell.y), u)
	var far := lerpf(_scatter(cell.x, cell.y + 1), _scatter(cell.x + 1, cell.y + 1), u)
	return lerpf(near, far, v)


static func _scatter(x: int, y: int) -> float:
	var h := (x * 374761393 + y * 668265263) & WORD
	h = ((h ^ (h >> 13)) * 1274126177) & WORD
	return float((h ^ (h >> 16)) & WORD) / 4294967296.0
