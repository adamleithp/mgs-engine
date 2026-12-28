class_name GuardPost
extends Placement

enum Ending { STAY, LEAVE, REPEAT }

const ENDINGS: Array[String] = ["stay", "leave", "repeat"]

var name: String
var stops: Array[Stop] = []
var ending := Ending.STAY
var back_at: int
var round: Round:
	get:
		if not round:
			round = Round.new(_level, self)
		return round

var _level: Level


func kind() -> Kind:
	return Kind.GUARD


func title() -> String:
	return name


func read(written: Dictionary) -> void:
	id = written.id
	name = written.name
	ending = ENDINGS.find(written.ending) as Ending
	back_at = written.get("back_at", 0)
	stops.clear()
	var rows: Array = written.stops
	for row: Dictionary in rows:
		stops.append(Stop.from(row))
	move_to(stops[0].at)


func write() -> Dictionary:
	var rows: Array[Dictionary] = []
	for stop in stops:
		rows.append(stop.write())
	var written := {id = id, name = name, ending = ENDINGS[ending], stops = rows}
	if ending == Ending.REPEAT:
		written.back_at = back_at
	return written


func plan(level: Level) -> void:
	_level = level
	round = null
