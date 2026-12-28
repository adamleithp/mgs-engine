class_name HelpSheet
extends PanelContainer

const COLUMNS: Array[Dictionary] = [
	{
		"Time": "",
		"Space": "Run or pause the level",
		"Left, Right": "One frame. With Shift, one second",
		"Up, Down": "Next or last moment of the selected guard",
		"[  ]": "Slower, faster",
		"Home": "Back to the start",
		"Drag the ruler": "Scrub",
		"Drag a block": "Retime a stop. Its edges change the wait",
		"Shift while dragging": "Everything after it shifts too",
		"Scroll, pinch": "Zoom the timeline",
	},
	{
		"Guards": "",
		"2, then click": "A guard appears at this moment",
		"3, then click": "They walk there next",
		"Drag a guard": "Say where they are at this moment",
		"K, L": "Selected stop: arrive now, leave now",
		"R, Shift R": "Turn left, right",
		"Delete": "Remove the stop, or whatever is selected",
		"Cmd D": "Duplicate under the pointer",
		"Cmd Z, Shift Cmd Z": "Undo, redo. Everything saves itself",
	},
	{
		"Camera": "",
		"W A S D": "Move. Shift for faster",
		"Q, E": "Turn",
		"Right drag, Option drag": "Look around",
		"Two fingers, middle drag": "Slide",
		"Scroll, pinch": "Zoom to the pointer",
		"F": "Go to what is selected",
		"T": "Top view",
		"0": "The whole level",
	},
	{
		"Play and talk": "",
		"P": "Play from the selected checkpoint",
		"Shift P": "Play from the pointer, at this moment",
		"F1 in play": "Back here, with your trail drawn",
		"C": "Copy where the pointer is, to paste to Claude",
		"G": "Go to a place, time or name",
		"H": "This sheet",
	},
]


func _init() -> void:
	add_theme_stylebox_override("panel", Look.box(Color(Look.GROUND, 0.96), 8, 26))
	set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	grow_horizontal = Control.GROW_DIRECTION_BOTH
	grow_vertical = Control.GROW_DIRECTION_BOTH
	mouse_filter = Control.MOUSE_FILTER_STOP
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 44)
	grid.add_theme_constant_override("v_separation", 24)
	add_child(grid)
	for column in COLUMNS:
		grid.add_child(_block(column))
	hide()


func _gui_input(event: InputEvent) -> void:
	var button := event as InputEventMouseButton
	if button and button.pressed:
		hide()


func _block(lines: Dictionary) -> GridContainer:
	var block := GridContainer.new()
	block.columns = 2
	block.add_theme_constant_override("h_separation", 16)
	for key: String in lines:
		var what: String = lines[key]
		block.add_child(Look.label(key, Look.STRAW if what else Look.INK, 13 if what else Look.LARGE))
		block.add_child(Look.label(what, Look.INK, 13))
	return block
