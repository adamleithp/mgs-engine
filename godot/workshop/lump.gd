class_name Lump
extends RefCounted

enum Form { CONE, BALL, BOX }

var form: Form
var at: Vector3
var end: Vector3
var size: Vector3
var end_radius := 0.0
var rounding := 0.0

var colour := Color.BLACK
var is_cloth := false
var melt := 0.01
var carves := false
var bone := Rig.FREE


static func cone(from: Vector3, to: Vector3, from_radius: float, to_radius: float) -> Lump:
	var made := _made(Form.CONE, from, Vector3.ONE * from_radius)
	made.end = to
	made.end_radius = to_radius
	return made


static func ball(centre: Vector3, radii: Vector3) -> Lump:
	return _made(Form.BALL, centre, radii)


static func box(centre: Vector3, half: Vector3, round_by: float) -> Lump:
	var made := _made(Form.BOX, centre, half)
	made.rounding = round_by
	return made


func in_colour(hex: String, melts := 0.01, moves_with := Rig.FREE) -> Lump:
	colour = Color(hex)
	melt = melts
	bone = moves_with
	return self


func in_cloth(cloth: Cloth, melts := Cloth.MELT, moves_with := Rig.FREE) -> Lump:
	is_cloth = cloth.camouflaged
	return in_colour(cloth.colour, melts, moves_with)


func cutting() -> Lump:
	carves = true
	return self


func both_sides() -> Array[Lump]:
	var other := Lump.new()
	other.form = form
	other.at = at * Rig.MIRROR
	other.end = end * Rig.MIRROR
	other.size = size
	other.end_radius = end_radius
	other.rounding = rounding
	other.colour = colour
	other.is_cloth = is_cloth
	other.melt = melt
	other.carves = carves
	other.bone = bone + Rig.OTHER_SIDE if bone >= Rig.Bone.UPPER_ARM_L else bone
	return [self, other]


func bounds() -> AABB:
	if form != Form.CONE:
		return AABB(at - size, size * 2.0)
	return AABB(at, Vector3.ZERO).expand(end).grow(maxf(size.x, end_radius))


func distance(p: Vector3) -> float:
	match form:
		Form.CONE:
			var length := end - at
			var along := clampf((p - at).dot(length) / length.length_squared(), 0.0, 1.0)
			return p.distance_to(at.lerp(end, along)) - lerpf(size.x, end_radius, along)
		Form.BALL:
			var scaled := (p - at) / size
			var out := scaled.length()
			var steepness := (scaled / size).length()
			return -minf(size.x, minf(size.y, size.z)) if steepness < 1e-6 else out * (out - 1.0) / steepness
	var q := (p - at).abs() - size + Vector3.ONE * rounding
	return q.max(Vector3.ZERO).length() + minf(maxf(q.x, maxf(q.y, q.z)), 0.0) - rounding


static func _made(as_form: Form, centre: Vector3, radii: Vector3) -> Lump:
	var made := Lump.new()
	made.form = as_form
	made.at = centre
	made.size = radii
	return made


class Cloth:
	const MELT := 0.035
	var colour: String
	var camouflaged: bool

	func _init(hex: String, takes_camouflage: bool) -> void:
		colour = hex
		camouflaged = takes_camouflage
