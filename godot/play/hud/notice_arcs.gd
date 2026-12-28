class_name NoticeArcs
extends Control

const RADIUS := 150.0
const HALF_WIDTH := 0.3
const THINNEST := 0.02
const NOTICEABLE := 0.02
const POINTS := 24
const BACK := Color(0.094, 0.07, 0.035, 0.5)
const CLOSING := Color("fff7e4")

var _sim: Sim
var _yaw := 0.0
var _drawn := false


func update(sim: Sim, yaw: float) -> void:
	_sim = sim
	_yaw = yaw
	var needed := sim.phase == Sim.Phase.PLAYING and sim.guards.any(func(guard: Guard) -> bool: return _shows(guard))
	if needed or _drawn:
		queue_redraw()
	_drawn = needed


func _draw() -> void:
	if not _drawn:
		return
	for guard in _sim.guards:
		if _shows(guard):
			_draw_notice(guard, _yaw - Flat.yaw_of(guard.position - _sim.player.position))


func _shows(guard: Guard) -> bool:
	return guard.present and guard.notice > NOTICEABLE


func _draw_notice(guard: Guard, towards: float) -> void:
	var closing := guard.state == Guard.State.DOUBLE_TAKE
	var filled := guard.double_take_left() if closing else minf(1.0, guard.notice)
	_draw_arc(towards, HALF_WIDTH, BACK, 17.0 if closing else 9.0)
	_draw_arc(towards, lerpf(THINNEST, HALF_WIDTH, filled), _colour(guard), 12.0 if closing else 5.0)


func _draw_arc(towards: float, half: float, colour: Color, width: float) -> void:
	var middle := size * 0.5
	var from := towards - half - PI * 0.5
	var to := towards + half - PI * 0.5
	draw_arc(middle, RADIUS, from, to, POINTS, colour, width, true)
	for end: float in [from, to]:
		draw_circle(middle + Vector2.from_angle(end) * RADIUS, width * 0.5, colour, true, -1.0, true)


func _colour(guard: Guard) -> Color:
	match guard.state:
		Guard.State.DOUBLE_TAKE:
			return CLOSING
		Guard.State.ALERT:
			return Ink.ALARM
	return Ink.WARN if guard.notice >= GuardTuning.CURIOUS_AT else Ink.PAPER
