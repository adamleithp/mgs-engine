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
	_history.begin("Remove")
	_history.remove(_level.guards[0])
	_history.finish()
	_history.begin("Add")
	var barrel := Prop.new_of("barrel", Vector2(1.0, 1.0))
	barrel.id = _level.unused_id(barrel)
	_history.add(barrel)
	_history.finish()
	var after := LevelStore.text(_level)
	for i in 3:
		_history.undo()
	same(LevelStore.text(_level), before, "after undoing everything")
	for i in 3:
		_history.redo()
	same(LevelStore.text(_level), after, "after redoing everything")


func test_an_abandoned_drag_leaves_nothing_behind() -> void:
	var before := LevelStore.text(_level)
	_history.begin("Move")
	var written := _level.props[0].write()
	written.x = 9.0
	_history.rewrite(_level.props[0], written)
	_history.cancel()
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
