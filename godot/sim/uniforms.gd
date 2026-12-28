class_name Uniforms

enum Id { FIELDCOAT, STRAWGRASS, DAPPLEWOOD, SILTWASH, SCREE, SLAB, DUSK }

const NAMES: Array[String] = ["Fieldcoat", "Strawgrass", "Dapplewood", "Siltwash", "Scree", "Slab", "Dusk"]
const NOTES: Array[String] = [
	"Plain olive. Passable anywhere, great nowhere.",
	"Dry stems and pale seed heads.",
	"Leaf litter and broken light.",
	"Wet clay, for ditches and stream beds.",
	"Split stone and lichen.",
	"Hard-edged greys for built ground.",
	"Near-black blue. Only works out of the sun.",
]
const MATCH: Array[PackedFloat32Array] = [
	[14, 14, 10, 4, 4, 0, 0],
	[40, 14, -4, 10, -6, -14, -14],
	[12, 40, 16, -4, -6, -16, 2],
	[-2, 16, 40, 6, 4, -10, 12],
	[-6, -6, 2, 34, 40, 14, 0],
	[-18, -18, -10, 14, 16, 40, 24],
	[-12, 0, 2, -14, -8, -8, 8],
]
const SHADE: Array[float] = [0.0, 0.0, 2.0, 2.0, 0.0, 0.0, 26.0]
