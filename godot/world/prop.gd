class_name Prop
extends Placement

const SLENDER_RADIUS := 0.5
const SLENDER_HEIGHT := 2.0

var look: String:
	set(value):
		look = value
		made_as = PropKind.of(value)
var rise: float
var yaw: float
var size: Vector3
var seed_value: int
var made_as: PropKind

var top: float:
	get:
		return rise + size.y * 0.5
var bottom: float:
	get:
		return rise - size.y * 0.5
var is_slender: bool:
	get:
		return made_as.form == PropKind.Form.UPRIGHT and size.x * 0.5 < SLENDER_RADIUS and size.y > SLENDER_HEIGHT


static func new_of(name: String, target: Vector2) -> Prop:
	var prop := Prop.new()
	prop.look = name
	prop.size = prop.made_as.size
	prop.rise = prop.made_as.rise
	prop.move_to(target)
	return prop


func kind() -> Kind:
	return Kind.PROP


func title() -> String:
	return "%s (%s)" % [look, id]


func read(written: Dictionary) -> void:
	super(written)
	look = written.look
	rise = written.rise
	yaw = written.yaw
	var extents: Array[float] = []
	extents.assign(written.size as Array)
	size = Vector3(extents[0], extents[1], extents[2])
	seed_value = written.get("seed", 0)


func write() -> Dictionary:
	var written := super()
	written.look = look
	written.rise = snappedf(rise, 0.001)
	written.yaw = snappedf(yaw, 0.0001)
	written.size = [snappedf(size.x, 0.001), snappedf(size.y, 0.001), snappedf(size.z, 0.001)]
	if seed_value:
		written.seed = seed_value
	return written


func reach() -> float:
	return Vector2(size.x, size.z).length() * 0.5


func covers(px: float, pz: float, margin: float) -> bool:
	var across := px - x
	var down := pz - z
	var turn_x := cos(yaw)
	var turn_z := sin(yaw)
	return (
		absf(across * turn_x - down * turn_z) <= size.x * 0.5 + margin
		and absf(across * turn_z + down * turn_x) <= size.z * 0.5 + margin
	)


func resized(axis: int, wanted: float) -> Vector3:
	var fresh := size
	fresh[axis] = wanted
	match made_as.form:
		PropKind.Form.UPRIGHT, PropKind.Form.ROCK:
			if axis != 1:
				fresh.x = wanted
				fresh.z = wanted
		PropKind.Form.LYING, PropKind.Form.PIPE:
			if axis != 0:
				fresh.y = wanted
				fresh.z = wanted
	return fresh


func placed(level: Level) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, yaw), Vector3(x, level.height(x, z) + rise, z))
