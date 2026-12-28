class_name GroundTextures
extends RefCounted

enum Crop { TALL, REEDS, TURF }

const FOOTPRINT_MARGIN := 0.08
const TURF_ON: Dictionary[TerrainMap.Cover, float] = {
	TerrainMap.Cover.GRASS: 0.85,
	TerrainMap.Cover.LEAVES: 0.13,
	TerrainMap.Cover.GRAVEL: 0.07,
	TerrainMap.Cover.ROCK: 0.14,
}

var level: Level
var half_size: float
var heights: ImageTexture
var soft_cover: ImageTexture
var hard_cover: ImageTexture
var density: ImageTexture

var _open: Image
var _density: Image
var _cells: int


func _init(shown: Level) -> void:
	level = shown
	half_size = level.half_size
	var terrain := level.terrain
	_cells = terrain.cover_cells
	var points := terrain.cells + 1
	heights = ImageTexture.create_from_image(Image.create_from_data(points, points, false, Image.FORMAT_RF, terrain.heights.to_byte_array()))
	_split_covers(terrain.covers)
	repaint(Rect2(-half_size, -half_size, half_size * 2.0, half_size * 2.0))


func densest(area: Rect2, crop: Crop) -> float:
	var region := _region(area)
	var best := 0.0
	for y in range(region.position.y, region.end.y, 2):
		for x in range(region.position.x, region.end.x, 2):
			var here := _open.get_pixel(x, y)
			best = maxf(best, Vector3(here.r, here.g, here.b)[crop])
	return best


func repaint(area: Rect2) -> void:
	var region := _region(area)
	_density.blit_rect(_open, region, region.position)
	for prop in level.props:
		if prop.made_as.role != PropKind.Role.TREE and area.grow(prop.reach()).has_point(prop.at):
			_clear_under(prop)
	if density:
		density.update(_density)
	else:
		density = ImageTexture.create_from_image(_density)


func _clear_under(prop: Prop) -> void:
	var region := _region(Rect2(prop.at, Vector2.ZERO).grow(prop.reach() + FOOTPRINT_MARGIN))
	var step := half_size * 2.0 / _cells
	for y in range(region.position.y, region.end.y):
		for x in range(region.position.x, region.end.x):
			if prop.covers((x + 0.5) * step - half_size, (y + 0.5) * step - half_size, FOOTPRINT_MARGIN + step * 0.5):
				_density.set_pixel(x, y, Color.BLACK)


func _region(area: Rect2) -> Rect2i:
	var scale := _cells / (half_size * 2.0)
	var least := Vector2i(((area.position + Vector2.ONE * half_size) * scale).floor()).clampi(0, _cells)
	var most := Vector2i(((area.end + Vector2.ONE * half_size) * scale).ceil()).clampi(0, _cells)
	return Rect2i(least, most - least)


func _split_covers(covers: PackedByteArray) -> void:
	var soft := PackedByteArray()
	var hard := PackedByteArray()
	var grass := PackedByteArray()
	var count := _cells * _cells
	soft.resize(count * 4)
	hard.resize(count * 4)
	grass.resize(count * 3)
	for i in count:
		var from := i * TerrainMap.COVERS
		soft.encode_u32(i * 4, covers.decode_u32(from))
		hard.encode_u32(i * 4, covers.decode_u32(from + 4))
		var turf := 0.0
		for cover in TURF_ON:
			turf += covers[from + cover] * TURF_ON[cover]
		grass[i * 3 + Crop.TALL] = covers[from + TerrainMap.Cover.TALL_GRASS]
		grass[i * 3 + Crop.REEDS] = covers[from + TerrainMap.Cover.REEDS]
		grass[i * 3 + Crop.TURF] = int(turf)
	soft_cover = _texture(soft)
	hard_cover = _texture(hard)
	_open = Image.create_from_data(_cells, _cells, false, Image.FORMAT_RGB8, grass)
	_density = _open.duplicate()


func _texture(data: PackedByteArray) -> ImageTexture:
	return ImageTexture.create_from_image(Image.create_from_data(_cells, _cells, false, Image.FORMAT_RGBA8, data))
