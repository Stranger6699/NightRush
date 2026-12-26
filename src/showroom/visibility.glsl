uniform highp sampler2DShadow uDepthAtlas;
uniform mat4 uFrames[SAMPLES];

float visibility(vec3 p, vec3 n) {
  float energy=0., light=0.;
  for(int i=0; i<SAMPLES; ++i){
    mat4 frame=uFrames[i];
    vec3 source=-vec3(frame[0].z,frame[1].z,frame[2].z)*EXTENT;
    float cosNL=max(0.,dot(n,source));
    float weight=cosNL*(.4+.6*smoothstep(-.45,.76,source.y));
    if(weight>0.){
      vec3 q=(frame*vec4(p+n*(.003+.007*(1.-cosNL)),1.)).xyz*.5+.5;
      vec2 tile=vec2(mod(float(i),TILES),floor(float(i)/TILES));
      float t=1.;
      if(all(lessThan(abs(q-.5),vec3(.499))))
        t=textureLod(uDepthAtlas,vec3((q.xy+tile)/TILES,q.z-.00038),0.);
      energy+=weight;
      light+=weight*t;
    }
  }
  return light/max(energy,.001);
}
