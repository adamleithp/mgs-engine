shader_type canvas_item;

uniform vec2 size = vec2(1600.0, 900.0);
uniform float closing;

const vec3 SHADE = vec3(0.07, 0.047, 0.02);

float pool(vec2 at, vec2 centre, vec2 reach) {
	return 1.0 - smoothstep(0.0, 1.0, length((at - centre) / reach));
}

void fragment() {
	vec2 at = UV * size;
	float edge = length((UV - 0.5) * 1.414);
	float dark = 0.72 * pool(at, vec2(0.0, size.y), vec2(420.0, 330.0));
	dark = max(dark, 0.55 * pool(at, size, vec2(400.0, 260.0)));
	dark = max(dark, 0.4 * smoothstep(0.62, 1.0, edge));
	dark = max(dark, 0.78 * closing * smoothstep(0.38, 1.0, edge));
	COLOR = vec4(SHADE, dark);
}
