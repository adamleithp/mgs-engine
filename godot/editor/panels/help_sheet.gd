class_name HelpSheet
extends PanelContainer

var _grid := GridContainer.new()


func _init() -> void:
	add_theme_stylebox_override("panel", Look.box(Color(Look.GROUND, 0.96), 8, 26))
	set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	grow_horizontal = Control.GROW_DIRECTION_BOTH
	grow_vertical = Control.GROW_DIRECTION_BOTH
	mouse_filter = Control.MOUSE_FILTER_STOP
	_grid.columns = 2
	_grid.add_theme_constant_override("h_separation", 44)
	_grid.add_theme_constant_override("v_separation", 24)
	add_child(_grid)
	hide()


func list(sections: Array[Shortcuts.Section]) -> void:
	for section in sections:
		_grid.add_child(_block(section))


func _gui_input(event: InputEvent) -> void:
	var button := event as InputEventMouseButton
	if button and button.pressed:
		hide()


func _block(section: Shortcuts.Section) -> GridContainer:
	var block := GridContainer.new()
	block.columns = 2
	block.add_theme_constant_override("h_separation", 16)
	block.add_child(Look.label(section.title, Look.INK, Look.LARGE))
	block.add_child(Control.new())
	for line in section.lines:
		block.add_child(Look.label(line.keys, Look.STRAW, 13))
		block.add_child(Look.label(line.what, Look.INK, 13))
	return block
