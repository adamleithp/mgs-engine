class_name Ink

const PAPER := Color("f3ead6")
const DIM := Color("cfc3a9")
const GROUND := Color("211b12")
const STRAW := Color("e2bf72")
const WARN := Color("f0a03c")
const ALARM := Color("ef5b3a")
const CARD := Color(0.173, 0.141, 0.09, 0.94)
const SHADOW := Color(0.08, 0.055, 0.024, 0.75)

const TEXT := preload("res://play/fonts/saira_text.woff2")
const STRONG := preload("res://play/fonts/saira_strong.woff2")
const FIGURES := preload("res://play/fonts/saira_figures.woff2")


static func label(size: int, colour := PAPER, font: Font = TEXT) -> Label:
	var made := Label.new()
	made.add_theme_font_override("font", font)
	made.add_theme_font_size_override("font_size", size)
	made.add_theme_color_override("font_color", colour)
	made.add_theme_color_override("font_shadow_color", SHADOW)
	made.add_theme_constant_override("shadow_offset_x", 0)
	made.add_theme_constant_override("shadow_offset_y", 1)
	made.add_theme_constant_override("shadow_outline_size", 3)
	made.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return made


static func written(text: String, size: int, colour := PAPER, font: Font = TEXT) -> Label:
	var made := label(size, colour, font)
	made.text = text
	return made


static func keycap(text: String) -> Label:
	var made := written(text, 14)
	made.add_theme_stylebox_override("normal", box(Color(GROUND, 0.72), 3, Vector2(7.0, 1.0)))
	made.custom_minimum_size.x = 25.0
	made.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	made.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return made


static func box(colour: Color, corner: int, padding := Vector2.ZERO) -> StyleBoxFlat:
	var made := StyleBoxFlat.new()
	made.bg_color = colour
	made.set_corner_radius_all(corner)
	made.content_margin_left = padding.x
	made.content_margin_right = padding.x
	made.content_margin_top = padding.y
	made.content_margin_bottom = padding.y
	return made


static func row(gap: int) -> HBoxContainer:
	var made := HBoxContainer.new()
	made.add_theme_constant_override("separation", gap)
	made.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return made


static func column(gap: int) -> VBoxContainer:
	var made := VBoxContainer.new()
	made.add_theme_constant_override("separation", gap)
	made.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return made


static func picture(texture: Texture2D, side: float) -> TextureRect:
	var made := TextureRect.new()
	made.texture = texture
	made.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	made.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	made.custom_minimum_size = Vector2(side, side)
	made.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return made
