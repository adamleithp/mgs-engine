class_name TerrainMap
extends Resource

enum Cover { GRASS, LEAVES, MUD, GRAVEL, ROCK, CONCRETE, TALL_GRASS, REEDS }

const COVERS := 8
const SURFACE_OF: Array[Surface.Kind] = [
	Surface.Kind.GRASS,
	Surface.Kind.LEAVES,
	Surface.Kind.MUD,
	Surface.Kind.GRAVEL,
	Surface.Kind.ROCK,
	Surface.Kind.CONCRETE,
]

@export var half_size: float
@export var cells: int
@export var heights: PackedFloat32Array
@export var cover_cells: int
@export var covers: PackedByteArray
@export var skirt_half_size: float
@export var skirt_cells: int
@export var skirt: PackedFloat32Array


func height(x: float, z: float) -> float:
	var scale := cells / (half_size * 2.0)
	var u := clampf((x + half_size) * scale, 0.0, cells - 0.0001)
	var v := clampf((z + half_size) * scale, 0.0, cells - 0.0001)
	var i := int(u)
	var j := int(v)
	u -= i
	v -= j
	var row := cells + 1
	var corner := j * row + i
	var right := heights[corner + 1]
	var below := heights[corner + row]
	if u + v < 1.0:
		var near := heights[corner]
		return near + (right - near) * u + (below - near) * v
	var far := heights[corner + row + 1]
	return far + (below - far) * (1.0 - u) + (right - far) * (1.0 - v)


func cover(kind: Cover, x: float, z: float) -> float:
	return covers[_cover_at(x, z) + kind] / 255.0


func surface(x: float, z: float) -> Surface.Kind:
	var at := _cover_at(x, z)
	var best := 0
	for kind in SURFACE_OF.size():
		if covers[at + kind] > covers[at + best]:
			best = kind
	return SURFACE_OF[best]


func slope(x: float, z: float) -> float:
	const REACH := 0.4
	var across := height(x + REACH, z) - height(x - REACH, z)
	var down := height(x, z + REACH) - height(x, z - REACH)
	return Vector2(across, down).length() / (REACH * 2.0)


func _cover_at(x: float, z: float) -> int:
	var scale := cover_cells / (half_size * 2.0)
	var i := clampi(int((x + half_size) * scale), 0, cover_cells - 1)
	var j := clampi(int((z + half_size) * scale), 0, cover_cells - 1)
	return (j * cover_cells + i) * COVERS
