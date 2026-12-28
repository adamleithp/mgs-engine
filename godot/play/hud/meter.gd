class_name Meter
extends VBoxContainer

const WIDTH := 236.0
const PICTURE := 44.0
const SURFACE_NAMES: Array[String] = ["dry grass", "leaf litter", "mud", "gravel", "rock", "concrete", "metal"]

var _percent := Ink.label(84, Ink.PAPER, Ink.FIGURES)
var _what := Ink.label(19, Ink.DIM)
var _fill := ColorRect.new()
var _seen := Ink.label(15)
var _worn := Carried.new()
var _held := Carried.new()
var _uniform := -1
var _item := -1


func _init() -> void:
	custom_minimum_size.x = WIDTH
	add_theme_constant_override("separation", 8)
	var figure := Ink.row(6)
	_percent.add_theme_constant_override("line_spacing", 0)
	var sign_mark := Ink.written("%", 34, Ink.PAPER, Ink.FIGURES)
	for part: Label in [_percent, sign_mark, _what]:
		part.size_flags_vertical = Control.SIZE_SHRINK_END
		figure.add_child(part)
	add_child(figure)
	var bar := ColorRect.new()
	bar.color = Color(Ink.PAPER, 0.24)
	bar.custom_minimum_size.y = 5.0
	_fill.color = Ink.PAPER
	_fill.size = Vector2(0.0, 5.0)
	bar.add_child(_fill)
	add_child(bar)
	add_child(_seen)
	add_child(_worn)
	add_child(_held)


func update(sim: Sim) -> void:
	var camouflage := sim.camouflage
	var hidden := roundi(camouflage.hidden)
	var sheep := sim.disguise.worn
	_percent.text = str(hidden)
	_what.text = "sheep" if sheep else "hidden"
	_fill.size.x = WIDTH * hidden / 100.0
	_seen.text = "Can be seen from %d m" % roundi(camouflage.seen_from())
	if _uniform != camouflage.uniform:
		_uniform = camouflage.uniform
		_worn.picture.texture = Pictures.swatch(camouflage.uniform)
	_worn.title.text = "Probably a sheep" if sheep else Uniforms.NAMES[camouflage.uniform]
	_worn.note.text = "on %s" % SURFACE_NAMES[sim.player.backdrop()]
	var kind := sim.throwing.selected
	if _item != kind:
		_item = kind
		_held.picture.texture = Pictures.ITEMS[kind]
	var left := sim.throwing.carried[kind]
	_held.title.text = Items.NAMES[kind]
	_held.note.text = "%d of %d" % [left, Items.CARRY_LIMIT] if left else "none left"
	_held.picture.modulate.a = 1.0 if left else 0.45


class Carried:
	extends HBoxContainer

	var picture := Ink.picture(null, PICTURE)
	var title := Ink.label(16, Ink.PAPER, Ink.STRONG)
	var note := Ink.label(14, Ink.DIM)

	func _init() -> void:
		add_theme_constant_override("separation", 11)
		var words := Ink.column(-4)
		words.alignment = BoxContainer.ALIGNMENT_CENTER
		words.add_child(title)
		words.add_child(note)
		add_child(picture)
		add_child(words)
