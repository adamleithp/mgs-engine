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
	add_child(Ink.shade([0.22, 0.48, 0.72], [0.9, 0.55, 0.0], Vector2(1.0, 0.4)))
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
	cards.custom_minimum_size.x = 236.0
	across.custom_minimum_size.x = 568.0
	add_child(cards)
	add_child(across)
	Ink.pin(cards, Vector2(0.0, 1.0), Vector2(292.0, -24.0))
	Ink.pin(across, Vector2(0.0, 1.0), Vector2(552.0, -24.0))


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


class Card:
	extends PanelContainer

	static var _resting := Ink.box(Ink.CARD, 4)
	static var _chosen := Ink.box(Ink.PAPER, 4)

	var chosen := false
	var _words: Dictionary[Label, Color] = {}

	func _init() -> void:
		add_theme_stylebox_override("panel", _resting)

	func say(text: String, size: int, colour: Color, font: Font) -> Label:
		var made := Ink.written(text, size, colour, font)
		_words[made] = colour
		return made

	func choose(now: bool) -> void:
		if chosen == now:
			return
		chosen = now
		add_theme_stylebox_override("panel", _chosen if now else _resting)
		for word in _words:
			word.add_theme_color_override("font_color", Ink.GROUND if now else _words[word])
			word.add_theme_color_override("font_shadow_color", Color.TRANSPARENT if now else Ink.SHADOW)


class UniformCard:
	extends Card

	var _value := say("", 26, Ink.PAPER, Ink.FIGURES)

	func _init(id: Uniforms.Id) -> void:
		super()
		custom_minimum_size.y = 54.0
		var row := Ink.row(12)
		var cloth := Ink.picture(Pictures.swatch(id), 50.0)
		cloth.custom_minimum_size.x = 62.0
		var digit := Ink.keycap(str(id + 1))
		var name := say(Uniforms.NAMES[id], 16, Ink.PAPER, Ink.STRONG)
		name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cloth.add_child(digit)
		digit.position = Vector2(4.0, 4.0)
		var margin := Control.new()
		margin.custom_minimum_size.x = 2.0
		for part: Control in [cloth, name, _value, margin]:
			row.add_child(part)
		add_child(row)

	func show_value(value: float, worn: bool, best: bool) -> void:
		choose(worn)
		_value.text = "%d%%" % roundi(value)
		var plain := Ink.GROUND if worn else Ink.PAPER
		var bright := Ink.DEEP_STRAW if worn else Ink.STRAW
		_value.add_theme_color_override("font_color", bright if best else plain)


class ItemCard:
	extends Card

	var _picture: TextureRect
	var _count := say("", 26, Ink.PAPER, Ink.FIGURES)

	func _init(kind: Items.Kind) -> void:
		super()
		custom_minimum_size.x = 132.0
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
		var note := say("%s. Heard %d m away." % [Items.NOTES[kind], Items.NOISE[kind]], 13, Ink.DIM, Ink.TEXT)
		note.autowrap_mode = TextServer.AUTOWRAP_WORD
		note.custom_minimum_size.y = 52.0
		column.add_child(top)
		column.add_child(say(Items.NAMES[kind], 16, Ink.PAPER, Ink.STRONG))
		column.add_child(note)
		padding.add_child(column)
		add_child(padding)

	func show_count(count: int, held: bool) -> void:
		_count.text = str(count)
		choose(held)
		var strength := 1.0 if count else 0.4
		_count.modulate.a = strength
		_picture.modulate = Color(Ink.GROUND if held else Color.WHITE, strength)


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
