// The shader half of core/keys.js: the lamps of a building, point by point. Pure text, materials.js puts it into litColor().
export const NEAR = 0.13;
export const KEY_GLSL = /* glsl */ `
#ifdef KEYS
#if PCF < 2
#define KEY_OFF 1.4
#else
#define KEY_OFF 2.1
#endif
uniform highp sampler3D uKeyIds; uniform highp sampler2D uKeyTab; uniform highp sampler2DShadow uKeyMap; uniform vec3 uKeyAt;
float keyShadow(vec3 q, vec3 z, vec4 T, float R, float S){ // q: from the lamp to the place
  float s = z.y >= 0. ? 1. : -1., k = -1./(s+z.y), b = z.z*z.x*k;
  vec3 y = vec3(s*b, -s*z.z, 1.+s*z.z*z.z*k), x = vec3(s+z.x*z.x*k, -z.x, b);
  float w = dot(q,z) - .015, F = R+.5; vec2 u = clamp(vec2(dot(q,x), dot(q,y))/(w*T.z)*.5+.5, 2.*uKeyAt.z/S, 1.-2.*uKeyAt.z/S);
  vec3 c = vec3((T.xy+u*S)*uKeyAt.xy, F/(F-${NEAR.toFixed(3)})*(1.-${NEAR.toFixed(3)}/max(w,${NEAR.toFixed(3)})));
  #if PCF < 2
  return texture(uKeyMap, c);
  #else
  vec2 e = uKeyAt.z*uKeyAt.xy*vec2(1.2,.5);
  return .25*(texture(uKeyMap,c+vec3(e.x,e.y,0.)) + texture(uKeyMap,c+vec3(-e.y,e.x,0.)) + texture(uKeyMap,c+vec3(-e.x,-e.y,0.)) + texture(uKeyMap,c+vec3(e.y,-e.x,0.)));
  #endif
}
#endif
`;
// inside litColor(): p, ng, n, v, pw, nrm, f0 are there
export const KEY_LOOP = /* glsl */ `
  #ifdef KEYS
  { vec4 ks = texture(uKeyIds, (p + ng*.08 - uLightMin)*uLightInv);
  for(int i=0;i<KEYS;i++){ int r = int(ks[i]*255.+.5) - 1; if(r < 0) break;
    vec4 A = texelFetch(uKeyTab, ivec2(0,r), 0); vec3 d = A.xyz - p; float r2 = dot(d,d), R2 = A.w*A.w; if(r2 >= R2 || dot(ng,d) <= 0.) continue;
    vec4 D = texelFetch(uKeyTab, ivec2(2,r), 0); vec3 dn = d*inversesqrt(r2+1e-6); float c = -dot(dn, D.xyz); if(c <= D.w) continue;
    vec4 T = texelFetch(uKeyTab, ivec2(3,r), 0); float f = 1.-r2/R2, b = smoothstep(D.w, T.w, c)*f*f*1.15/(.55+r2*.62);
    vec4 K = texelFetch(uKeyTab, ivec2(1,r), 0); float w = max(dot(n,dn),0.); if(w*b < .0006) continue;
    float tx = 2.*T.z*uKeyAt.z/K.w*sqrt(r2), gl = max(dot(ng,dn),0.); // how big a dot of the picture is here: step off the surface by about one
    b *= w*keyShadow(p + ng*(.008 + tx*KEY_OFF*sqrt(1.-gl*gl)) - A.xyz, D.xyz, T, A.w, K.w); if(b <= 0.) continue;
    L += K.rgb*(b*1.9);
  #ifdef SPEC
    float kp = min(pw, 90.); sp += K.rgb*(b*1.9*(kp+4.)*.055*pow(max(dot(n,normalize(dn+v)),0.), kp))*f0*2.;
  #endif
  } }
  #endif
`;
