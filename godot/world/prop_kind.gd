class_name PropKind
extends RefCounted

enum Form { BOX, UPRIGHT, LYING, PIPE, ROCK }
enum Role { OBSTACLE, FLOOR, TREE }

const PIPE_WALL := 0.12

static var _all: Dictionary[String, PropKind] = _catalogue()

var look: String
var form: Form
var surface: Surface.Kind
var size: Vector3
var rise: float
var role: Role


static func of(name: String) -> PropKind:
	assert(_all.has(name), "Nothing is known about a prop called %s" % name)
	return _all[name]


static func names() -> Array[String]:
	return _all.keys()


static func _make(name: String, shape: Form, made_of: Surface.Kind, usual_size: Vector3, usual_rise: float, plays := Role.OBSTACLE) -> PropKind:
	var made := PropKind.new()
	made.look = name
	made.form = shape
	made.surface = made_of
	made.size = usual_size
	made.rise = usual_rise
	made.role = plays
	return made


static func _catalogue() -> Dictionary[String, PropKind]:
	var all: Dictionary[String, PropKind] = {}
	for made: PropKind in [
		_make("awning", Form.BOX, Surface.Kind.METAL, Vector3(4.4, 0.12, 3.2), 2.31),
		_make("bale", Form.LYING, Surface.Kind.GRASS, Vector3(1.25, 1.36, 1.36), 0.639),
		_make("barrel", Form.UPRIGHT, Surface.Kind.METAL, Vector3(0.62, 0.92, 0.62), 0.46),
		_make("barrier", Form.BOX, Surface.Kind.CONCRETE, Vector3(2.4, 1.05, 0.5), 0.425),
		_make("bridge", Form.BOX, Surface.Kind.LEAVES, Vector3(2, 0.16, 8), 0.2, Role.FLOOR),
		_make("bunker", Form.BOX, Surface.Kind.CONCRETE, Vector3(10, 3.7, 7), 1.55),
		_make("cart", Form.BOX, Surface.Kind.LEAVES, Vector3(3, 0.62, 1.5), 0.81),
		_make("container", Form.BOX, Surface.Kind.METAL, Vector3(6, 2.5, 2.4), 1.25),
		_make("crate", Form.BOX, Surface.Kind.METAL, Vector3(1.15, 0.95, 1.15), 0.475),
		_make("drain", Form.PIPE, Surface.Kind.CONCRETE, Vector3(4.6, 1.56, 1.56), 0.3),
		_make("fieldwall", Form.BOX, Surface.Kind.ROCK, Vector3(6.5, 1.65, 0.6), 0.125),
		_make("generator", Form.BOX, Surface.Kind.METAL, Vector3(1, 1.15, 1.7), 0.575),
		_make("hollowlog", Form.PIPE, Surface.Kind.LEAVES, Vector3(5.4, 1.6, 1.6), 0.507),
		_make("hut", Form.BOX, Surface.Kind.METAL, Vector3(7, 2.5, 5), 2.07),
		_make("lamppost", Form.UPRIGHT, Surface.Kind.METAL, Vector3(0.14, 4.75, 0.14), 2.225),
		_make("log", Form.LYING, Surface.Kind.LEAVES, Vector3(5.5, 0.68, 0.68), 0.245),
		_make("mastleg", Form.BOX, Surface.Kind.METAL, Vector3(0.2, 2.6, 0.2), 1.3),
		_make("pallets", Form.BOX, Surface.Kind.LEAVES, Vector3(1.25, 0.55, 1.05), 0.275),
		_make("platform", Form.BOX, Surface.Kind.CONCRETE, Vector3(5, 0.25, 5), 0.125, Role.FLOOR),
		_make("post", Form.BOX, Surface.Kind.METAL, Vector3(0.22, 0.9, 0.22), 0.45),
		_make("reel", Form.LYING, Surface.Kind.METAL, Vector3(0.7, 1.24, 1.24), 0.583),
		_make("rock", Form.ROCK, Surface.Kind.ROCK, Vector3(2.4, 1.8, 2.4), 0.32),
		_make("sandbags", Form.BOX, Surface.Kind.GRAVEL, Vector3(3, 1.13, 0.7), 0.315),
		_make("snag", Form.UPRIGHT, Surface.Kind.LEAVES, Vector3(0.34, 5, 0.34), 1.9),
		_make("step", Form.BOX, Surface.Kind.CONCRETE, Vector3(4, 0.3, 1.8), 0.15, Role.FLOOR),
		_make("stump", Form.UPRIGHT, Surface.Kind.LEAVES, Vector3(0.72, 0.65, 0.72), 0.175),
		_make("terminal", Form.BOX, Surface.Kind.METAL, Vector3(1.1, 1.5, 0.6), 0.75),
		_make("timber", Form.BOX, Surface.Kind.LEAVES, Vector3(5.4, 2.8, 0.24), 0.8),
		_make("tree", Form.UPRIGHT, Surface.Kind.LEAVES, Vector3(0.525, 9.846, 0.525), 4.523, Role.TREE),
		_make("truck", Form.BOX, Surface.Kind.METAL, Vector3(5.6, 1.5, 2.2), 1.53),
		_make("wall", Form.BOX, Surface.Kind.CONCRETE, Vector3(4, 3.1, 0.35), 0.95),
		_make("wattle", Form.BOX, Surface.Kind.GRASS, Vector3(4.6, 1.38, 0.14), 0.29),
		_make("well", Form.UPRIGHT, Surface.Kind.ROCK, Vector3(1.56, 1.35, 1.56), 0.175),
		_make("woodpile", Form.BOX, Surface.Kind.LEAVES, Vector3(3, 1.05, 0.95), 0.525),
	]:
		all[made.look] = made
	return all
