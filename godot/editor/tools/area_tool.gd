class_name AreaTool
extends EditTool


func name() -> String:
	return "Area"


func hint() -> String:
	return "Click the middle of an area to give it a name."


func press(at: Pointer, _picked: Handle) -> void:
	if not at.on_ground:
		return
	var place := Place.new()
	place.id = bench.level.unused_id(place)
	place.name = "New area %s" % GridRef.square_and_metre(bench.level.half_size, at.spot).get_slice(".", 0)
	place.move_to(at.spot)
	bench.add("Add area", place)
	bench.take_up_tool(Toolbox.SELECT)
