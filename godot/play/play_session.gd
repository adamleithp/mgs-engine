class_name PlaySession
extends Node3D

signal left

const MOST_TICKS := 5
const LONGEST_FRAME := 0.1
const DARKENED := 0.095

var sim: Sim
var rig := CameraRig.new()
var controls := Controls.new()
var running := false

var _from: Checkpoint
var _view: PlayView
var _hud := Hud.new()
var _menu := Menu.new()
var _sound := Sound.new()
var _reactions: Reactions
var _tempo := Tempo.new()
var _lens := CameraAttributesPractical.new()
var _bank := 0.0
var _peril := 0.0


static func open(level: Level, from: Checkpoint, stage: LevelView) -> PlaySession:
	return PlaySession.new(level, from, stage)


func _init(level: Level, from: Checkpoint, stage: LevelView) -> void:
	Bindings.install()
	_from = from
	sim = Sim.new(level, from)
	_view = PlayView.new(sim, stage, rig)
	_reactions = Reactions.new(sim, _view, rig, _hud, _sound)
	rig.attributes = _lens
	rig.face(from.yaw)
	var screen := CanvasLayer.new()
	screen.add_child(_hud)
	screen.add_child(_menu)
	for part: Node in [_view, rig, _sound, screen]:
		add_child(part)
	controls.looked.connect(rig.look)
	controls.asked.connect(_on_asked)
	controls.chose_uniform.connect(_on_chose_uniform)
	_menu.chosen.connect(_on_menu_chosen)


func _ready() -> void:
	rig.make_current()
	_resume()


func _exit_tree() -> void:
	_view.leave()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		pause()


func _unhandled_input(event: InputEvent) -> void:
	if running:
		controls.take(event)
		get_viewport().set_input_as_handled()


func _process(delta: float) -> void:
	var dt := minf(delta, LONGEST_FRAME)
	var pace := 1.0
	if running:
		controls.throwing = sim.throwing.aiming()
		controls.update(dt)
		pace = _tempo.update(controls.dressing, sim.close_call() != null, dt)
		_advance(dt * pace)
	_draw(dt, pace)


func pause() -> void:
	if not running:
		return
	_halt()
	_menu.open("Paused", "Everything holds still until you come back.", "Continue")


func restart() -> void:
	sim.reset(_from)
	_view.restart()
	_view.sense.sensing = false
	rig.face(_from.yaw)
	_tempo.reset()
	_bank = 0.0


func _resume() -> void:
	running = true
	_hud.show()
	_sound.hush(false)
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _halt() -> void:
	running = false
	controls.release_all()
	_hud.hide()
	_sound.hush(true)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _advance(dt: float) -> void:
	_bank = minf(_bank + dt, LevelClock.TICK * MOST_TICKS)
	while _bank >= LevelClock.TICK and running:
		_bank -= LevelClock.TICK
		sim.step(controls.command(rig.yaw, rig.pitch))
		_view.note_tick()
		for event in sim.events.list:
			_reactions.react(event)
		if sim.phase != Sim.Phase.PLAYING:
			_end_run()


func _draw(dt: float, pace: float) -> void:
	rig.zooming = running and controls.holding(Bindings.ZOOM)
	rig.startled = running and sim.close_call() != null
	_view.puffs.slow_to(pace if running else 0.0)
	_view.update(_bank / LevelClock.TICK, dt * pace if running else 0.0, dt)
	if running:
		_hud.update(sim, _playing_for(), rig.yaw, controls.dressing, dt)
	_peril = move_toward(_peril, 1.0 if sim.hunted() else 0.0, dt * 2.0)
	_lens.exposure_multiplier = 1.0 - _peril * DARKENED


func _playing_for() -> float:
	return (sim.tick - _from.tick) * LevelClock.TICK


func _end_run() -> void:
	_halt()
	if sim.phase == Sim.Phase.CAUGHT:
		_menu.open("Caught", "A guard got hold of you. Slower, lower, and dressed for the ground usually does it.", "Try again")
	else:
		_menu.open("%s reached" % sim.level.find(Place.GOAL).title(), _summary(), "Cross again")


func _summary() -> String:
	var seconds := int(_playing_for())
	var clock := "%d min %d s" % [seconds / 60, seconds % 60] if seconds >= 60 else "%d s" % seconds
	var times := sim.times_spotted
	var seen := "never spotted" if times == 0 else "spotted once" if times == 1 else "spotted %d times" % times
	return "Across in %s, %s." % [clock, seen]


func _on_menu_chosen() -> void:
	if sim.phase != Sim.Phase.PLAYING:
		restart()
	_resume()


func _on_chose_uniform(index: int) -> void:
	sim.camouflage.wear(index as Uniforms.Id)


func _on_asked(what: StringName) -> void:
	match what:
		Bindings.SENSE:
			_view.sense.sensing = not _view.sense.sensing
			_sound.play("sense_on" if _view.sense.sensing else "sense_off")
		Bindings.SHOULDER:
			rig.shoulder *= -1.0
		Bindings.PAUSE:
			pause()
		Bindings.ESCAPE:
			left.emit()
		Bindings.NEXT_UNIFORM:
			_change_uniform(1)
		Bindings.PREVIOUS_UNIFORM:
			_change_uniform(-1)
		Bindings.NEXT_ITEM:
			_change_item(1)
		Bindings.PREVIOUS_ITEM:
			_change_item(-1)


func _change_uniform(by: int) -> void:
	sim.camouflage.wear(posmod(sim.camouflage.uniform + by, Uniforms.NAMES.size()) as Uniforms.Id)


func _change_item(by: int) -> void:
	sim.throwing.select(posmod(sim.throwing.selected + by, Items.NAMES.size()) as Items.Kind)
	_sound.play("tick")
