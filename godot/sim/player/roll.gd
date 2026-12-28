class_name Roll
extends Activity

var side: float
var time := 0.0


func _init(body: Body, towards: float) -> void:
	side = towards
	body.events.add(SimEvent.Type.ROLL)


func mode(_body: Body) -> Mode:
	return Mode.ROLL


func progress() -> float:
	return minf(1.0, time / PlayerTuning.ROLL_TIME)


func step(body: Body, _command: Command, _hands: Command.Hands, dt: float) -> Activity:
	time += dt
	var ease_in_out := sin(PI * progress())
	body.drive(PlayerTuning.ROLL_SPEED * (0.35 + 0.65 * ease_in_out), body.facing + side * PI * 0.5)
	body.travel(dt)
	if body.airborne:
		return null
	if time < PlayerTuning.ROLL_TIME:
		return self
	body.velocity.x *= 0.2
	body.velocity.z *= 0.2
	return null
