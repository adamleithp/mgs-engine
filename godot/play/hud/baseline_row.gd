class_name BaselineRow
extends Container

const GAP := 6.0


func _notification(what: int) -> void:
	if what != NOTIFICATION_SORT_CHILDREN:
		return
	var baseline := _reach(_ascent)
	var along := 0.0
	for word: Label in get_children():
		var room := word.get_combined_minimum_size()
		fit_child_in_rect(word, Rect2(Vector2(along, baseline - _ascent(word)), room))
		along += room.x + GAP


func _get_minimum_size() -> Vector2:
	var width := -GAP
	for word: Label in get_children():
		width += word.get_combined_minimum_size().x + GAP
	return Vector2(maxf(width, 0.0), _reach(_ascent) + _reach(_descent))


func _reach(measure: Callable) -> float:
	var furthest := 0.0
	for word: Label in get_children():
		var reach: float = measure.call(word)
		furthest = maxf(furthest, reach)
	return furthest


func _ascent(word: Label) -> float:
	return word.get_theme_font("font").get_ascent(word.get_theme_font_size("font_size"))


func _descent(word: Label) -> float:
	return word.get_theme_font("font").get_descent(word.get_theme_font_size("font_size"))
