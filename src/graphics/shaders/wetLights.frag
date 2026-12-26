varying vec2 vUv;
uniform sampler2D uSource;
uniform float uSpread;

// Integrate the sources before distorting the image. A single bright
// pixel in a sign otherwise vanishes and returns as the camera moves.
vec3 highlight(vec2 uv) {
  vec3 c=texture2D(uSource,uv).rgb;
  float peak=max(c.r,max(c.g,c.b));
  return max(c-.117,vec3(0.))*smoothstep(.274,.732,peak);
}

void main() {
  vec3 c=vec3(0.);
  if(uSpread==0.) {
    vec2 px=1./vec2(textureSize(uSource,0));
    for(int j=-3;j<=3;j++) {
      vec2 d=px*vec2(.71,1.65*float(j));
      c+=highlight(vUv+d)+highlight(vUv+vec2(-d.x,d.y));
    }
    c*=1./14.;
  } else {
    for(int j=-12;j<=12;j++) {
      float stepY=float(j);
      c+=texture2D(uSource,vUv+vec2(0.,uSpread*stepY)).rgb*(13.-abs(stepY));
    }
    c*=1./169.;
  }
  gl_FragColor=vec4(c,1.);
}
