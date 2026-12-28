class_name CheckpointTool
extends EditTool


func name() -> String:
	return "Checkpoint"


func hint() -> String:
	return "Click where play can start from at %s." % LevelClock.text(bench.playhead.tick)


func press(at: Pointer, _picked: Mark) -> void:
	if not at.on_ground:
		return
	bench.add("Add checkpoint", bench.checkpoint_here(at.spot))
	bench.take_up(SelectTool.new(bench))
