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
const MATCH: Array[Array] = [
	[14.0, 14.0, 10.0, 4.0, 4.0, 0.0, 0.0],
	[40.0, 14.0, -4.0, 10.0, -6.0, -14.0, -14.0],
	[12.0, 40.0, 16.0, -4.0, -6.0, -16.0, 2.0],
	[-2.0, 16.0, 40.0, 6.0, 4.0, -10.0, 12.0],
	[-6.0, -6.0, 2.0, 34.0, 40.0, 14.0, 0.0],
	[-18.0, -18.0, -10.0, 14.0, 16.0, 40.0, 24.0],
	[-12.0, 0.0, 2.0, -14.0, -8.0, -8.0, 8.0],
]
const SHADE: Array[float] = [0.0, 0.0, 2.0, 2.0, 0.0, 0.0, 26.0]


static func id_of(name: String) -> Id:
	return Id[name.to_upper()]


static func suits(uniform: Id, surface: Surface.Kind) -> float:
	return MATCH[uniform][surface]
