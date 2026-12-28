class_name Look

const GROUND := Color("1d1912")
const PANEL := Color("272219")
const RAISED := Color("363024")
const LINE := Color("4a4333")
const INK := Color("f3ead6")
const DIM := Color("b9ad94")
const FAINT := Color("83796a")
const STRAW := Color("e2bf72")
const ALARM := Color("ff6a4d")
const HOLD_ALPHA := 0.9
const SMALL := 12
const USUAL := 14
const LARGE := 20


static func theme() -> Theme:
	var made := Theme.new()
	made.default_font_size = USUAL
	for type: String in ["Label", "Button", "LineEdit", "OptionButton", "CheckBox", "ItemList", "SpinBox"]:
		made.set_color("font_color", type, INK)
	made.set_color("font_hover_color", "Button", INK)
	made.set_color("font_pressed_color", "Button", GROUND)
	made.set_color("font_hover_pressed_color", "Button", GROUND)
	made.set_color("font_disabled_color", "Button", FAINT)
	made.set_color("font_selected_color", "ItemList", GROUND)
	made.set_stylebox("panel", "PanelContainer", box(PANEL, 0, 10))
	made.set_stylebox("normal", "Button", box(RAISED, 4, 7))
	made.set_stylebox("hover", "Button", box(LINE, 4, 7))
	made.set_stylebox("pressed", "Button", box(STRAW, 4, 7))
	made.set_stylebox("hover_pressed", "Button", box(STRAW, 4, 7))
	made.set_stylebox("disabled", "Button", box(PANEL, 4, 7))
	made.set_stylebox("focus", "Button", outline(STRAW))
	made.set_stylebox("normal", "LineEdit", box(GROUND, 4, 6))
	made.set_stylebox("focus", "LineEdit", outline(STRAW))
	made.set_stylebox("panel", "ItemList", box(PANEL, 0, 0))
	made.set_stylebox("focus", "ItemList", StyleBoxEmpty.new())
	made.set_stylebox("selected", "ItemList", box(STRAW, 3, 4))
	made.set_stylebox("selected_focus", "ItemList", box(STRAW, 3, 4))
	made.set_stylebox("hovered", "ItemList", box(RAISED, 3, 4))
	made.set_constant("v_separation", "ItemList", 5)
	made.set_constant("separation", "HBoxContainer", 6)
	made.set_constant("separation", "VBoxContainer", 7)
	return made


static func box(colour: Color, corner: int, inset: float) -> StyleBoxFlat:
	var made := StyleBoxFlat.new()
	made.bg_color = colour
	made.set_corner_radius_all(corner)
	made.set_content_margin_all(inset)
	return made


static func outline(colour: Color) -> StyleBoxFlat:
	var made := box(Color.TRANSPARENT, 4, 6)
	made.draw_center = false
	made.border_color = colour
	made.set_border_width_all(1)
	return made


static func label(text: String, colour := INK, size := USUAL) -> Label:
	var made := Label.new()
	made.text = text
	made.add_theme_color_override("font_color", colour)
	made.add_theme_font_size_override("font_size", size)
	return made


static func button(text: String, hint: String, pressed: Callable) -> Button:
	var made := Button.new()
	made.text = text
	made.tooltip_text = hint
	made.focus_mode = Control.FOCUS_NONE
	made.pressed.connect(pressed)
	return made


static func toggle(text: String, hint: String, on: bool, toggled: Callable) -> Button:
	var made := Button.new()
	made.text = text
	made.tooltip_text = hint
	made.toggle_mode = true
	made.focus_mode = Control.FOCUS_NONE
	made.button_pressed = on
	made.toggled.connect(toggled)
	return made
