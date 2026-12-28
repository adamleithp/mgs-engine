class_name TopBar
extends PanelContainer

var _bench: Workbench
var _tools: Array[Button] = []
var _hidden := Look.label("", Look.DIM, 13)


func _init(bench: Workbench) -> void:
	_bench = bench
	var row := HBoxContainer.new()
	add_child(row)
	for index in Toolbox.NAMES.size():
		_add_tool(row, index)
	_gap(row)
	for layer in Layers.NAMES.size():
		_add_layer(row, layer as Layers.Kind)
	_gap(row)
	_add_onlooker(row)
	var space := Control.new()
	space.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(space)
	var top_view := Look.toggle("Top view", "T", bench.camera.overhead, func(on: bool) -> void: bench.camera.overhead = on)
	bench.camera.overhead_changed.connect(top_view.set_pressed_no_signal)
	row.add_child(top_view)
	var play := Look.button("Play", "P: play from the selected checkpoint. Shift P: from under the pointer, at this moment", bench.play_from_selected)
	play.add_theme_stylebox_override("normal", Look.box(Look.STRAW, 4, 7))
	play.add_theme_color_override("font_color", Look.GROUND)
	play.custom_minimum_size.x = 72.0
	row.add_child(play)
	bench.tool_changed.connect(_on_tool_changed)


func _add_tool(row: HBoxContainer, index: int) -> void:
	var button := Look.toggle(Toolbox.NAMES[index], "%d: %s" % [index + 1, Toolbox.TIPS[index]], index == Toolbox.SELECT, func(on: bool) -> void:
		_bench.take_up_tool(index if on else Toolbox.SELECT))
	_tools.append(button)
	row.add_child(button)


func _add_layer(row: HBoxContainer, layer: Layers.Kind) -> void:
	row.add_child(Look.toggle(Layers.NAMES[layer], "Show or hide", _bench.layers.shows(layer), _bench.layers.switch.bind(layer)))


func _add_onlooker(row: HBoxContainer) -> void:
	var stance := OptionButton.new()
	stance.focus_mode = Control.FOCUS_NONE
	stance.tooltip_text = "Sight is drawn for a player who is"
	for name_shown in Inspector.STANCES:
		stance.add_item(name_shown)
	stance.selected = _bench.onlooker.stance
	stance.item_selected.connect(func(index: int) -> void: _bench.onlooker.stance = index as Stance.Kind)
	row.add_child(stance)
	var slider := HSlider.new()
	slider.focus_mode = Control.FOCUS_NONE
	slider.custom_minimum_size.x = 90.0
	slider.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	slider.max_value = 100.0
	slider.value = _bench.onlooker.hidden
	slider.value_changed.connect(func(value: float) -> void:
		_bench.onlooker.hidden = value
		_describe())
	row.add_child(slider)
	_hidden.custom_minimum_size.x = 132.0
	row.add_child(_hidden)
	_describe()


func _describe() -> void:
	_hidden.text = "%d%% hidden, seen at %.0f m" % [roundi(_bench.onlooker.hidden), _bench.onlooker.reach]


func _gap(row: HBoxContainer) -> void:
	var gap := VSeparator.new()
	row.add_child(gap)


func _on_tool_changed() -> void:
	for index in _tools.size():
		_tools[index].set_pressed_no_signal(Toolbox.NAMES[index] == _bench.tool.name())
