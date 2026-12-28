class_name FieldList
extends VBoxContainer

const CAPTION_WIDTH := 78.0


func clear() -> void:
	for child in get_children():
		remove_child(child)
		child.queue_free()


func heading(text: String, colour := Look.INK) -> void:
	add_child(Look.label(text, colour, Look.LARGE))


func note(text: String, colour := Look.DIM) -> Label:
	var made := Look.label(text, colour, Look.SMALL)
	made.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	made.custom_minimum_size.x = 10.0
	add_child(made)
	return made


func text(caption: String, value: String, entered: Callable) -> void:
	var edit := LineEdit.new()
	edit.text = value
	edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	edit.text_submitted.connect(func(_written: String) -> void: edit.release_focus())
	edit.focus_exited.connect(func() -> void:
		if edit.text != value:
			entered.call(edit.text))
	_row(caption, edit)


func number(caption: String, value: float, least: float, most: float, step: float, unit: String, entered: Callable) -> void:
	var spin := SpinBox.new()
	spin.min_value = least
	spin.max_value = most
	spin.step = step
	spin.suffix = unit
	spin.value = value
	spin.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	spin.value_changed.connect(func(wanted: float) -> void:
		entered.call(wanted)
		spin.get_line_edit().release_focus())
	_row(caption, spin)


func choice(caption: String, options: Array[String], chosen: int, picked: Callable) -> void:
	var menu := OptionButton.new()
	menu.focus_mode = Control.FOCUS_NONE
	for option in options:
		menu.add_item(option)
	menu.selected = chosen
	menu.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	menu.item_selected.connect(func(index: int) -> void: picked.call(index))
	_row(caption, menu)


func buttons(made: Array[Button]) -> void:
	var row := HFlowContainer.new()
	row.add_theme_constant_override("h_separation", 5)
	row.add_theme_constant_override("v_separation", 5)
	for button in made:
		row.add_child(button)
	add_child(row)


func rule() -> void:
	var line := HSeparator.new()
	add_child(line)


func _row(caption: String, control: Control) -> void:
	var row := HBoxContainer.new()
	var label := Look.label(caption, Look.DIM, 13)
	label.custom_minimum_size.x = CAPTION_WIDTH
	row.add_child(label)
	row.add_child(control)
	add_child(row)
