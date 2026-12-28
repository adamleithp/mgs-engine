shader_type sky;

uniform vec3 haze : source_color;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float clouds(vec2 p) {
	float sum = 0.0;
	float part = 0.5;
	for (int i = 0; i < 5; i++) {
		sum += part * noise(p);
		p = p * 2.1 + 3.7;
		part *= 0.5;
	}
	return sum;
}

void sky() {
	float up = max(EYEDIR.y, 0.0);
	float glow = max(dot(EYEDIR, LIGHT0_DIRECTION), 0.0);
	vec3 colour = mix(haze, vec3(0.30, 0.43, 0.50), smoothstep(0.02, 0.55, up));
	colour += vec3(0.95, 0.62, 0.32) * pow(glow, 7.0) * 0.38;
	vec2 q = EYEDIR.xz / (up + 0.16);
	float cover = smoothstep(0.46, 0.85, clouds(q * vec2(0.55, 1.1) + 2.0)) * smoothstep(0.03, 0.24, up);
	colour = mix(colour, mix(vec3(0.72, 0.66, 0.62), vec3(1.15, 0.98, 0.78), pow(glow, 3.0) * 0.8 + 0.25), cover * 0.75);
	if (!AT_CUBEMAP_PASS) {
		colour += vec3(6.0, 4.6, 3.0) * smoothstep(0.9993, 0.9997, glow);
	}
	COLOR = colour;
}
