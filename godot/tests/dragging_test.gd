extends TestCase

var _level: Level
var _bench: Workbench
var _before: String


func _init() -> void:
	var walker := Timetable.begin("", "Walker", Vector2(-8.0, 0.0), 0)
	_level = Field.new().with(Prop.new_of("crate", Vector2(5.0, 5.0))).with(walker).open()
	Timetable.append_stop(_level.nav, walker, Vector2(8.0, 0.0), Timetable.STROLL)
	walker.plan(_level)
	_bench = Workbench.new(_level)
	_bench.take_up_tool(Toolbox.SELECT)
	_before = LevelStore.text(_level)


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and _bench:
		_bench.camera.free()
		_bench.tool = null


func _pointer(at: Vector2) -> Pointer:
	var pointer := Pointer.new()
	pointer.ground = at
	pointer.screen = at * 100.0
	return pointer


func _grab(placed: Placement, is_body := false) -> void:
	var handle := Handle.of(placed, Vector2.ZERO, 4.0)
	handle.is_body = is_body
	_bench.tool.press(_pointer(placed.at), handle)


func _drag_crate_by(shift: Vector2) -> void:
	_grab(_level.props[0])
	_bench.tool.drag(_pointer(_level.props[0].at + shift))


func test_a_drag_moves_what_was_grabbed_and_undoes_as_one() -> void:
	_drag_crate_by(Vector2(2.0, 0.0))
	_bench.tool.drag(_pointer(Vector2(9.0, 5.0)))
	_bench.tool.release(_pointer(Vector2(9.0, 5.0)))
	same(_level.props[0].at, Vector2(9.0, 5.0), "where it was dropped")
	_bench.undo()
	same(LevelStore.text(_level), _before, "after one undo")


func test_undoing_in_mid_drag_ends_the_drag() -> void:
	_drag_crate_by(Vector2(2.0, 0.0))
	_bench.undo()
	same(LevelStore.text(_level), _before, "put back")
	_bench.tool.drag(_pointer(Vector2(9.0, 9.0)))
	_bench.tool.release(_pointer(Vector2(9.0, 9.0)))
	same(LevelStore.text(_level), _before, "the rest of the drag does nothing")


func test_another_edit_in_mid_drag_keeps_the_drag_so_far() -> void:
	_drag_crate_by(Vector2(2.0, 0.0))
	_bench.turn_selected(1.0)
	_bench.tool.drag(_pointer(Vector2(9.0, 9.0)))
	same(_level.props[0].at, Vector2(7.0, 5.0), "stays where the turn found it")
	_bench.undo()
	_bench.undo()
	same(LevelStore.text(_level), _before, "both undo")


func test_deselecting_in_mid_drag_does_not_lose_the_thing_in_hand() -> void:
	_drag_crate_by(Vector2(2.0, 0.0))
	_bench.selection.clear()
	_bench.tool.drag(_pointer(Vector2(9.0, 9.0)))
	_bench.tool.release(_pointer(Vector2(9.0, 9.0)))
	same(_level.props[0].at, Vector2(9.0, 9.0), "still in hand")


func test_dragging_a_guard_says_where_they_are_at_this_moment() -> void:
	var guard := _level.guards[0]
	_bench.playhead.seek(400)
	_grab(guard, true)
	_bench.tool.drag(_pointer(Vector2(0.0, 6.0)))
	_bench.tool.drag(_pointer(Vector2(0.0, 9.0)))
	_bench.tool.release(_pointer(Vector2(0.0, 9.0)))
	same([guard.stops.size(), _bench.selection.stop], [3, 1], "one new stop, and it is selected")
	var pose := RoundPose.new()
	guard.round.sample(400, pose)
	near(Vector2(pose.position.x, pose.position.z).distance_to(Vector2(0.0, 9.0)), 0.0, 0.01, "there at that moment")


func test_giving_up_on_a_guard_drag_selects_what_was_selected_before() -> void:
	var guard := _level.guards[0]
	_bench.playhead.seek(400)
	_grab(guard, true)
	_bench.tool.drag(_pointer(Vector2(0.0, 6.0)))
	_bench.take_up_tool(Toolbox.SELECT)
	same(LevelStore.text(_level), _before, "put back")
	same([_bench.selection.subject, _bench.selection.stop], [guard, Selection.NONE], "the guard, and none of their stops")
