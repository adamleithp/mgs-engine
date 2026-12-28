class_name Menu
extends Control

signal chosen

const KEYS: Dictionary[String, String] = {
	"W A S D": "Move",
	"Shift": "Sprint",
	"X": "Walk slowly, on or off",
	"C": "Crouch, or hold to lie down",
	"Z": "Lie down and crawl",
	"Space": "Vault, climb, roll, or dive the way you push",
	"B": "Be a sheep, on or off",
	"Tab": "Hold for the switcher: up and down for camouflage, left and right for items",
	"1 to 7": "Change camouflage at once",
	"E": "Pick up",
	"Left mouse": "Hold to aim a throw, let go to throw, Esc to cancel",
	"Q": "Sense, on or off",
	"Right mouse": "Look closer",
	"V": "Swap shoulder",
	"P": "Pause",
	"Esc or F1": "Back to the editor",
}

var _title := Ink.label(104, Ink.PAPER, Ink.FIGURES)
var _text := Ink.label(18)
var _button := Button.new()


func _init() -> void:
	set_anchors_preset(PRESET_FULL_RECT)
	visible = false
	add_child(Ink.shade([0.0, 0.42, 0.78], [0.9, 0.62, 0.04], Vector2.ONE))
	var sheet := Ink.column(18)
	_text.autowrap_mode = TextServer.AUTOWRAP_WORD
	_text.custom_minimum_size.x = 460.0
	_dress_button()
	sheet.add_child(_title)
	sheet.add_child(_text)
	sheet.add_child(_button)
	sheet.add_child(_key_list())
	add_child(sheet)
	Ink.pin(sheet, Vector2(0.0, 0.5), Vector2(96.0, 0.0))
	_button.pressed.connect(_choose)


func open(title: String, text: String, button: String) -> void:
	_title.text = title
	_text.text = text
	_button.text = button
	show()
	_button.grab_focus()


func _choose() -> void:
	hide()
	chosen.emit()


func _dress_button() -> void:
	_button.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_button.custom_minimum_size.y = 48.0
	_button.add_theme_font_override("font", Ink.STRONG)
	_button.add_theme_font_size_override("font_size", 18)
	for state: String in ["normal", "hover", "pressed", "focus"]:
		var shade := Ink.STRAW.darkened(0.15) if state == "pressed" else Ink.STRAW
		_button.add_theme_stylebox_override(state, Ink.box(shade, 4, Vector2(28.0, 8.0)))
	for state: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		_button.add_theme_color_override(state, Ink.GROUND)


static func _key_list() -> GridContainer:
	var list := GridContainer.new()
	list.columns = 2
	list.add_theme_constant_override("h_separation", 14)
	list.add_theme_constant_override("v_separation", 5)
	for key in KEYS:
		var cap := Ink.keycap(key)
		cap.size_flags_horizontal = Control.SIZE_SHRINK_END
		cap.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		var what := Ink.written(KEYS[key], 15, Ink.DIM)
		what.autowrap_mode = TextServer.AUTOWRAP_WORD
		what.custom_minimum_size.x = 360.0
		list.add_child(cap)
		list.add_child(what)
	return list
