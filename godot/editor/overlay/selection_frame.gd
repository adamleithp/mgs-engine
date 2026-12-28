class_name SelectionFrame
extends Ribbon

const AROUND := 40
const PLANT_REACH := 0.9


func _init() -> void:
	super(1.8)


func surround(level: Level, subject: Placement) -> void:
	start()
	var prop := subject as Prop
	var plant := subject as Plant
	var place := subject as Place
	if prop:
		_box(level, prop)
	elif plant:
		_circle(level, plant.at, plant.size * PLANT_REACH)
	elif place:
		_circle(level, place.at, place.radius)
	elif subject and not subject is GuardPost:
		_circle(level, subject.at, 0.45)
	finish()


func _box(level: Level, prop: Prop) -> void:
	var at := prop.placed(level)
	var half := prop.size * 0.5 + Vector3.ONE * 0.05
	for side: float in [-1.0, 1.0]:
		for other: float in [-1.0, 1.0]:
			_edge(at, Vector3(-half.x, side * half.y, other * half.z), Vector3(half.x, side * half.y, other * half.z))
			_edge(at, Vector3(side * half.x, -half.y, other * half.z), Vector3(side * half.x, half.y, other * half.z))
			_edge(at, Vector3(side * half.x, other * half.y, -half.z), Vector3(side * half.x, other * half.y, half.z))


func _edge(at: Transform3D, from: Vector3, to: Vector3) -> void:
	segment(at * from, at * to, 0.0, Look.STRAW)


func _circle(level: Level, centre: Vector2, radius: float) -> void:
	var from := level.standing_at(centre + Vector2(radius, 0.0))
	for step in range(1, AROUND + 1):
		var to := level.standing_at(centre + Vector2.from_angle(step * TAU / AROUND) * radius)
		segment(from, to, 0.0, Look.STRAW)
		from = to
