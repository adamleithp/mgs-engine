class_name Whereabouts
extends RefCounted

const NOT_SAID := -1

var at := Vector2.INF
var tick := NOT_SAID
var id := ""
var stop := NOT_SAID


func says_something() -> bool:
	return at.is_finite() or tick != NOT_SAID or id != ""


func text(level: Level) -> String:
	var parts := PackedStringArray([GridRef.text(level, at), "@" + LevelClock.text(tick)])
	if id:
		parts.append(id)
	if stop != NOT_SAID:
		parts.append("stop %d" % (stop + 1))
	var near := level.place_near(at)
	if near:
		parts.append("(%s)" % near.name)
	return " ".join(parts)


static func parse(level: Level, written: String) -> Whereabouts:
	var found := Whereabouts.new()
	var words := written.get_slice("(", 0).replace(",", " ").to_lower().split(" ", false)
	for i in words.size():
		var word := words[i]
		var moment := LevelClock.parse(word.trim_prefix("@"))
		var spot := GridRef.parse(level.half_size, word)
		if level.find(word):
			found.id = word
		elif moment >= 0:
			found.tick = moment
		elif spot.is_finite():
			found.at = spot
		elif word == "stop" and i + 1 < words.size() and words[i + 1].is_valid_int():
			found.stop = int(words[i + 1]) - 1
	return found
