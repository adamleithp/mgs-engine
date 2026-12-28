class_name ErrorLog
extends Logger

var heard: PackedStringArray = []


func _log_error(_function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool, error_type: int, _backtraces: Array[ScriptBacktrace]) -> void:
	if error_type != ERROR_TYPE_WARNING:
		heard.append("%s:%d %s" % [file, line, rationale if rationale else code])


func take() -> PackedStringArray:
	var told := heard
	heard = []
	return told
