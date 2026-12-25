// Coated glass, for every lens in the game: what the room throws back at him from it, and the green, violet and amber of its coatings, which turn with
// the angle he sees it from. Needs LIT_GLSL.
export const GLASS_GLSL = /* glsl */ `
vec3 glassRoom(vec3 p, vec3 r){ vec3 a = gridAll(p, r); float up = r.y, w = atan(r.x, r.z);
  float pane = smoothstep(.13, .05, abs(up-.42))*smoothstep(-.35, .15, sin(w*3.+.8)); // something bright and square, a window or a lamp, as glass always finds one
  return a*(.13+.75*smoothstep(-.2, .85, up)+2.3*pane) + vec3(.011,.014,.021)*(smoothstep(-.1, .7, up)+pane); }
// v from the eye to the glass, n the curved front, m the hollow back of the element, o 0 in the middle and 1 at the rim
vec3 coating(vec3 p, vec3 v, vec3 n, vec3 m, float o){ float c = clamp(-dot(v,n), 0., 1.);
  vec3 film = .5+.5*cos(6.2832*(vec3(.04,.40,.72)+c*1.25+o*.30)), tint = mix(vec3(.42,.58,.66), film, .50);
  vec3 r = glassRoom(p, reflect(v,n))*tint*(.15+.85*pow(1.-c, 3.)) + glassRoom(p, reflect(v,m))*vec3(.78,.46,.60)*.075;
  float s = max(dot(reflect(v,n), uSunDir), 0.); return r + uSunCol*(pow(s,900.)*3.+pow(s,40.)*.03)*min(1., dot(gridAll(p,-v),vec3(.4))); }
`;
