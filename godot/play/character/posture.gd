class_name Posture
extends RefCounted

const NECK := 1.2
const LOOKING_BACK := 1.7
const INTERESTED := 0.2

var position := Vector3.ZERO
var facing := 0.0
var velocity := Vector3.ZERO
var lowness := 0.0
var gait := 0.0
var reversing := false
var look_yaw := 0.0
var look_pitch := 0.0
var landing := 0.0
var airborne := false
var against_wall := false
var aiming := false
var peering := false
var since_throw := PoseInput.LONG_AGO
var since_pickup := PoseInput.LONG_AGO
var dive: Dive
var roll: Roll
var traverse: Traverse
var behind := 0.0


func of_player(sim: Sim, trail: Trail, yaw: float, pitch: float) -> Posture:
	var player := sim.player
	var cover := player.cover()
	_follow(trail)
	velocity = player.velocity
	reversing = player.reversing
	landing = player.landing
	airborne = player.mode() == Activity.Mode.AIR
	against_wall = cover != null and cover.pressed()
	aiming = sim.throwing.busy()
	since_throw = maxf(0.0, sim.throwing.since_throw - behind)
	since_pickup = maxf(0.0, sim.throwing.since_pickup - behind)
	dive = player.dive()
	roll = player.roll()
	traverse = player.traverse()
	var look := angle_difference(facing, yaw)
	look_yaw = 0.0 if roll or absf(look) > LOOKING_BACK else clampf(look, -NECK, NECK)
	look_pitch = clampf(pitch * 0.7 - 0.05, -0.5, 0.45)
	return self


func of_guard(guard: Guard, trail: Trail, player_at: Vector3) -> Posture:
	_follow(trail)
	velocity = Flat.heading(guard.facing) * guard.speed
	peering = guard.state == Guard.State.DOUBLE_TAKE
	look_yaw = guard.look
	if guard.seeing and guard.notice > INTERESTED:
		look_yaw = clampf(angle_difference(facing, Flat.yaw_of(player_at - position)), -NECK, NECK)
	return self


func of_round(pose: RoundPose) -> Posture:
	position = pose.position
	facing = pose.facing
	velocity = Flat.heading(pose.facing) * pose.speed
	gait = fposmod(pose.travelled / Stance.stride_length(0.0, pose.speed), 1.0)
	look_yaw = pose.look
	return self


func _follow(trail: Trail) -> void:
	position = trail.position
	facing = trail.facing
	lowness = trail.lowness
	gait = trail.gait
	behind = trail.behind
