shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, depth_test_disabled, cull_disabled, fog_disabled, shadows_disabled;

uniform sampler2D view : hint_screen_texture, repeat_disable, filter_nearest;
uniform float amount;

void vertex() {
	POSITION = vec4(VERTEX.xy, 1.0, 1.0);
}

void fragment() {
	float edge = length((SCREEN_UV - 0.5) * vec2(1.25, 1.0));
	float grey = dot(textureLod(view, SCREEN_UV, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722));
	ALBEDO = vec3(grey * 0.72 * mix(1.0, 0.35, smoothstep(0.35, 0.85, edge)));
	ALPHA = amount;
}
