class_name Locomotion
extends Activity

var _wall_push := 0.0
var _cover_delay := 0.0


func mode(body: Body) -> Mode:
	return Mode.AIR if body.airborne else Mode.GROUND


func takes_presses() -> bool:
	return true


func reset() -> void:
	_wall_push = 0.0
	_cover_delay = 0.0


func delay_cover() -> void:
	_cover_delay = PlayerTuning.COVER_RETRY_DELAY


func rest(dt: float) -> void:
	_cover_delay = maxf(0.0, _cover_delay - dt)


func step(body: Body, command: Command, hands: Command.Hands, dt: float) -> Activity:
	var wish := command.wish()
	var target := _target_speed(body, command, wish.length(), hands) * (1.0 - body.landing * 0.7)
	target *= _steer(body, command, wish, hands, dt)
	_accelerate(body, wish, target, hands, dt)
	body.travel(dt)
	var may_press := (
		hands == Command.Hands.FREE and not command.sprint
		and body.stance != Stance.Kind.PRONE and not body.airborne
	)
	if not may_press:
		_wall_push = 0.0
		return self
	var cover := _press_wall(body, wish, dt)
	return cover if cover else self


func _target_speed(body: Body, command: Command, amount: float, hands: Command.Hands) -> float:
	if amount == 0.0:
		return 0.0
	var slow := Stance.by_lowness(body.lowness, PlayerTuning.SLOW_SPEED)
	var normal := Stance.by_lowness(body.lowness, PlayerTuning.NORMAL_SPEED)
	if hands == Command.Hands.AIMING:
		if body.stance == Stance.Kind.PRONE:
			return 0.0
		return (slow if command.slow else normal * PlayerTuning.AIM_SPEED) * amount
	if command.sprint and amount > 0.6:
		return Stance.by_lowness(body.lowness, PlayerTuning.FAST_SPEED)
	if command.slow:
		return slow * amount
	return slow * amount / 0.5 if amount <= 0.5 else lerpf(slow, normal, (amount - 0.5) / 0.5)


func _steer(body: Body, command: Command, wish: Vector3, hands: Command.Hands, dt: float) -> float:
	var turn_rate := Stance.by_lowness(body.lowness, PlayerTuning.TURN_RATE)
	if hands == Command.Hands.AIMING:
		body.reversing = false
		body.turn(rotate_toward(body.facing, command.yaw, turn_rate * 0.8 * dt))
		return 1.0
	if wish == Vector3.ZERO:
		return 1.0
	if body.stance == Stance.Kind.PRONE:
		return _steer_crawl(body, wish, turn_rate, dt)
	return _steer_upright(body, wish, turn_rate, dt)


func _steer_upright(body: Body, wish: Vector3, turn_rate: float, dt: float) -> float:
	var heading := Flat.yaw_of(wish)
	var off := absf(angle_difference(body.facing, heading))
	if not body.airborne:
		body.turn(rotate_toward(body.facing, heading, _turn_rate_at_speed(body, turn_rate) * dt))
	return 0.0 if off > 2.2 and body.speed() > 3.0 else 1.0


func _steer_crawl(body: Body, wish: Vector3, turn_rate: float, dt: float) -> float:
	var heading := Flat.yaw_of(wish)
	var off := absf(angle_difference(body.facing, heading))
	if off > 2.1:
		body.reversing = true
	elif off < 1.3:
		body.reversing = false
	var face := wrapf(heading + PI, -PI, PI) if body.reversing else heading
	if not body.airborne:
		body.turn(rotate_toward(body.facing, face, _turn_rate_at_speed(body, turn_rate) * dt))
	var lined_up := clampf(1.25 - absf(angle_difference(body.facing, face)), 0.0, 1.0)
	return lined_up * (0.65 if body.reversing else 1.0)


func _turn_rate_at_speed(body: Body, rate: float) -> float:
	return lerpf(rate, PlayerTuning.TURN_RATE_SPRINT, clampf((body.speed() - 3.0) / 3.0, 0.0, 1.0))


func _accelerate(body: Body, wish: Vector3, target: float, hands: Command.Hands, dt: float) -> void:
	if body.airborne and wish == Vector3.ZERO:
		return
	var rate := PlayerTuning.AIR_CONTROL
	if not body.airborne:
		rate = Stance.by_lowness(body.lowness, PlayerTuning.BRAKE if target < body.speed() else PlayerTuning.ACCEL)
	var wanted := _heading(body, wish, hands) * target
	var flat := Vector3(body.velocity.x, 0.0, body.velocity.z).move_toward(wanted, rate * dt)
	body.velocity.x = flat.x
	body.velocity.z = flat.z


func _heading(body: Body, wish: Vector3, hands: Command.Hands) -> Vector3:
	if wish == Vector3.ZERO:
		return wish
	var forward := Flat.heading(body.facing)
	if body.stance == Stance.Kind.PRONE:
		return -forward if body.reversing else forward
	var direction := wish.normalized()
	if body.speed() <= 1.0 or hands == Command.Hands.AIMING:
		return direction
	return direction.lerp(forward, clampf((body.speed() - 1.0) / 5.0, 0.0, 1.0) * 0.75)


func _press_wall(body: Body, wish: Vector3, dt: float) -> WallCover:
	var direction := wish.normalized()
	var hit: RayHit = null
	if wish.length() > 0.4 and _cover_delay == 0.0:
		hit = body.feel_wall(direction, 0.75, 0.2)
	if not hit or -Vector3(hit.normal.x, 0.0, hit.normal.z).normalized().dot(direction) <= 0.8:
		_wall_push = 0.0
		return null
	_wall_push += dt
	if _wall_push < PlayerTuning.COVER_ENTER_TIME:
		return null
	_wall_push = 0.0
	return WallCover.new(body, hit)
