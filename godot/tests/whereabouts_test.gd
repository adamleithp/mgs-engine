extends TestCase

var _level := LevelStore.load_level("marrow_valley")
var _bench := Workbench.new(_level)


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		_bench.camera.free()


func test_what_is_copied_reads_back_to_the_same_thing() -> void:
	var guard := _level.guards[1]
	_bench.selection.pick(guard, 2)
	_bench.playhead.seek(1525)
	var said := _bench.whereabouts(Vector2(-1.5, -14.5))
	var heard := Whereabouts.parse(_level, said)
	same([heard.at, heard.tick, heard.id, heard.stop], [Vector2(-1.5, -14.5), 1525, "guard-2", 2], said)
	_bench.selection.clear()
	_bench.playhead.seek(0)
	check(_bench.go_to(said), "goes there")
	same([_bench.selection.guard, _bench.selection.stop, _bench.playhead.tick], [guard, 2, 1525], "guard, stop and time")


func test_a_part_of_it_is_enough() -> void:
	same(Whereabouts.parse(_level, "g6.95").at, Vector2(-0.5, -14.5), "a place")
	same(Whereabouts.parse(_level, "@01:00").tick, 3600, "a time")
	same(Whereabouts.parse(_level, "GUARD-2, 00:10").id, "guard-2", "a guard")


func test_a_stop_the_guard_does_not_have_selects_the_guard() -> void:
	check(_bench.go_to("guard-2 stop 40"), "goes there")
	same([_bench.selection.guard, _bench.selection.stop], [_level.guards[1], Selection.NONE], "only the guard")


func test_names_still_find_things() -> void:
	check(_bench.go_to("old croft"), "a name")
	same(_bench.selection.subject, _level.find("place-4"), "the area")
	check(not _bench.go_to("nowhere at all"), "nothing by that name")
