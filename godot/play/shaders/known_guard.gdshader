shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, fog_disabled, shadows_disabled;

uniform float amount;
instance uniform float known = 0.0;

void vertex() {
	if (amount * known < 0.01) {
		POSITION = vec4(0.0);
	} else {
		POSITION = PROJECTION_MATRIX * MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	}
}

void fragment() {
	float lit = 1.0 - length(NORMAL.xy - vec2(-0.12, 0.28));
	vec3 yellow = mix(vec3(0.58, 0.27, 0.0), vec3(1.0, 0.77, 0.11), smoothstep(-0.1, 0.8, lit));
	ALBEDO = mix(yellow, vec3(1.0, 0.89, 0.4), smoothstep(0.86, 1.0, length(NORMAL.xy)));
	ALPHA = amount * known;
}
