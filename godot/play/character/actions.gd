class_name Actions

const IMPACT_TIME := 0.11
const FLOP_TIME := 0.3
const PICKUP_TIME := 0.5


static func airborne(k: PoseKeys, weight: float) -> void:
	k.feet[0].target = k.feet[0].target.lerp(Vector3(0.13, 0.2, 0.16), weight)
	k.feet[1].target = k.feet[1].target.lerp(Vector3(-0.13, 0.34, -0.2), weight)
	for n in 2:
		k.feet[n].pitch = lerpf(k.feet[n].pitch, 0.4, weight)
		k.hands[n].target = k.hands[n].target.lerp(Vector3(PoseKeys.SIDES[n] * 0.45, 1.2, 0.12), weight)


static func dive(k: PoseKeys, i: PoseInput) -> void:
	var t := i.dive_time
	var w := smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.76, 1.0, t / PlayerTuning.DIVE_TIME))
	var stretch := smoothstep(0.02, 0.22, t)
	var tip := smoothstep(0.2, 0.44, t)
	var land := smoothstep(0.0, IMPACT_TIME, i.since_landing)
	var flop := sin(PI * clampf(i.since_landing / FLOP_TIME, 0.0, 1.0))
	var pelvis_height := lerpf(lerpf(lerpf(0.82, 0.56, stretch), 0.44, tip), 0.16, land) + flop * 0.05
	k.pelvis = k.pelvis.lerp(Vector3(0.0, pelvis_height, lerpf(0.0, -0.06, land)), w)
	k.hips = lerpf(k.hips, lerpf(lerpf(0.75, 1.32, stretch), 1.72, tip) - land * 0.2, w)
	k.chest = lerpf(k.chest, lerpf(lerpf(0.85, 1.12, stretch), 1.62, tip) - land * 0.36, w)
	k.head = lerpf(k.head, lerpf(lerpf(0.4, 0.35, stretch), 0.8, tip) - land * 0.45, w)
	var y := k.pelvis.y
	for n in 2:
		var side := PoseKeys.SIDES[n]
		var left := n == 0
		var push := Vector3(0.12, y - 0.45, 0.1) if left else Vector3(-0.1, 0.12, -0.42)
		var trail := Vector3(side * 0.15, y + (0.2 if left else 0.02) + tip * 0.14, -0.66 if left else -0.8)
		var down := Vector3(side * 0.19, 0.08 + flop * (0.34 if left else 0.22), -0.84 + flop * 0.14)
		var foot := k.feet[n]
		foot.target = foot.target.lerp(push.lerp(trail, stretch).lerp(down, land), w)
		foot.pitch = lerpf(foot.pitch, 1.3, w * stretch)
		foot.pole = foot.pole.lerp(Vector3(side * 0.35, -1.0, 0.3), w * (1.0 - land))
		var swing := Vector3(side * 0.28, y + 0.5, 0.35)
		var reach := Vector3(side * 0.16, y + lerpf(0.34, -0.1, tip), 1.08)
		var brace := Vector3(side * 0.27, 0.05, 0.62)
		k.hands[n].lean_to(swing.lerp(reach, stretch).lerp(brace, land), Vector3(side, -0.4, -0.3), w)


static func traverse(k: PoseKeys, i: PoseInput) -> void:
	var t := i.traverse_progress
	var lets_go := smoothstep(0.72, 0.92, t) if i.climbing else smoothstep(0.6, 0.82, t)
	var grab := smoothstep(0.0, 0.14, t) * (1.0 - lets_go)
	if i.climbing:
		_climb(k, t, grab)
	else:
		_vault(k, t)
	for n in 2:
		var side := PoseKeys.SIDES[n]
		var hand := k.hands[n]
		hand.target = hand.target.lerp(i.lip + Vector3(side * 0.2, 0.05, 0.0), grab)
		if i.climbing:
			hand.pole = hand.pole.lerp(Vector3(side * 0.7, -0.6, -0.4), grab)


static func pick_up(k: PoseKeys, i: PoseInput) -> void:
	if i.since_pickup >= PICKUP_TIME:
		return
	var w := sin(PI * clampf(i.since_pickup / PICKUP_TIME, 0.0, 1.0))
	var upright := 1.0 - smoothstep(1.0, 2.0, i.lowness)
	k.pelvis.y = lerpf(k.pelvis.y, minf(k.pelvis.y, 0.55), w * upright)
	k.chest += w * 0.55 * upright
	k.hands[1].target = k.hands[1].target.lerp(Vector3(-0.12, 0.08, lerpf(0.7, 0.46, upright)), w)


static func follow_through(since_throw: float) -> float:
	return 1.0 - smoothstep(0.3, 0.6, since_throw)


static func throw_twist(i: PoseInput) -> float:
	var thrown := follow_through(i.since_throw)
	return -0.6 * i.aim * (1.0 - thrown) + lerpf(-0.6, 0.5, smoothstep(0.0, 0.16, i.since_throw)) * thrown


static func throw_arm(k: PoseKeys, i: PoseInput, n: int, shoulder: Vector3) -> void:
	var thrown := follow_through(i.since_throw)
	var w := maxf(i.aim, thrown)
	if w < 0.01:
		return
	var left := n == 0
	var target := Vector3(-0.02, 0.0, 0.46) if left else Vector3(-0.17, 0.2, -0.2)
	if thrown > 0.0:
		var t := i.since_throw
		var through := Vector3(0.12, -0.32, 0.12)
		if not left:
			through = Vector3(0.02, 0.2, 0.5).lerp(Vector3(0.24, -0.34, 0.34), smoothstep(0.14, 0.34, t))
		target = target.lerp(through, smoothstep(0.02, 0.3 if left else 0.13, t))
	target += shoulder
	target.y = maxf(target.y, 0.06)
	k.hands[n].lean_to(target, Vector3(0.8, -0.6, -0.2) if left else Vector3(-0.8, -0.15, -0.6), w)


static func shade_eyes(k: PoseKeys, weight: float, head: Vector3) -> void:
	if weight >= 0.01:
		k.hands[1].lean_to(head + Vector3(-0.07, 0.13, 0.17), Vector3(-1.0, -0.25, 0.1), weight)


static func _climb(k: PoseKeys, t: float, grab: float) -> void:
	var hang := grab * (1.0 - smoothstep(0.35, 0.65, t))
	k.pelvis = k.pelvis.lerp(Vector3(0.0, 0.86, -0.16), hang)
	k.chest = lerpf(k.chest, 0.2, hang)
	var over := sin(PI * smoothstep(0.4, 1.0, t))
	k.pelvis = k.pelvis.lerp(Vector3(0.0, 0.6, -0.12), over)
	k.hips = lerpf(k.hips, 0.7, over)
	k.chest = lerpf(k.chest, 1.0, over)
	k.feet[0].target = k.feet[0].target.lerp(Vector3(0.14, 0.28, 0.12), over)
	k.feet[1].target = k.feet[1].target.lerp(Vector3(-0.12, 0.1, -0.3), over)


static func _vault(k: PoseKeys, t: float) -> void:
	var tuck := sin(PI * smoothstep(0.1, 0.95, t))
	k.pelvis = k.pelvis.lerp(Vector3(0.0, 0.66, -0.02), tuck)
	k.hips = lerpf(k.hips, 0.62, tuck)
	k.chest = lerpf(k.chest, 0.8, tuck)
	k.feet[0].target = k.feet[0].target.lerp(Vector3(0.2, 0.3, 0.38), tuck)
	k.feet[1].target = k.feet[1].target.lerp(Vector3(-0.02, 0.24, -0.24), tuck)
	k.feet[1].pitch = lerpf(k.feet[1].pitch, 0.8, tuck)
