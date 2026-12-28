class_name Rig

enum Bone {
	HIPS, SPINE, CHEST, NECK, HEAD,
	UPPER_ARM_L, FORE_ARM_L, HAND_L, UPPER_ARM_R, FORE_ARM_R, HAND_R,
	THIGH_L, SHIN_L, FOOT_L, THIGH_R, SHIN_R, FOOT_R,
	COUNT,
}

const FREE := -1
const OTHER_SIDE := 3
const SHOULDER := Vector3(0.18, 1.43, -0.01)
const ELBOW := Vector3(0.363, 1.212, -0.012)
const WRIST := Vector3(0.53, 1.013, 0.0)
const FINGERS := Vector3(0.592, 0.938, 0.004)
const HIP := Vector3(0.095, 0.93, 0.0)
const KNEE := Vector3(0.105, 0.5, 0.012)
const ANKLE := Vector3(0.11, 0.09, -0.015)
const TOE := Vector3(0.12, 0.035, 0.15)
const MIRROR := Vector3(-1.0, 1.0, 1.0)

const FROM: Array[Vector3] = [
	Vector3(0.0, 0.95, 0.0), Vector3(0.0, 1.08, 0.0), Vector3(0.0, 1.25, -0.01), Vector3(0.0, 1.47, -0.015), Vector3(0.0, 1.56, 0.0),
	SHOULDER, ELBOW, WRIST, SHOULDER * MIRROR, ELBOW * MIRROR, WRIST * MIRROR,
	HIP, KNEE, ANKLE, HIP * MIRROR, KNEE * MIRROR, ANKLE * MIRROR,
]
const TO: Array[Vector3] = [
	Vector3(0.0, 1.08, 0.0), Vector3(0.0, 1.25, -0.01), Vector3(0.0, 1.45, -0.015), Vector3(0.0, 1.56, 0.0), Vector3(0.0, 1.78, 0.0),
	ELBOW, WRIST, FINGERS, ELBOW * MIRROR, WRIST * MIRROR, FINGERS * MIRROR,
	KNEE, ANKLE, TOE, KNEE * MIRROR, ANKLE * MIRROR, TOE * MIRROR,
]


static func side_of(bone: Bone) -> float:
	if bone < Bone.UPPER_ARM_L:
		return 0.0
	return 1.0 if (bone - Bone.UPPER_ARM_L) % (OTHER_SIDE * 2) < OTHER_SIDE else -1.0


static func skeleton() -> Skeleton3D:
	var made := Skeleton3D.new()
	for bone: int in Bone.COUNT:
		made.add_bone(str(Bone.find_key(bone)).to_lower())
		made.set_bone_rest(bone, Transform3D(Basis.IDENTITY, FROM[bone]))
	made.reset_bone_poses()
	return made
