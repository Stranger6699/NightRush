// Reconstruct the local surface from the resolved depth buffer. The camera
// may be off-centre in a portrait layout, looking through a windscreen or
// upside down. Work entirely in view space to handle all three.
uniform highp sampler2D uDepth;
uniform vec2 uClip;
uniform vec4 uFrustum;
uniform vec2 uPixel;
varying vec2 vUv;

vec3 surfacePosition(vec2 uv) {
  float z=uClip.x/(1.-uClip.y*textureLod(uDepth,uv,0.).r);
  return vec3((uv*2.-1.+uFrustum.zw)*uFrustum.xy,-1.)*z;
}

// Choose the shorter tangent at a discontinuity. Using screen derivatives
// across a roofline or a wheel would darken the sky behind the silhouette.
vec3 surfaceTangent(vec3 point,vec2 uv,vec2 stepUV) {
  vec3 left=point-surfacePosition(uv-stepUV);
  vec3 right=surfacePosition(uv+stepUV)-point;
  return abs(left.z)<abs(right.z)?left:right;
}

float contactShade(vec3 p,vec2 uv,vec2 pixel) {
  float z=-p.z;
  if(z>138. || z<1.21) return 0.;
  vec3 across=surfaceTangent(p,uv,vec2(pixel.x,0.));
  vec3 up=surfaceTangent(p,uv,vec2(0.,pixel.y));
  vec3 normal=normalize(cross(across,up));
  float metresPerPixel=2.*pixel.y*uFrustum.y*z;
  float radius=clamp(1.38/metresPerPixel,3.,64.);
  float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  float angle=phase*6.283185;
  vec2 dir=vec2(cos(angle),sin(angle));
  float blocked=0.;
  for(int i=0;i<16;i++) {
    float f=(float(i)+.53)/16.;
    vec2 sampleUV=uv+pixel*round(dir*(1.51+f*f*radius));
    vec3 toSample=surfacePosition(sampleUV)-p;
    float r2=dot(toSample,toSample);
    float cone=dot(normal,toSample)*inversesqrt(r2+.00016);
    blocked+=max(0.,cone-.096)*max(0.,1.-r2*.405);
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  float fade=smoothstep(1.21,2.8,z)*(1.-smoothstep(61.,138.,z));
  return min(.51,blocked*.146)*fade;
}

void main() {
  // Sample exactly at a full-resolution texel centre, since the lower
  // resolution pass would otherwise sit on a depth texel boundary.
  vec2 uv=vUv-.5*uPixel;
  vec3 p=surfacePosition(uv);
  gl_FragColor=vec4(contactShade(p,uv,uPixel),log2(-p.z)*.125,0.,1.);
}
