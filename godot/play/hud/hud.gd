class_name Hud
extends Control

const HINTS: Dictionary[String, String] = {
	"C": "Crouch, hold to lie down",
	"Space": "Vault, dive, roll",
	"Tab": "Camouflage and items",
	"Click": "Hold to throw",
	"Q": "Sense",
	"B": "Sheep",
}
const HINTS_SHOWN_FOR := 60.0
const FADE_RATE := 4.0
const CLOSING_RATE := 16.0

var _shade := ColorRect.new()
var _tint := ShaderMaterial.new()
var _meter := Meter.new()
var _arcs := NoticeArcs.new()
var _switcher := Switcher.new()
var _message := Ink.label(21, Ink.PAPER, Ink.STRONG)
var _goal := GoalPointer.new()
var _prompt := Prompt.new()
var _hints := Ink.column(2)
var _message_left := 0.0
var _closing := 0.0


func _init() -> void:
	set_anchors_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	_tint.shader = preload("res://play/shaders/vignette.gdshader")
	_shade.material = _tint
	for whole: Control in [_shade, _arcs]:
		whole.set_anchors_preset(PRESET_FULL_RECT)
		whole.mouse_filter = MOUSE_FILTER_IGNORE
	for key in HINTS:
		var hint := Ink.row(9)
		hint.alignment = BoxContainer.ALIGNMENT_END
		hint.add_child(Ink.written(HINTS[key], 15))
		hint.add_child(Ink.keycap(key))
		_hints.add_child(hint)
	for part: Control in [_shade, _switcher, _arcs, _meter, _message, _goal, _prompt, _hints]:
		add_child(part)
	_pin(_meter, Vector2(0.0, 1.0), Vector2(28.0, -24.0))
	_pin(_hints, Vector2(1.0, 1.0), Vector2(-28.0, -24.0))
	_pin(_prompt, Vector2(0.5, 1.0), Vector2(0.0, -26.0))
	_pin(_goal, Vector2(0.5, 0.0), Vector2(0.0, 22.0))
	_pin(_message, Vector2(0.5, 0.21), Vector2.ZERO)
	resized.connect(func() -> void: _tint.set_shader_parameter("size", size))


func say(text: String, seconds := 1.8) -> void:
	_message.text = text
	_message.modulate.a = 1.0
	_message_left = seconds


func update(sim: Sim, playing_for: float, yaw: float, dressing: bool, dt: float) -> void:
	_message_left -= dt
	if _message_left <= 0.0:
		_message.modulate.a = move_toward(_message.modulate.a, 0.0, FADE_RATE * dt)
	_closing = Flat.damp(_closing, 1.0 if sim.close_call() else 0.0, CLOSING_RATE, dt)
	_tint.set_shader_parameter("closing", _closing)
	_hints.modulate.a = move_toward(_hints.modulate.a, 0.0 if dressing or playing_for > HINTS_SHOWN_FOR else 1.0, FADE_RATE * dt)
	_meter.update(sim)
	_arcs.update(sim, yaw)
	_switcher.update(sim, dressing, dt)
	_goal.update(sim, yaw)
	_prompt.visible = not dressing
	_prompt.update(sim)


func _pin(part: Control, corner: Vector2, offset: Vector2) -> void:
	part.anchor_left = corner.x
	part.anchor_right = corner.x
	part.anchor_top = corner.y
	part.anchor_bottom = corner.y
	part.offset_left = offset.x
	part.offset_right = offset.x
	part.offset_top = offset.y
	part.offset_bottom = offset.y
	part.grow_horizontal = _growth(corner.x)
	part.grow_vertical = _growth(corner.y)


static func _growth(corner: float) -> GrowDirection:
	if corner == 0.5:
		return GROW_DIRECTION_BOTH
	return GROW_DIRECTION_BEGIN if corner == 1.0 else GROW_DIRECTION_END


class GoalPointer:
	extends HBoxContainer

	var _arrow := Arrow.new()
	var _text := Ink.label(15)

	func _init() -> void:
		add_theme_constant_override("separation", 9)
		add_child(_arrow)
		add_child(_text)

	func update(sim: Sim, yaw: float) -> void:
		var goal := sim.level.goal
		var way := Vector3(goal.x, 0.0, goal.y) - sim.player.position
		_text.text = "%s, %d m" % [sim.level.find(Place.GOAL).title(), roundi(Flat.length(way))]
		_arrow.point(yaw - Flat.yaw_of(way))


class Arrow:
	extends Control

	const SHAPE: PackedVector2Array = [Vector2(0.0, -7.0), Vector2(6.0, 5.0), Vector2(-6.0, 5.0)]

	var _turned := 0.0

	func _init() -> void:
		custom_minimum_size = Vector2(14.0, 14.0)

	func point(towards: float) -> void:
		if absf(angle_difference(towards, _turned)) > 0.005:
			_turned = towards
			queue_redraw()

	func _draw() -> void:
		draw_set_transform(size * 0.5, _turned)
		draw_colored_polygon(SHAPE, Ink.STRAW)


class Prompt:
	extends HBoxContainer

	const NOTHING: Array[String] = []
	const THROWING: Array[String] = ["Let go", "Throw", "Esc", "Cancel"]
	const WOOLLY: Array[String] = ["Click", "Bleat", "B", "Take it off"]

	var _shown := NOTHING

	func _init() -> void:
		add_theme_constant_override("separation", 9)

	func update(sim: Sim) -> void:
		var wanted := _wanted(sim)
		if wanted == _shown:
			return
		_shown = wanted
		for old in get_children():
			old.queue_free()
		for i in range(0, wanted.size(), 2):
			add_child(Ink.keycap(wanted[i]))
			add_child(Ink.written(wanted[i + 1] + "   ", 18, Ink.PAPER, Ink.STRONG))

	func _wanted(sim: Sim) -> Array[String]:
		if sim.throwing.aiming():
			return THROWING
		if sim.disguise.worn:
			return WOOLLY
		var near := sim.throwing.nearest()
		if not near:
			return NOTHING
		return ["E", "Pick up %s" % Items.NAMES[near.kind].to_lower()]
