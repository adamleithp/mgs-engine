class_name Toolbox

const NAMES: Array[String] = ["Select", "Guard", "Walk", "Checkpoint", "Area", "Place"]
const TIPS: Array[String] = [
	"1",
	"2: a new guard appears",
	"3: add stops to the selected guard",
	"4: somewhere to start playing from",
	"5: name a place",
	"6: props, plants and things to throw",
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
