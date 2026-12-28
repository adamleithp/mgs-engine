class_name Toolbox

const NAMES: Array[String] = ["Select", "Guard", "Walk", "Checkpoint", "Area", "Place"]
const TIPS: Array[String] = [
	"Pick things and drag them",
	"Click, and a guard appears there at this moment",
	"Click, and the selected guard walks there next",
	"Click to make somewhere to start playing from",
	"Click to name an area",
	"Place props, plants and things to throw",
]
const SELECT := 0


static func make(index: int, bench: Workbench) -> EditTool:
	match index:
		1:
			return GuardTool.new(bench)
		2:
			return WalkTool.new(bench)
		3:
			return CheckpointTool.new(bench)
		4:
			return AreaTool.new(bench)
		5:
			return PlaceTool.new(bench)
	return SelectTool.new(bench)
