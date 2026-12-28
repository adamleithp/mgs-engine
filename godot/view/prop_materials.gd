class_name PropMaterials

const SURFACE := preload("res://view/shaders/surface.gdshader")
const LAYERS := preload("res://view/textures/surface_color.png")
const SLOPES := preload("res://view/textures/surface_slope.png")
const LAYER_NAMES: Array[String] = ["grass", "leaves", "mud", "gravel", "rock", "concrete", "metal", "bark"]
const RIDGES := 0.28

static var _all: Dictionary[String, Material] = _make_all()


static func named(name: String) -> Material:
	return _all[name]


static func textured(shader: Shader) -> ShaderMaterial:
	var made := ShaderMaterial.new()
	made.shader = shader
	made.set_shader_parameter("layers", LAYERS)
	made.set_shader_parameter("slopes", SLOPES)
	return made


static func surfaced(layer: String, finish: Dictionary[String, Variant] = {}) -> ShaderMaterial:
	var made := textured(SURFACE)
	made.set_shader_parameter("layer", float(LAYER_NAMES.find(layer)))
	for name in finish:
		made.set_shader_parameter(name, finish[name])
	return made


static func _painted(tint: String, ridges := 0.0) -> ShaderMaterial:
	return surfaced("metal", {size = 2.4, tint = Color(tint), roughness = 0.6, metalness = 0.25, bump = 0.5, ridge_pitch = ridges})


static func _plain(colour: String, roughness: float, metalness := 0.0, glow := "", energy := 0.0) -> StandardMaterial3D:
	var made := StandardMaterial3D.new()
	made.albedo_color = Color(colour)
	made.roughness = roughness
	made.metallic = metalness
	if glow:
		made.emission_enabled = true
		made.emission = Color(glow)
		made.emission_energy_multiplier = energy
	return made


static func _make_all() -> Dictionary[String, Material]:
	return {
		concrete = surfaced("concrete", {size = 3.2}),
		dark_concrete = surfaced("concrete", {size = 2.2, tint = Color("8f8c84")}),
		rock = surfaced("rock", {size = 2.6, bump = 2.2}),
		stones = surfaced("rock", {size = 1.1, tint = Color("d8d2c4"), bump = 2.0}),
		bark = surfaced("bark", {size = 1.2, tint = Color("d6c4ae"), bump = 2.2}),
		deadwood = surfaced("bark", {size = 1.2, tint = Color("e2d6c4"), bump = 2.2}),
		timber = surfaced("bark", {size = 1.6, tint = Color("e6cfa8"), bump = 1.4}),
		hollow = surfaced("bark", {size = 1.9, tint = Color("e0c39c"), bump = 1.6}),
		straw = surfaced("grass", {size = 0.8, tint = Color("efdca6"), bump = 1.6}),
		canvas = surfaced("concrete", {size = 0.9, tint = Color("c9ae7c")}),
		green = _painted("7f8a72"),
		ochre = _painted("c08a4a"),
		green_ridged = _painted("7f8a72", RIDGES),
		ochre_ridged = _painted("c08a4a", RIDGES),
		pale = _painted("c9ccc4"),
		rust = surfaced("metal", {size = 1.2, tint = Color("b0713f"), roughness = 0.8, metalness = 0.2, bump = 0.7}),
		steel = surfaced("metal", {size = 1.4, tint = Color("7c8086"), roughness = 0.5, metalness = 0.5, bump = 0.5}),
		black = _plain("141617", 0.35, 0.2),
		rubber = _plain("1b1a18", 0.9),
		cut_wood = _plain("b08a58", 0.95),
		lamp = _plain("201208", 0.8, 0.0, "ff5a2a", 3.0),
		screen = _plain("0a1512", 0.8, 0.0, "7fe0c0", 1.5),
	}
