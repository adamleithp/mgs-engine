class_name Finder
extends LineEdit

var _bench: Workbench


func _init(bench: Workbench) -> void:
	_bench = bench
	placeholder_text = "MV-G7.42, 01:23+15, guard-2 or a name"
	set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	position = Vector2(-190.0, 70.0)
	custom_minimum_size = Vector2(380.0, 38.0)
	hide()
	text_submitted.connect(_find)
	focus_exited.connect(hide)


func ask() -> void:
	clear()
	show()
	grab_focus()


func _gui_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		release_focus()


func _find(written: String) -> void:
	release_focus()
	if not _bench.go_to(written):
		_bench.say("Nothing here is called %s" % written)
