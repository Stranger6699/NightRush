uniform sampler2D uNoise;
uniform float uClock;
uniform float uLow;
varying vec4 vFlame;
varying vec4 vTint;
varying vec3 vLocal;
varying vec3 vRay;
varying float vDetail;

void main(){
  float gain=vFlame.x;
  bool shift=vFlame.z<-.5;
  bool bike=vFlame.z>.5;
  if(vLocal.z>1.5){
    vec2 q=vLocal.xy;
    float halo=exp(-dot(q,q)*6.5);
    float flare=exp(-abs(q.y)*43.)*(1.-smoothstep(.04,.97,abs(q.x)));
    vec3 tint=shift?vec3(1.,.26,.046):mix(vec3(.084,.53,1.),vTint.rgb,.67*vTint.a);
    gl_FragColor=vec4(tint*gain*(.24*halo+.16*flare),0.);
    return;
  }

  // Project each eye ray onto the jet axis inside the enclosing box.
  // When viewed straight into the pipe, sample the hot part of the jet
  // instead of dividing by a near-zero transverse ray.
  vec3 d=normalize(vRay);
  float side=dot(d.xy,d.xy);
  float axial=d.z*d.z;
  float t=(dot(vLocal.xy,d.xy)+axial*(vLocal.z-.23)*d.z)/(side+axial*axial);
  vec3 p=vLocal-t*d;
  float s=clamp(p.z,0.,1.);
  p.xy+=d.xy*((s-p.z)*sign(d.z)/max(.00001,abs(d.z)));
  float edge=1.-smoothstep(1.58,2.84,dot(p.xy,p.xy));
  float seed=vFlame.y;
  vec2 uv=vec2(s*.54-uClock*.91+seed,dot(p.xy,vec2(.16,.11))+seed*.41);
  vec2 curl=texture2D(uNoise,uv).rg-.5;
  float detail=vDetail*(1.-uLow);
  float shear=curl.x;
  vec2 warp=.94*curl;
  if(detail>.01){
    float grain=texture2D(uNoise,uv*vec2(.83,2.91)+curl*.12+vec2(uClock*.31,0.)).r-.5;
    shear+=detail*(grain+.31*curl.y);
    warp+=detail*s*.14*vec2(sin(13.*s-16.*uClock+seed),cos(17.*s-21.*uClock+seed));
  }

  // Repeated expansion and compression near the lip. Advected noise
  // breaks up the mixing layer first, then tears the trailing tip apart.
  float cells=s*(bike?5.4:shift?1.6:4.2)+vFlame.w;
  float diamond=mix(.39,abs(2.*fract(cells+.18*curl.x)-1.),smoothstep(.14,.86,side));
  float spread=mix(.62,1.,smoothstep(.0,.14,s))*(1.-.45*s*s-.12*(.5-diamond));
  float turbulence=(bike?.69:1.)*(.11+1.41*s);
  p.xy-=turbulence*warp;
  float r=length(p.xy)/max(.24,spread+turbulence*shear*.71);
  float shock=1.-smoothstep(.09,1.15,diamond+1.36*r);
  float hot=1.-smoothstep(.08,.57,r);
  float body=1.-smoothstep(.26,1.09,r);
  float rim=exp(-31.*(r-.73)*(r-.73));
  float shred=smoothstep(-.12,.24,shear+.22*curl.y);
  float fade=edge*(1.-smoothstep(bike?.4:.27,1.,s));
  fade*=smoothstep(-.15,.36,.93-s+turbulence*shear);
  float heat=1.-smoothstep(.02,.69,s);
  float pressure=.31*heat*hot+.67*shock+.17*hot;
  float shell=smoothstep(.13,.88,s+.45*r+shear*.09);
  vec3 tint=mix(vec3(.017,.32,1.08),vec3(.29,.022,.93),shell);
  vec3 core=vec3(.56,1.09,1.17);
  if(bike){
    tint=mix(vec3(.059,.078,1.04),vec3(.37,.022,.97),smoothstep(.22,.83,s));
    core=vec3(.23,.91,1.);
    pressure=(.54+.19*heat)*hot+.48*shock;
  } else if(shift){
    tint=vec3(1.27,.21,.026);
    core=vec3(1.3,.92,.36);
  }
  // Pick up the paint along the cooler rim and the torn end of the jet.
  // The hotter shock cells retain their blue-white core.
  tint=mix(tint,vTint.rgb*1.02,vTint.a*(.63+.36*shell-.54*hot*heat));
  vec3 jet=tint*((.51+.33*shred)*body+.33*rim+.16*exp(-r*r*1.76));
  jet+=core*pressure*(1.-.57*vTint.a*shell);
  jet*=1.-.14*diamond*diamond;
  // Keep some colour in the jet over the bright reflection on wet roads.
  float opacity=(bike?(.76*body+.26*rim):(.58*body+.15*rim))+.075*vTint.a*rim;
  gl_FragColor=vec4(jet*(gain*fade*(shift?.98:.85)),opacity*gain*fade);
}
