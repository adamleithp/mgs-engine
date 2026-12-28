const int PARTING_BODIES = 6;

global uniform vec4 parting_0;
global uniform vec4 parting_1;
global uniform vec4 parting_2;
global uniform vec4 parting_3;
global uniform vec4 parting_4;
global uniform vec4 parting_5;

float clearance(vec3 root, vec3 eye) {
	vec3 aim = parting_0.xyz + vec3(0.0, 0.35, 0.0) - eye;
	float along = clamp(dot(root + vec3(0.0, 0.4, 0.0) - eye, aim) / dot(aim, aim), 0.0, 0.86);
	return parting_0.w > 0.0 ? distance(root.xz, (eye + aim * along).xz) : 1000.0;
}

vec3 gusted(vec3 at, vec3 root, float up, float stiffness, float time) {
	float gust = sin(time * 0.9 + root.x * 0.16 + root.z * 0.11) * 0.5 + 0.5;
	float sway = (0.25 + gust) * sin(time * 2.3 + root.x * 0.9 + root.z * 0.7) * stiffness;
	float bend = up * up;
	return at + vec3(sway + gust * stiffness * 1.6, 0.0, sway * 0.6) * bend;
}

vec3 parted(vec3 at, vec3 root, float up) {
	vec4 bodies[PARTING_BODIES] = vec4[](parting_0, parting_1, parting_2, parting_3, parting_4, parting_5);
	for (int i = 0; i < PARTING_BODIES; i++) {
		vec4 body = bodies[i];
		if (body.w <= 0.0) {
			continue;
		}
		vec2 away = root.xz - body.xz;
		float d = length(away);
		float push = (1.0 - smoothstep(body.w * 0.35, body.w, d)) * step(abs(root.y - body.y), 1.6);
		at.xz += away / max(d, 0.05) * push * up * 0.75;
		at.y -= push * up * 0.62;
	}
	return at;
}
