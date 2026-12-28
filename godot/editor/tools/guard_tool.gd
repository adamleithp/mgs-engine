class_name GuardTool
extends EditTool


func name() -> String:
	return "Guard"


func hint() -> String:
	return "Click where a new guard appears at %s, then keep clicking to give them a walk." % LevelClock.text(bench.playhead.tick)


func press(at: Pointer, _picked: Handle) -> void:
	if not at.on_ground:
		return
	var id := bench.level.unused_id(GuardPost.new())
	var guard := Timetable.begin(id, "Guard %s" % id.get_slice("-", 1), at.spot, bench.playhead.tick)
	bench.add("Add %s" % id, guard)
	bench.take_up(WalkTool.new(bench))
