extends SceneTree


func _init() -> void:
	var wanted := OS.get_cmdline_user_args()
	var ran := 0
	var failed := 0
	var errors := ErrorLog.new()
	OS.add_logger(errors)
	for file in DirAccess.get_files_at("res://tests"):
		if not file.ends_with("_test.gd") or (not wanted.is_empty() and not wanted.has(file.trim_suffix("_test.gd"))):
			continue
		var script: GDScript = load("res://tests/" + file)
		if not script or not script.can_instantiate():
			failed += 1
			continue
		for method in script.get_script_method_list():
			var title: String = method.name
			if not title.begins_with("test_"):
				continue
			var case: TestCase = script.new()
			case.call(title)
			case.failures.append_array(errors.take())
			ran += 1
			if case.failures.is_empty():
				continue
			failed += 1
			printerr("FAILED %s %s\n    %s" % [file, title, "\n    ".join(case.failures)])
	print("%d tests, %d failed" % [ran, failed])
	quit(1 if failed or ran == 0 else 0)
