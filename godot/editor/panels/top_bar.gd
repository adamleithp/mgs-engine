class_name TopBar
extends PanelContainer

signal layers_changed

var layers: Dictionary[String, bool] = {routes = true, sight = true, watch = false, grid = true, names = true, grass = true, trees = true}

var _bench: Workbench
var _tools: Dictionary[String, Button] = {}
var _hidden := Look.label("", Look.DIM, 13)


func _init(bench: Workbench) -> void:
	_bench = bench
	var row := HBoxContainer.new()
	add_child(row)
	_add_tool(row, "Select", "1", SelectTool)
	_add_tool(row, "Guard", "2: a new guard appears", GuardTool)
	_add_tool(row, "Walk", "3: add stops to the selected guard", WalkTool)
	_add_tool(row, "Checkpoint", "4: somewhere to start playing from", CheckpointTool)
	_add_tool(row, "Area", "5: name a place", AreaTool)
	_add_tool(row, "Place", "6: props, plants and things to throw", PlaceTool)
	_gap(row)
	for layer: Array in [["Routes", "routes"], ["Sight", "sight"], ["Watched", "watch"], ["Grid", "grid"], ["Names", "names"], ["Grass", "grass"], ["Trees", "trees"]]:
		_add_layer(row, layer[0] as String, layer[1] as String)
	_gap(row)
	_add_onlooker(row)
	var space := Control.new()
	space.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(space)
	row.add_child(Look.button("Top view", "T", bench.camera.toggle_overhead))
	var play := Look.button("Play", "P: play from the selected checkpoint. Shift P: from under the pointer, at this moment", bench.play_from_selected)
	play.add_theme_stylebox_override("normal", Look.box(Look.STRAW, 4, 7))
	play.add_theme_color_override("font_color", Look.GROUND)
	play.custom_minimum_size.x = 72.0
	row.add_child(play)
	bench.tool_changed.connect(_on_tool_changed)


func flip(layer: String) -> void:
	layers[layer] = not layers[layer]
	layers_changed.emit()


func _add_tool(row: HBoxContainer, name_shown: String, tip: String, tool: GDScript) -> void:
	var button := Look.toggle(name_shown, tip, name_shown == "Select", func(on: bool) -> void:
		if on:
			_bench.take_up(tool.new(_bench) as EditTool)
		else:
			_bench.take_up(SelectTool.new(_bench)))
	_tools[name_shown] = button
	row.add_child(button)


func _add_layer(row: HBoxContainer, shown: String, layer: String) -> void:
	row.add_child(Look.toggle(shown, "Show or hide", layers[layer], func(on: bool) -> void:
		layers[layer] = on
		layers_changed.emit()))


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
	for name_shown in _tools:
		_tools[name_shown].set_pressed_no_signal(name_shown == _bench.tool.name())
