uniform sampler2D heights : filter_nearest;
uniform float half_size;

float ground(vec2 p) {
	ivec2 most = textureSize(heights, 0) - 1;
	vec2 at = clamp((p + half_size) / (2.0 * half_size), 0.0, 0.99999) * vec2(most);
	ivec2 cell = ivec2(at);
	vec2 part = at - vec2(cell);
	float right = texelFetch(heights, cell + ivec2(1, 0), 0).r;
	float below = texelFetch(heights, cell + ivec2(0, 1), 0).r;
	if (part.x + part.y < 1.0) {
		float near = texelFetch(heights, cell, 0).r;
		return near + (right - near) * part.x + (below - near) * part.y;
	}
	float far = texelFetch(heights, cell + ivec2(1, 1), 0).r;
	return far + (below - far) * (1.0 - part.x) + (right - far) * (1.0 - part.y);
}
