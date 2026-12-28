class_name Pictures

const SWATCHES := preload("res://play/textures/swatches.png")
const SWATCH := 120.0
const ITEMS: Array[Texture2D] = [
	preload("res://play/icons/rock.svg"),
	preload("res://play/icons/brick.svg"),
	preload("res://play/icons/bottle.svg"),
	preload("res://play/icons/tin.svg"),
]


static func swatch(id: Uniforms.Id) -> Texture2D:
	var made := AtlasTexture.new()
	made.atlas = SWATCHES
	made.region = Rect2(0.0, id * SWATCH, SWATCH, SWATCH)
	return made
