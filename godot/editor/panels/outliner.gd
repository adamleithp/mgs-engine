class_name Outliner
extends PanelContainer

const WIDTH := 206.0
const HEADING := &""

var _bench: Workbench
var _list := ItemList.new()
var _palette := ItemList.new()
var _stale := true


func _init(bench: Workbench) -> void:
	_bench = bench
	custom_minimum_size.x = WIDTH
	for list: ItemList in [_list, _palette]:
		list.focus_mode = Control.FOCUS_NONE
		list.size_flags_vertical = Control.SIZE_EXPAND_FILL
		add_child(list)
	for what in PlaceTool.makers:
		_palette.add_item(what)
	_list.item_selected.connect(_on_picked)
	_palette.item_selected.connect(_on_chosen)
	bench.history.changed.connect(_refresh)
	bench.selection.changed.connect(_refresh)
	bench.tool_changed.connect(_refresh)


func _process(_delta: float) -> void:
	if not _stale:
		return
	_stale = false
	var tool := _bench.tool as PlaceTool
	_palette.visible = tool != null
	_list.visible = tool == null
	if tool:
		_palette.select(PlaceTool.makers.keys().find(tool.what))
	else:
		_fill()


func _refresh() -> void:
	_stale = true


func _fill() -> void:
	_list.clear()
	_heading("Guards")
	for guard in _bench.level.guards:
		_row(guard, GuardColours.of(_bench.level, guard))
	_heading("Checkpoints")
	for checkpoint in _bench.level.checkpoints:
		_row(checkpoint, Look.INK)
	_heading("Areas")
	for place in _bench.level.places:
		_row(place, Look.INK)


func _heading(text: String) -> void:
	var index := _list.add_item(text, null, false)
	_list.set_item_custom_fg_color(index, Look.FAINT)
	_list.set_item_metadata(index, HEADING)


func _row(placed: Placement, colour: Color) -> void:
	var index := _list.add_item(placed.title())
	_list.set_item_custom_fg_color(index, colour)
	_list.set_item_metadata(index, StringName(placed.id))
	_list.set_item_tooltip(index, "%s, %s" % [GridRef.text(_bench.level, placed.at), placed.id])
	if _bench.selection.subject == placed:
		_list.set_item_custom_fg_color(index, Look.GROUND)
		_list.select(index)


func _on_picked(index: int) -> void:
	var id: StringName = _list.get_item_metadata(index)
	var placed := _bench.level.find(id)
	if not placed:
		return
	get_viewport().gui_release_focus()
	_bench.selection.pick(placed)
	_bench.camera.frame(placed.at, Workbench.CLOSE_LOOK)
	var checkpoint := placed as Checkpoint
	if checkpoint:
		_bench.playhead.seek(checkpoint.tick)


func _on_chosen(index: int) -> void:
	_bench.take_up(PlaceTool.new(_bench, _palette.get_item_text(index)))
