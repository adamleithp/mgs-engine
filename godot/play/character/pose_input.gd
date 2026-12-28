class_name PoseInput
extends RefCounted

const LONG_AGO := 99.0

var lowness := 0.0
var speed := 0.0
var travel := Vector2(0.0, 1.0)
var gait := 0.0
var time := 0.0
var look_yaw := 0.0
var look_pitch := 0.0
var lean := 0.0
var landing := 0.0
var air := 0.0
var cover := 0.0
var aim := 0.0
var peer := 0.0
var since_throw := LONG_AGO
var since_pickup := LONG_AGO

var diving := false
var dive_time := 0.0
var since_landing := 0.0

var traversing := false
var climbing := false
var traverse_progress := 0.0
var lip := Vector3.ZERO

var left_floor := 0.0
var right_floor := 0.0
