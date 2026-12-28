shader_type spatial;
render_mode unshaded, shadows_disabled, fog_disabled, depth_draw_never;

uniform float half_size;
uniform float square = 10.0;
uniform float grid = 1.0;
uniform float watch = 0.0;
uniform sampler2D watched : filter_linear;
uniform vec2 hovered = vec2(-9999.0);

const float LIFT = 0.05;
const vec3 INK = vec3(1.0, 0.95, 0.84);

varying vec2 spot;

void vertex() {
	VERTEX.y += LIFT;
	spot = VERTEX.xz;
}

float lines(vec2 p, float size, float width) {
	vec2 at = p / size;
	vec2 blur = fwidth(at);
	vec2 near = abs(fract(at - 0.5) - 0.5) / blur;
	return (1.0 - smoothstep(width - 0.5, width + 0.5, min(near.x, near.y))) * smoothstep(0.09, 0.03, max(blur.x, blur.y));
}

vec3 heat(float share) {
	vec3 cool = vec3(0.13, 0.45, 0.62);
	vec3 warm = vec3(0.98, 0.72, 0.25);
	vec3 hot = vec3(0.92, 0.22, 0.13);
	return share < 0.3 ? mix(cool, warm, share / 0.3) : mix(warm, hot, min(1.0, (share - 0.3) / 0.4));
}

void fragment() {
	vec2 p = spot + half_size;
	float strength = grid * max(lines(p, square, 0.5) * 0.34, lines(p, 1.0, 0.5) * 0.12);
	vec3 colour = INK;
	float share = texture(watched, p / (2.0 * half_size)).r;
	float shown = watch * smoothstep(0.0, 0.03, share) * 0.62;
	colour = mix(colour, heat(share), shown / max(shown + strength, 0.001));
	strength = max(strength, shown);
	vec2 inside = step(floor(hovered / square) * square, p) * step(p, floor(hovered / square) * square + square);
	strength = max(strength, inside.x * inside.y * grid * 0.06);
	ALBEDO = colour;
	ALPHA = strength;
}
