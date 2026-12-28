shader_type spatial;
render_mode blend_mix, depth_draw_never, shadows_disabled, specular_disabled, diffuse_lambert_wrap;

void vertex() {
	float size = length(MODEL_MATRIX[0].xyz);
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * size, INV_VIEW_MATRIX[1] * size, INV_VIEW_MATRIX[2] * size, MODEL_MATRIX[3]);
	NORMAL = vec3(0.0, 0.0, 1.0);
}

void fragment() {
	ALBEDO = pow(COLOR.rgb, vec3(2.2));
	ALPHA = COLOR.a * smoothstep(1.0, 0.2, length(UV - 0.5) * 2.0);
}
