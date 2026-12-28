class_name Dive
extends Activity

var time := 0.0
var landed_at := -1.0


func _init(body: Body) -> void:
	body.stance = Stance.Kind.PRONE
	body.drive(PlayerTuning.DIVE_SPEED, body.facing)
	body.velocity.y = PlayerTuning.DIVE_LIFT
	body.events.add(SimEvent.Type.DIVE)


func mode(_body: Body) -> Mode:
	return Mode.DIVE


func landed() -> bool:
	return landed_at >= 0.0


func step(body: Body, _command: Command, _hands: Command.Hands, dt: float) -> Activity:
	time += dt
	body.fall(dt)
	var drag := PlayerTuning.DIVE_DRAG if landed() else PlayerTuning.DIVE_AIR_DRAG
	body.drive(0.0 if _wall_ahead(body) else maxf(0.0, body.speed() - drag * dt), body.facing)

	body.push(body.velocity * dt, false)
	var grounded := body.physics.grounded
	body.position += body.physics.moved
	if grounded and body.velocity.y < 0.0:
		_touch_down(body)
	if time < PlayerTuning.DIVE_TIME:
		return self
	if grounded:
		_come_to_rest(body)
	else:
		body.drop()
	return null


func _wall_ahead(body: Body) -> bool:
	var ahead := Flat.heading(body.facing)
	var head := body.position + ahead * 0.3 + Vector3.UP * 0.45
	return body.physics.sweep_sphere(head, PlayerTuning.PRONE_PROBE, ahead * 0.4) and absf(body.physics.sweep_normal.y) < 0.6


func _touch_down(body: Body) -> void:
	if not landed():
		landed_at = time
		body.events.add(SimEvent.Type.LAND).speed = maxf(5.0, -body.velocity.y)
	body.velocity.y = 0.0
	body.read_surface()


func _come_to_rest(body: Body) -> void:
	var yaw := body.lying.heading_near(body.position, body.facing)
	if is_nan(yaw):
		body.stance = Stance.Kind.CROUCH
	else:
		body.facing = yaw
