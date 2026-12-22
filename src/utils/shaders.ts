export interface ShaderPreset {
  id: string;
  name: string;
  category: 'Geometría 3D' | 'Fuego y Energía' | 'Espacio y Luz' | 'Matriz';
  description: string;
  accent: string;
  fragment: string;
}

export const SHADER_VERTEX_SOURCE = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const COMMON_HEADER = `
precision highp float;
uniform vec2 iResolution;
uniform float iTime;
uniform vec2 iMouse;
`;

export const SHADER_PRESETS: ShaderPreset[] = [
  {
    id: 'grid-3d',
    name: 'Rejilla 3D Neón',
    category: 'Geometría 3D',
    description: 'Plano XZ en perspectiva con celdas luminosas cian y niebla.',
    accent: '#2dd4bf',
    fragment: `${COMMON_HEADER}
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
mat3 camera(vec3 ro, vec3 ta) {
  vec3 f = normalize(ta - ro);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
  vec3 u = cross(f, r);
  return mat3(r, u, f);
}
float circleGlow(vec2 uv, float r) {
  float d = length(uv);
  float c = smoothstep(r, r - 0.02, d);
  float glow = 0.02 / (d * d + 0.01);
  return c + glow;
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - iResolution.xy) / iResolution.y;
  vec3 ro = vec3(0.0, 3.0, -4.0 + iTime * 1.4);
  vec3 ta = vec3(0.0, 0.0, 3.0 + iTime * 1.4);
  mat3 cam = camera(ro, ta);
  vec3 rd = normalize(cam * vec3(uv, 1.5));
  vec3 col = vec3(0.0);
  if (rd.y < -0.005) {
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    float gridSize = 2.0;
    vec2 gid = floor(p.xz / gridSize);
    vec2 gv = fract(p.xz / gridSize) - 0.5;
    float line = smoothstep(0.47, 0.5, abs(gv.x)) + smoothstep(0.47, 0.5, abs(gv.y));
    float tt = floor(iTime * 2.0);
    float rnd = hash21(gid + tt);
    col += vec3(0.18, 0.45, 0.55) * line * 0.7;
    if (rnd > 0.90) {
      float c = circleGlow(gv, 0.18);
      col += vec3(0.2, 0.85, 1.0) * c * 0.85;
    }
    col *= exp(-0.072 * t);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'neon-pyramid',
    name: 'Pirámide Neón 3D',
    category: 'Geometría 3D',
    description: 'Pirámide 3D en rotación con aristas de neón y pulso rítmico.',
    accent: '#38bdf8',
    fragment: `${COMMON_HEADER}
float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0));
}
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,-s, 0.0,s,c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c,0.0,s, 0.0,1.0,0.0, -s,0.0,c); }
vec2 proj(vec3 p, float fov) {
  return (p.xy * fov) / (p.z + 3.5);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  float t = iTime * 0.8;
  float pulseA = max(0.0, 1.0 - fract(t * 2.0) * 3.5);
  float pulseB = max(0.0, 1.0 - fract(t + 0.5) * 3.5);
  float s = 1.0 + pulseA * 0.14;
  vec3 v0 = vec3(-0.5, -0.3, -0.5) * s;
  vec3 v1 = vec3( 0.5, -0.3, -0.5) * s;
  vec3 v2 = vec3( 0.5, -0.3,  0.5) * s;
  vec3 v3 = vec3(-0.5, -0.3,  0.5) * s;
  vec3 v4 = vec3( 0.0,  0.5 + pulseB * 0.25, 0.0) * s;
  mat3 r = rotY(iTime * 0.8 + pulseA * 0.1) * rotX(iTime * 0.4 - pulseB * 0.1);
  float fov = 2.5 - (pulseA + pulseB) * 0.25;
  vec2 p0 = proj(r * v0, fov);
  vec2 p1 = proj(r * v1, fov);
  vec2 p2 = proj(r * v2, fov);
  vec2 p3 = proj(r * v3, fov);
  vec2 p4 = proj(r * v4, fov);
  float d0 = sdSegment(uv, p0, p1);
  float d1 = sdSegment(uv, p1, p2);
  float d2 = sdSegment(uv, p2, p3);
  float d3 = sdSegment(uv, p3, p0);
  float d4 = sdSegment(uv, p0, p4);
  float d5 = sdSegment(uv, p1, p4);
  float d6 = sdSegment(uv, p2, p4);
  float d7 = sdSegment(uv, p3, p4);
  float minDist = min(min(min(d0, d1), min(d2, d3)), min(min(d4, d5), min(d6, d7)));
  float k = 0.0014 + pulseA * 0.002;
  float glowAcc = k/(d0*d0+0.005) + k/(d1*d1+0.005) + k/(d2*d2+0.005) + k/(d3*d3+0.005)
                + k/(d4*d4+0.005) + k/(d5*d5+0.005) + k/(d6*d6+0.005) + k/(d7*d7+0.005);
  vec3 glowColor = mix(vec3(0.18, 0.85, 0.72), vec3(0.2, 0.72, 1.0), pulseB);
  float core = smoothstep(0.0045, 0.001, minDist);
  vec3 col = glowColor * glowAcc * 0.85 + vec3(1.0) * core;
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(0.4545)), 1.0);
}`,
  },
  {
    id: 'checker-tunnel',
    name: 'Túnel Ajedrez PBR',
    category: 'Geometría 3D',
    description: 'Túnel procedural iluminado por 3 focos cromáticos dinámicos.',
    accent: '#60a5fa',
    fragment: `${COMMON_HEADER}
#define PI 3.14159265359
float sdTunnel(vec3 p, vec2 size) {
  vec2 d = size - abs(p.xy);
  return min(d.x, d.y);
}
vec3 calcNormal(vec3 p, vec2 size) {
  vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(
    sdTunnel(p + e.xyy, size) - sdTunnel(p - e.xyy, size),
    sdTunnel(p + e.yxy, size) - sdTunnel(p - e.yxy, size),
    sdTunnel(p + e.yyx, size) - sdTunnel(p - e.yyx, size)
  ));
}
float distGGX(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float denom = (NdotH * NdotH * (a2 - 1.0) + 1.0);
  return a2 / max(PI * denom * denom, 0.0001);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  float zPos = iTime * 2.0;
  vec3 ro = vec3(0.0, 0.0, zPos);
  vec3 rd = normalize(vec3(uv, 1.0));
  vec2 size = vec2(2.5, 1.325);
  float t = 0.0;
  vec3 hitPos = vec3(0.0);
  bool hit = false;
  for (int i = 0; i < 84; i++) {
    vec3 p = ro + rd * t;
    float d = sdTunnel(p, size);
    if (d < 0.005) { hitPos = p; hit = true; break; }
    t += max(d * 0.65, 0.02);
    if (t > 44.0) break;
  }
  vec3 col = vec3(0.0);
  if (hit) {
    vec2 uvTex = (abs(abs(hitPos.x) - size.x) < 0.02) ? hitPos.zy : hitPos.xz;
    vec2 g = uvTex * 1.5;
    float checker = mod(floor(g.x) + floor(g.y), 2.0);
    vec2 fg = fract(g);
    float edge = step(0.04, fg.x) * step(0.04, fg.y);
    vec3 albedo = (edge == 0.0) ? vec3(0.01) : mix(vec3(0.04), vec3(0.82), checker);
    float rough = mix(0.55, mix(0.32, 0.16, checker), edge);
    vec3 N = calcNormal(hitPos, size);
    vec3 V = -rd;
    vec3 lp1 = vec3(sin(iTime * 2.0) * 1.2, cos(iTime * 1.5) * 0.5, zPos + 4.0);
    vec3 lc1 = vec3(1.0, 0.22, 0.08) * 32.0;
    vec3 lp2 = vec3(cos(iTime * 1.8 + 2.0) * 1.2, sin(iTime * 2.2 + 1.0) * 0.5, zPos + 8.0);
    vec3 lc2 = vec3(0.08, 0.55, 1.0) * 42.0;
    vec3 lp3 = vec3(sin(iTime * 2.5 + 4.0) * 0.8, cos(iTime * 2.0 + 3.0) * 0.4, zPos + 1.5);
    vec3 lc3 = vec3(0.15, 0.92, 0.72) * 26.0;
    vec3 Lo = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      vec3 lp = (i == 0) ? lp1 : (i == 1 ? lp2 : lp3);
      vec3 lc = (i == 0) ? lc1 : (i == 1 ? lc2 : lc3);
      vec3 L = normalize(lp - hitPos);
      vec3 H = normalize(V + L);
      float dist = length(lp - hitPos);
      vec3 rad = lc / max(dist * dist, 0.2);
      float spec = distGGX(N, H, rough) * 0.18;
      float ndl = max(dot(N, L), 0.0);
      Lo += (albedo / PI + vec3(spec)) * rad * ndl;
    }
    col = (vec3(0.015) * albedo + Lo) * exp(-t * 0.065);
  }
  col = col / (col + vec3(1.0));
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`,
  },
  {
    id: 'atomic-orbitals',
    name: 'Orbitales Atómicos',
    category: 'Espacio y Luz',
    description: 'Tres órbitas elípticas a 120° con partículas luminosas en órbita.',
    accent: '#2dd4bf',
    fragment: `${COMMON_HEADER}
vec2 rotate2d(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
float sdEllipse(vec2 p, vec2 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 0.0001);
}
vec3 drawOrbital(vec2 uv, float angle, vec3 color, float speed, float offset) {
  vec2 p = rotate2d(uv, angle);
  vec2 radii = vec2(0.65, 0.22);
  float dE = abs(sdEllipse(p, radii));
  vec3 eGlow = (vec3(1.0) * 0.0015 / (dE + 0.0015)) + (color * 0.003 / (dE + 0.006));
  float t = iTime * speed + offset;
  vec2 pPos = vec2(cos(t) * radii.x, sin(t) * radii.y);
  float dP = length(p - pPos);
  vec3 pGlow = vec3(1.0) * (0.008 / (dP * dP + 0.002)) + color * (0.04 / (dP + 0.01));
  return eGlow + pGlow;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y * 1.5;
  vec3 col = vec3(0.0);
  col += drawOrbital(uv, 0.0, vec3(1.0, 0.22, 0.28), 2.2, 0.0);
  col += drawOrbital(uv, 2.094395, vec3(0.16, 0.62, 1.0), 2.5, 1.5);
  col += drawOrbital(uv, 4.188790, vec3(0.20, 0.92, 0.72), 2.0, 3.0);
  float dCore = length(uv);
  col += vec3(1.0) * (0.004 / (dCore + 0.01));
  col += vec3(0.45, 0.75, 1.0) * (0.016 / (dCore + 0.03));
  col = 1.0 - exp(-col);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'neon-spiral',
    name: 'Espiral Geométrica',
    category: 'Geometría 3D',
    description: 'Espiral animada con transición angular suave cada 5 segundos.',
    accent: '#a78bfa',
    fragment: `${COMMON_HEADER}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  vec3 col = vec3(0.0);
  float block = iTime / 5.0;
  float stepIndex = floor(block);
  float progress = fract(block);
  float smoothT = smoothstep(0.0, 1.0, progress);
  float A = radians(mix(90.0 + stepIndex * 45.0, 90.0 + (stepIndex + 1.0) * 45.0, smoothT));
  vec2 prev = vec2(0.0);
  float L = 0.0;
  float DL = 0.022;
  for (int n = 0; n < 56; n++) {
    float angle = float(n) * A;
    vec2 next = prev + vec2(cos(angle), sin(angle)) * L;
    vec2 pa = uv - prev;
    vec2 ba = next - prev;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d = length(pa - ba * h);
    float core = smoothstep(0.0035, 0.0, d);
    float glow = 0.018 / (d * d + 0.005);
    float hue = float(n) * 0.055 + iTime * 0.4;
    vec3 neon = 0.5 + 0.5 * cos(6.2831 * (hue + vec3(0.0, 0.33, 0.67)));
    col += neon * (core * 1.4 + glow * 0.015);
    prev = next;
    L += DL;
  }
  col *= 1.0 + 0.16 * sin(iTime * 2.0);
  gl_FragColor = vec4(1.0 - exp(-col), 1.0);
}`,
  },
  {
    id: 'solar-corona',
    name: 'Corona Solar',
    category: 'Fuego y Energía',
    description: 'Núcleo térmico incandescente con filamentos radiales animados.',
    accent: '#fbbf24',
    fragment: `${COMMON_HEADER}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
void main() {
  vec2 p = (gl_FragCoord.xy / iResolution.xy) * 2.0 - 1.0;
  p.x *= iResolution.x / iResolution.y;
  float r = length(p);
  float a = atan(p.y, p.x);
  float core = exp(-r * 16.0);
  float n = noise(vec2(a * 3.0, iTime * 0.18)) + 0.5 * noise(vec2(a * 6.0, iTime * 0.30));
  n *= exp(-r * 1.15);
  float filaments = smoothstep(0.3, 1.0, n) * exp(-r * 2.3);
  float halo = exp(-r * 2.8);
  vec3 coreCol = vec3(1.2, 1.1, 0.9);
  vec3 coronaCol = vec3(1.0, 0.72, 0.32);
  vec3 col = coreCol * core * 2.2 + coronaCol * filaments * 1.45 + coronaCol * halo * 0.45;
  gl_FragColor = vec4(1.0 - exp(-col), 1.0);
}`,
  },
  {
    id: 'matrix-rain',
    name: 'Lluvia Matrix',
    category: 'Matriz',
    description: 'Cascada digital de caracteres en verde fosforescente.',
    accent: '#34d399',
    fragment: `${COMMON_HEADER}
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  vec2 cellSize = vec2(12.0, 16.0);
  vec2 gridPos = floor(gl_FragCoord.xy / cellSize);
  vec2 local = fract(gl_FragCoord.xy / cellSize);
  float speed = 4.0 + hash(vec2(gridPos.x, 0.0)) * 8.0;
  float offset = hash(vec2(gridPos.x, 1.0)) * 100.0;
  float yOffset = floor(iTime * speed + offset);
  float trailLen = 10.0 + hash(vec2(gridPos.x, 2.0)) * 14.0;
  float distToHead = mod(gridPos.y + yOffset, trailLen);
  float brightness = max(0.0, 1.0 - distToHead / trailLen);
  vec2 sub = floor(local * vec2(4.0, 5.0));
  float glyphSeed = hash(gridPos + vec2(0.0, yOffset));
  float pxOn = step(0.45, hash(sub + glyphSeed * 27.0));
  float margin = step(0.12, local.x) * step(local.x, 0.88) * step(0.12, local.y) * step(local.y, 0.88);
  vec3 col = vec3(0.0);
  if (pxOn * margin > 0.5) {
    col = (distToHead < 1.0)
      ? vec3(0.82, 1.0, 0.90)
      : vec3(0.05, brightness * 0.92, brightness * 0.42);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'flame-bezier',
    name: 'Llama de Cuerpo Negro',
    category: 'Fuego y Energía',
    description: 'Fuego procedural turbulentado con curvas Bezier y rampa térmica.',
    accent: '#f97316',
    fragment: `${COMMON_HEADER}
float dot2(vec2 v) { return dot(v, v); }
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(13.7, 29.3);
    a *= 0.5;
  }
  return v;
}
float wispyFbm(vec2 p) {
  float v = 0.0, a = 0.52, w = 1.0;
  mat2 rot = mat2(0.78, 0.625, -0.625, 0.78);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    n = n * n * w;
    w = clamp(n * 1.6, 0.25, 1.0);
    v += a * n;
    p = rot * p * 2.12 + vec2(7.9, 19.4);
    a *= 0.52;
  }
  return v;
}
vec3 blackbodyFire(float temp) {
  temp = clamp(temp, 0.0, 1.35);
  vec3 col = mix(vec3(0.0), vec3(0.22, 0.015, 0.003), smoothstep(0.00, 0.16, temp));
  col = mix(col, vec3(0.88, 0.075, 0.012), smoothstep(0.13, 0.42, temp));
  col = mix(col, vec3(1.00, 0.37, 0.035), smoothstep(0.38, 0.68, temp));
  col = mix(col, vec3(1.00, 0.79, 0.22), smoothstep(0.64, 0.92, temp));
  col = mix(col, vec3(1.00, 0.97, 0.82), smoothstep(0.88, 1.24, temp));
  return col;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  vec2 p = uv * 1.15 + vec2(0.0, 0.12);
  float t = iTime;
  vec2 fireUV = vec2(p.x * 5.4, p.y * 3.2 - t * 2.3);
  vec2 q = vec2(fbm(fireUV + vec2(0.0, -t * 0.4)), fbm(fireUV + vec2(4.1, 2.3 - t * 0.3))) - 0.5;
  float ridges = wispyFbm(fireUV * 1.35 + q * 2.2 + vec2(0.0, -t * 0.6));
  float fine = wispyFbm(fireUV * 2.2 - q * 1.6 + vec2(2.4, -t * 0.85));
  float dShape = length(vec2(p.x * 1.5, max(abs(p.y + 0.05) - 0.22, 0.0))) - 0.18;
  float erode = mix(0.04, 0.22, smoothstep(-0.25, 0.42, p.y));
  float dWarped = dShape + (q.x * 0.45 + (1.0 - ridges) * 0.55 - 0.25) * erode;
  float body = smoothstep(0.06, -0.09, dWarped);
  float cool = mix(1.0, 0.42, smoothstep(-0.18, 0.55, p.y));
  float heat = body * (0.45 + 0.85 * (ridges * 0.6 + fine * 0.45)) * cool;
  vec3 col = blackbodyFire(heat);
  col += vec3(0.32, 0.05, 0.01) * exp(-max(dShape, 0.0) * 6.0) * 0.35;
  col = 1.0 - exp(-col * 1.15);
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(0.95)), 1.0);
}`,
  },
  {
    id: 'stars-galaxy',
    name: 'Estrellas y Galaxia',
    category: 'Espacio y Luz',
    description: 'Cielo nocturno en capas con banda galáctica y paralaje.',
    accent: '#38bdf8',
    fragment: `${COMMON_HEADER}
#define ROT(a) mat2(cos(a), sin(a), -sin(a), cos(a))
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2(i).x, hash2(i + vec2(1.0, 0.0)).x, u.x),
    mix(hash2(i + vec2(0.0, 1.0)).x, hash2(i + vec2(1.0, 1.0)).x, u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float h = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    h += a * noise(p);
    p = ROT(0.8) * p * 2.05 + vec2(7.3, 4.1);
    a *= 0.5;
  }
  return h;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  vec2 p = ROT(iTime * 0.025) * uv;
  vec3 col = vec3(0.01, 0.018, 0.042);
  float band = exp(-abs(p.y * 3.8 + sin(p.x * 2.2) * 0.25));
  float neb = fbm(p * 3.2 + vec2(iTime * 0.03, 0.0));
  col += mix(vec3(0.08, 0.28, 0.55), vec3(0.12, 0.65, 0.68), neb) * band * neb * 0.95;
  for (float i = 0.0; i < 4.0; i++) {
    float scale = 14.0 + i * 11.0;
    vec2 suv = p * scale + vec2(i * 19.3, iTime * 0.06 * (i + 1.0));
    vec2 id = floor(suv);
    vec2 gv = fract(suv) - 0.5;
    vec2 h = hash2(id + i * 13.7);
    vec2 off = (h - 0.5) * 0.6;
    float d = length(gv - off);
    float twinkle = 0.65 + 0.35 * sin(iTime * (2.0 + h.x * 4.0) + h.y * 20.0);
    float star = exp(-d * 24.0) * step(0.82, h.x) * twinkle;
    vec3 sc = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.92, 0.78), h.y);
    col += sc * star * (0.9 - i * 0.14);
  }
  gl_FragColor = vec4(1.0 - exp(-col * 1.4), 1.0);
}`,
  },
];

export function getShaderById(id?: string): ShaderPreset {
  return SHADER_PRESETS.find((s) => s.id === id) || SHADER_PRESETS[0];
}
