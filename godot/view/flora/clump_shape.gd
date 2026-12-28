class_name ClumpShape
extends RefCounted

var blades: int
var segments: int
var height: float
var width: float
var spread: float
var seed_value: int
var base: Color
var tip: Color
var plume: Color
var has_plume: bool


static func tall_grass() -> ClumpShape:
	return _make([9, 3, 5], [0.98, 0.026, 0.26], ["6e6032", "c0a662", "d8c48c"])


static func reeds() -> ClumpShape:
	return _make([8, 3, 9], [1.35, 0.03, 0.22], ["4b5128", "8f9450", "6b4527"])


static func turf() -> ClumpShape:
	return _make([15, 2, 6], [0.17, 0.011, 0.26], ["7d7038", "a8995a"])


func from_afar(fewer: int) -> ClumpShape:
	var far := ClumpShape.new()
	far.blades = fewer
	far.segments = 2
	far.height = height
	far.width = width * sqrt(float(blades) / fewer) * 1.15
	far.spread = spread
	far.seed_value = seed_value
	far.base = base
	far.tip = tip
	far.plume = plume
	far.has_plume = has_plume
	return far


static func _make(counts: Array[int], sizes: Array[float], colours: Array[String]) -> ClumpShape:
	var shape := ClumpShape.new()
	shape.blades = counts[0]
	shape.segments = counts[1]
	shape.seed_value = counts[2]
	shape.height = sizes[0]
	shape.width = sizes[1]
	shape.spread = sizes[2]
	shape.base = Color(colours[0])
	shape.tip = Color(colours[1])
	shape.has_plume = colours.size() > 2
	if shape.has_plume:
		shape.plume = Color(colours[2])
	return shape
