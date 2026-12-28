extends TestCase

var _level: Level
var _history: EditHistory


func _init() -> void:
	var crate := Prop.new_of("crate", Vector2(5.0, 5.0))
	_level = Field.new().with(crate).post(Vector2(-8.0, 0.0), 0.0).post(Vector2(-12.0, 0.0), 0.0).open()
	_history = EditHistory.new(_level)


func test_undo_and_redo_give_back_the_same_level() -> void:
	var before := LevelStore.text(_level)
	var moved := _level.guards[0].write()
	var stops: Array = moved.stops
	var first: Dictionary = stops[0]
	first.x = -3.0
	_history.once("Move", _level.guards[0], moved)
	var removal := _history.begin("Remove")
	removal.remove(_level.guards[0])
	_history.keep(removal)
	var addition := _history.begin("Add")
	var barrel := Prop.new_of("barrel", Vector2(1.0, 1.0))
	barrel.id = _level.unused_id(barrel)
	addition.add(barrel)
	_history.keep(addition)
	var after := LevelStore.text(_level)
	for i in 3:
		_history.undo()
	same(LevelStore.text(_level), before, "after undoing everything")
	for i in 3:
		_history.redo()
	same(LevelStore.text(_level), after, "after redoing everything")


func test_an_abandoned_drag_leaves_nothing_behind() -> void:
	var before := LevelStore.text(_level)
	var drag := _history.begin("Move")
	var written := _level.props[0].write()
	written.x = 9.0
	drag.rewrite(_level.props[0], written)
	_history.abandon(drag)
	same(LevelStore.text(_level), before, "after giving up the drag")
	same(_history.undo(), "", "nothing to undo")


func test_a_level_file_reads_back_to_itself() -> void:
	var level := LevelStore.load_level("marrow_valley")
	var text := LevelStore.text(level)
	var written: Dictionary = JSON.parse_string(text)
	same(LevelStore.text(LevelStore.read(level.id, written, level.terrain)), text, "written, read and written again")


func test_moving_a_crate_moves_the_way_round_it() -> void:
	var nav := _level.nav
	check(not nav.walkable(5.0, 5.0), "blocked where it stands")
	var written := _level.props[0].write()
	written.x = -20.0
	_history.once("Move", _level.props[0], written)
	check(nav.walkable(5.0, 5.0), "clear where it stood")
	check(not nav.walkable(-20.0, 5.0), "blocked where it went")


func test_every_walk_in_marrow_valley_can_be_walked() -> void:
	for problem in Problem.all_in(LevelStore.load_level("marrow_valley")):
		failures.append(problem.text)


func test_quick_edits_of_one_kind_undo_together() -> void:
	var before := LevelStore.text(_level)
	for x: float in [6.0, 7.0, 8.0]:
		var written := _level.props[0].write()
		written.x = x
		_history.once("Move", _level.props[0], written)
	_history.undo()
	same(LevelStore.text(_level), before, "one undo takes back all three")


func test_only_guards_whose_way_changed_get_a_new_round() -> void:
	var round := _level.guards[0].round
	var written := _level.props[0].write()
	written.x = 5.01
	_history.once("Nudge", _level.props[0], written)
	same(_level.guards[0].round, round, "a nudge that blocks nothing new")
	written = _level.props[0].write()
	written.x = 12.0
	_history.once("Move", _level.props[0], written)
	check(_level.guards[0].round != round, "a move that opens and blocks ground")


func test_what_stands_near_is_known_after_a_move() -> void:
	var crate := _level.props[0]
	var written := crate.write()
	written.x = -20.0
	_history.once("Move", crate, written)
	check(not _level.props_around(5.0, 5.0).has(crate), "gone from where it stood")
	check(_level.props_around(-20.0, 5.0).has(crate), "found where it stands")
	_history.undo()
	check(_level.props_around(5.0, 5.0).has(crate), "back after undoing")
