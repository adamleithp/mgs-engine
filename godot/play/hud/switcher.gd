class_name Switcher
extends Control

const FADES_IN := 8.0
const PART_NAMES: Array[String] = [
	"Base", "Camouflage", "Stance", "Movement", "Tall grass", "Shade", "Against wall", "Looks like a sheep", "They are on edge",
]

var _uniforms: Array[UniformCard] = []
var _items: Array[ItemCard] = []
var _parts: Array[PartRow] = []


func _init() -> void:
	set_anchors_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	modulate.a = 0.0
	visible = false
	var shade := TextureRect.new()
	shade.texture = _shade()
	shade.set_anchors_preset(PRESET_FULL_RECT)
	shade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	shade.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(shade)
	var cards := Ink.column(5)
	var across := Ink.column(16)
	var parts := HFlowContainer.new()
	parts.add_theme_constant_override("h_separation", 20)
	var items := Ink.row(8)
	for id: Uniforms.Id in Uniforms.Id.values():
		_uniforms.append(UniformCard.new(id))
		cards.add_child(_uniforms[-1])
	for name in PART_NAMES:
		_parts.append(PartRow.new(name))
		parts.add_child(_parts[-1])
	for kind: Items.Kind in Items.Kind.values():
		_items.append(ItemCard.new(kind))
		items.add_child(_items[-1])
	across.add_child(parts)
	across.add_child(items)
	_pin(cards, 292.0, 528.0)
	_pin(across, 552.0, 1120.0)


func update(sim: Sim, dressing: bool, dt: float) -> void:
	modulate.a = move_toward(modulate.a, 1.0 if dressing else 0.0, FADES_IN * dt)
	visible = modulate.a > 0.0
	if not dressing:
		return
	var camouflage := sim.camouflage
	for i in _parts.size():
		_parts[i].show_value(roundi(camouflage.here.parts[i]))
	var previews := camouflage.previews()
	var best := 0.0
	for value in previews:
		best = maxf(best, value)
	for i in _uniforms.size():
		_uniforms[i].show_value(previews[i], i == camouflage.uniform, previews[i] == best)
	for i in _items.size():
		_items[i].show_count(sim.throwing.carried[i], i == sim.throwing.selected)


func _pin(part: Control, from: float, to: float) -> void:
	part.anchor_top = 1.0
	part.anchor_bottom = 1.0
	part.offset_left = from
	part.offset_right = to
	part.offset_bottom = -24.0
	part.grow_vertical = Control.GROW_DIRECTION_BEGIN
	add_child(part)


static func _shade() -> GradientTexture2D:
	var fade := Gradient.new()
	fade.offsets = PackedFloat32Array([0.22, 0.48, 0.72])
	var dark := Color(0.094, 0.07, 0.035)
	fade.colors = PackedColorArray([Color(dark, 0.9), Color(dark, 0.55), Color(dark, 0.0)])
	var made := GradientTexture2D.new()
	made.gradient = fade
	made.fill_from = Vector2(0.0, 1.0)
	made.fill_to = Vector2(1.0, 0.4)
	return made


class Card:
	extends PanelContainer

	static var _resting := Ink.box(Ink.CARD, 4)
	static var _chosen := _outlined()

	func choose(chosen: bool) -> void:
		add_theme_stylebox_override("panel", _chosen if chosen else _resting)

	static func _outlined() -> StyleBoxFlat:
		var made := Ink.box(Color("4d3f28"), 4)
		made.border_color = Ink.PAPER
		made.set_border_width_all(2)
		return made


class UniformCard:
	extends Card

	var _value := Ink.label(26, Ink.PAPER, Ink.FIGURES)

	func _init(id: Uniforms.Id) -> void:
		custom_minimum_size.y = 54.0
		choose(false)
		var row := Ink.row(12)
		var cloth := Ink.picture(Pictures.swatch(id), 50.0)
		cloth.custom_minimum_size.x = 62.0
		var digit := Ink.keycap(str(id + 1))
		var name := Ink.written(Uniforms.NAMES[id], 16, Ink.PAPER, Ink.STRONG)
		name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cloth.add_child(digit)
		digit.position = Vector2(4.0, 4.0)
		var margin := Control.new()
		margin.custom_minimum_size.x = 2.0
		for part: Control in [cloth, name, _value, margin]:
			row.add_child(part)
		add_child(row)

	func show_value(value: float, worn: bool, best: bool) -> void:
		_value.text = "%d%%" % roundi(value)
		_value.add_theme_color_override("font_color", Ink.STRAW if best else Ink.PAPER)
		choose(worn)


class ItemCard:
	extends Card

	var _picture: TextureRect
	var _count := Ink.label(26, Ink.PAPER, Ink.FIGURES)

	func _init(kind: Items.Kind) -> void:
		custom_minimum_size.x = 132.0
		choose(false)
		var padding := MarginContainer.new()
		for side: String in ["left", "right", "top", "bottom"]:
			padding.add_theme_constant_override("margin_" + side, 12)
		var column := Ink.column(2)
		var top := Ink.row(0)
		_picture = Ink.picture(Pictures.ITEMS[kind], 52.0)
		_count.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_count.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		_count.vertical_alignment = VERTICAL_ALIGNMENT_TOP
		top.add_child(_picture)
		top.add_child(_count)
		var note := Ink.written("%s. Heard %d m away." % [Items.NOTES[kind], Items.NOISE[kind]], 13, Ink.DIM)
		note.autowrap_mode = TextServer.AUTOWRAP_WORD
		note.custom_minimum_size.y = 52.0
		column.add_child(top)
		column.add_child(Ink.written(Items.NAMES[kind], 16, Ink.PAPER, Ink.STRONG))
		column.add_child(note)
		padding.add_child(column)
		add_child(padding)

	func show_count(count: int, held: bool) -> void:
		_count.text = str(count)
		_picture.modulate.a = 1.0 if count else 0.4
		choose(held)


class PartRow:
	extends HBoxContainer

	var _value := Ink.label(15, Ink.PAPER, Ink.STRONG)

	func _init(name: String) -> void:
		add_theme_constant_override("separation", 6)
		add_child(Ink.written(name, 15, Ink.DIM))
		add_child(_value)

	func show_value(value: int) -> void:
		visible = value != 0
		_value.text = "%+d" % value
