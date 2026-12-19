uniform sampler2D uNoise;
varying vec2 vOffset;
varying vec4 vTint;
varying vec2 vSteam;
void main(){
  float radius=length(vOffset);
  if(radius>=1.) discard;
  float alpha=vTint.a;
  if(vSteam.x>=0.){
    vec2 uv=vOffset*.182+vSteam*vec2(.076,.86);
    vec2 fold=texture2D(uNoise,uv).rg-.5;
    float grain=texture2D(uNoise,uv*2.4+fold*.096).r;
    float body=length(vOffset+fold*.62);
    float cloud=(1.-smoothstep(.07,.96,body))*(.48+1.14*grain+fold.x);
    alpha*=cloud*(1.-smoothstep(.64,1.,radius));
    gl_FragColor=vec4(vTint.rgb*alpha,alpha);
  } else {
    float halo=.54*exp(-radius*radius*9.)+.74*exp(-radius*12.);
    halo+=.65*exp(-abs(vOffset.y)*26.)*(1.-smoothstep(.03,.64,abs(vOffset.x)));
    gl_FragColor=vec4(vTint.rgb*(alpha*halo),0.);
  }
}
