class_name GridRef

const SQUARE := 10
const LETTERS := 26


static func text(level: Level, at: Vector2) -> String:
	return "%s-%s" % [level.code, square_and_metre(level.half_size, at)]


static func square_and_metre(half_size: float, at: Vector2) -> String:
	var most := int(half_size * 2.0) - 1
	var x := clampi(floori(at.x + half_size), 0, most)
	var z := clampi(floori(at.y + half_size), 0, most)
	return "%s%d.%d%d" % [column(x / SQUARE), z / SQUARE + 1, x % SQUARE, z % SQUARE]


static func column(index: int) -> String:
	var letters := ""
	var left := index
	while left >= 0:
		letters = char(65 + left % LETTERS) + letters
		left = left / LETTERS - 1
	return letters


static func parse(half_size: float, written: String) -> Vector2:
	var pattern := RegEx.create_from_string("^(?:[A-Za-z]+-)?([A-Za-z]{1,2})(\\d{1,2})(?:\\.(\\d)(\\d))?$")
	var found := pattern.search(written.strip_edges())
	if not found:
		return Vector2.INF
	var square := Vector2(_column_index(found.get_string(1).to_upper()), int(found.get_string(2)) - 1) * SQUARE
	var inside := Vector2.ONE * SQUARE * 0.5
	if found.get_string(3):
		inside = Vector2(int(found.get_string(3)) + 0.5, int(found.get_string(4)) + 0.5)
	var at := square + inside
	var size := half_size * 2.0
	return at - Vector2.ONE * half_size if Rect2(0.0, 0.0, size, size).has_point(at) else Vector2.INF


static func _column_index(letters: String) -> int:
	var index := 0
	for letter in letters:
		index = index * LETTERS + letter.unicode_at(0) - 64
	return index - 1
