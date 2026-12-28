class_name Layers
extends RefCounted

signal changed

enum Kind { ROUTES, SIGHT, WATCHED, GRID, NAMES, GRASS, TREES }

const NAMES: Array[String] = ["Routes", "Sight", "Watched", "Grid", "Names", "Grass", "Trees"]

var _shown: Array[bool] = [true, true, false, true, true, true, true]


func shows(layer: Kind) -> bool:
	return _shown[layer]


func switch(on: bool, layer: Kind) -> void:
	_shown[layer] = on
	changed.emit()
