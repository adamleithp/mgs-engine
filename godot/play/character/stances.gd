class_name Stances

const ANKLE := 0.09
const WALKING := 0.0
const CREEPING := 1.0


static func stand(k: PoseKeys, i: PoseInput) -> void:
	var run := smoothstep(2.0, 5.6, i.speed)
	var go := smoothstep(0.05, 0.7, i.speed)
	var cycle := Stance.stride_length(WALKING, i.speed)
	var duty := minf(lerpf(0.6, 0.4, run), 1.0 / cycle)
	var reach := cycle * duty * 0.5 * go
	var wave := i.gait * TAU
	var breath := sin(i.time * 1.7) * 0.004
	k.pelvis = Vector3(0.0, 0.925 - 0.035 * go + breath + cos(wave * 2.0 + 0.5) * lerpf(0.014, 0.036, run) * go, -0.01)
	k.hips = lerpf(0.03, 0.06, go) + run * 0.2
	k.chest = lerpf(0.04, 0.1, go) + run * 0.3
	k.head = lerpf(0.02, 0.05, go)
	k.sway = sin(wave) * lerpf(0.1, 0.24, run) * go
	for n in 2:
		var side := PoseKeys.SIDES[n]
		var step := Stride.at(i.gait + n * 0.5, duty, reach, lerpf(0.09, 0.3, run) * go)
		var rest_z := 0.07 if n == 0 else -0.08
		var foot := k.feet[n]
		foot.target = Vector3(
			side * lerpf(0.13, 0.085, go) + i.travel.x * step.along,
			ANKLE + step.up + maxf(0.0, step.toe) * 0.1 * go,
			i.travel.y * step.along + rest_z * (1.0 - go),
		)
		foot.pitch = step.toe * go * maxf(0.0, i.travel.y)
		foot.pole = Vector3(side * 0.12, 0.1, 1.0)
		var swing := _arm_swing(i.gait, n) * go
		var pumping := Vector3(side * lerpf(0.27, 0.2, clampf(swing, 0.0, 1.0)), 1.1 + swing * 0.13, 0.17 + swing * 0.29)
		var hand := k.hands[n]
		hand.target = Vector3(side * 0.265, 0.84 + breath, 0.05 + swing * 0.2).lerp(pumping, run)
		hand.pole = Vector3(side * 0.35, -0.2, -1.0)


static func crouch(k: PoseKeys, i: PoseInput) -> void:
	var fast := smoothstep(1.9, 3.3, i.speed)
	var go := smoothstep(0.05, 0.6, i.speed)
	var duty := lerpf(0.64, 0.46, fast)
	var reach := minf(0.46, Stance.stride_length(CREEPING, i.speed) * duty * 0.5) * go
	var wave := i.gait * TAU
	var breath := sin(i.time * 1.5) * 0.005
	k.pelvis = Vector3(0.0, lerpf(0.44, 0.585, go) + breath + cos(wave * 2.0 + 0.6) * 0.014 * go, lerpf(-0.1, -0.13, go))
	k.hips = lerpf(0.32, 0.52, go)
	k.chest = lerpf(0.42, 0.78, go)
	k.head = lerpf(0.06, 0.02, go)
	k.sway = sin(wave) * 0.12 * go
	for n in 2:
		var side := PoseKeys.SIDES[n]
		var step := Stride.at(i.gait + n * 0.5, duty, reach, 0.12 * go)
		var foot := k.feet[n]
		var stepping := Vector3(side * 0.13 + i.travel.x * step.along, ANKLE + step.up + maxf(0.0, step.toe) * 0.08, i.travel.y * step.along)
		var kneeling := Vector3(0.15, ANKLE, 0.2) if n == 0 else Vector3(-0.12, 0.17, -0.42)
		foot.target = kneeling.lerp(stepping, go)
		foot.pitch = lerpf(0.0 if n == 0 else 1.05, step.toe * maxf(0.0, i.travel.y), go)
		foot.pole = Vector3(side * 0.3, 0.1, 1.0)
		var swing := _arm_swing(i.gait, n) * go
		var resting := Vector3(0.17, 0.56, 0.24) if n == 0 else Vector3(-0.17, 0.42, 0.2)
		var hand := k.hands[n]
		hand.target = resting.lerp(Vector3(side * 0.21, 0.62 + swing * 0.05, 0.36 + swing * 0.14), go)
		hand.pole = Vector3(side * 0.8, -0.35, -0.7)


static func prone(k: PoseKeys, i: PoseInput) -> void:
	var go := smoothstep(0.03, 0.3, i.speed)
	var wave := i.gait * TAU
	var breath := sin(i.time * 1.4) * 0.004
	k.pelvis = Vector3(sin(wave) * 0.025 * go, 0.155 + breath, -0.06)
	k.hips = 1.54
	k.chest = 1.3
	k.head = 0.42
	k.sway = sin(wave) * 0.2 * go
	for n in 2:
		var side := PoseKeys.SIDES[n]
		var knee_up := cos((i.gait + n * 0.5) * TAU)
		var drawn := (0.5 + 0.5 * knee_up) * go
		var foot := k.feet[n]
		foot.target = Vector3(side * (0.15 + 0.12 * drawn), 0.075, -0.88 + 0.36 * drawn)
		foot.pitch = 1.35 - 0.3 * drawn
		foot.pole = Vector3(side, 0.12, 0.25)
		var pull := -knee_up * go
		var lift := maxf(0.0, sin((i.gait + (1 - n) * 0.5) * TAU)) * 0.05 * go
		var hand := k.hands[n]
		hand.target = Vector3(side * (0.17 + 0.03 * pull), 0.045 + lift, 0.66 + 0.16 * pull)
		hand.pole = Vector3(side, -0.15, -0.5)


static func wall_stand(k: PoseKeys, i: PoseInput) -> void:
	_lean_on_wall(k, i, WallPose.STANDING)
	for n in 2:
		var side := PoseKeys.SIDES[n]
		k.hands[n].target = Vector3(side * 0.34, 0.88 + side * 0.02, -0.12)
		k.hands[n].pole = Vector3(side * 0.8, -0.2, -0.5)


static func wall_crouch(k: PoseKeys, i: PoseInput) -> void:
	_lean_on_wall(k, i, WallPose.CROUCHING)
	k.hands[0].target = Vector3(0.24, 0.6, 0.3)
	k.hands[0].pole = Vector3(1.0, -0.4, -0.4)
	k.hands[1].target = Vector3(-0.36, 0.42, -0.12 + 0.03 * _side_stepping(i))
	k.hands[1].pole = Vector3(-1.0, -0.4, 0.3)


static func _lean_on_wall(k: PoseKeys, i: PoseInput, wall: WallPose) -> void:
	var go := _side_stepping(i)
	var way := -1.0 if i.travel.x < 0.0 else 1.0
	var breath := sin(i.time * 1.5) * 0.005
	var bob := sin(i.gait * TAU * 2.0) * 0.012 * go
	k.pelvis = Vector3(way * 0.02 * go, wall.hip_height + breath + bob, wall.hip_depth)
	k.hips = wall.hips
	k.chest = wall.chest
	k.head = wall.head
	k.sway = 0.0
	for n in 2:
		var side := PoseKeys.SIDES[n]
		var step := Stride.at(i.gait + n * 0.5, 0.6, 1.0, wall.lift)
		var foot := k.feet[n]
		foot.target = Vector3(side * wall.spread + way * step.along * 0.13 * go, ANKLE + step.up * go, wall.feet_forward[n])
		foot.pitch = 0.0
		foot.pole = Vector3(side * wall.knees.x, wall.knees.y, 1.0)


static func _side_stepping(i: PoseInput) -> float:
	return smoothstep(0.05, 0.5, i.speed)


static func _arm_swing(gait: float, n: int) -> float:
	return -cos((gait + n * 0.5) * TAU)


class Stride:
	var along: float
	var up: float
	var toe: float

	static func at(phase: float, duty: float, reach: float, lift: float) -> Stride:
		var made := Stride.new()
		var p := fposmod(phase, 1.0)
		if p < duty:
			var planted := p / duty
			made.along = lerpf(reach, -reach, planted)
			made.toe = smoothstep(0.65, 1.0, planted) * 0.75 - (1.0 - smoothstep(0.0, 0.18, planted)) * 0.28
			return made
		var swung := (p - duty) / (1.0 - duty)
		made.along = lerpf(-reach, reach, smoothstep(0.0, 1.0, swung))
		made.up = sin(PI * pow(swung, 0.75)) * lift
		made.toe = lerpf(0.75, -0.28, smoothstep(0.1, 0.8, swung))
		return made


class WallPose:
	static var STANDING := WallPose.new(Vector2(0.87, -0.1), Vector3(-0.03, -0.02, 0.03), 0.09, 0.17, Vector2(0.13, 0.06), Vector2(0.25, 0.1))
	static var CROUCHING := WallPose.new(Vector2(0.4, -0.07), Vector3(0.02, 0.12, 0.06), 0.07, 0.2, Vector2(0.3, 0.2), Vector2(0.5, 0.7))

	var hip_height: float
	var hip_depth: float
	var hips: float
	var chest: float
	var head: float
	var lift: float
	var spread: float
	var feet_forward: Vector2
	var knees: Vector2

	func _init(hip: Vector2, bend: Vector3, steps_up: float, stands_wide: float, feet: Vector2, knees_out: Vector2) -> void:
		hip_height = hip.x
		hip_depth = hip.y
		hips = bend.x
		chest = bend.y
		head = bend.z
		lift = steps_up
		spread = stands_wide
		feet_forward = feet
		knees = knees_out
