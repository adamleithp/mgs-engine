class_name Silhouette

const LYING_BELOW := 1.5
const LYING_REACH := 0.6
const LYING := Vector3(0.36, 0.3, 0.24)


static func heights(lowness: float) -> Vector3:
	if lies(lowness):
		return LYING
	var tall := Stance.by_lowness(lowness, PlayerTuning.SILHOUETTE)
	return Vector3(tall - 0.12, tall * 0.68, tall * 0.35)


static func lies(lowness: float) -> bool:
	return lowness > LYING_BELOW
