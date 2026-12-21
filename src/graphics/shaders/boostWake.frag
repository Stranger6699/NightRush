uniform sampler2D uNoise;
varying vec4 vBand;
varying vec4 vFlux;
varying vec3 vTint;
varying vec3 vSurface;

float bell(float x){return exp(-x*x);}

void main(){
  float u=vBand.x;
  float edge=abs(vBand.y);
  float band=floor(abs(vBand.z)+.5);
  float kick=vFlux.x;
  float clock=vFlux.z;
  vec3 color=vTint*(.73+.33*vTint);
  vec3 pearl=mix(vTint,vec3(.92,.98,1.),.31);

  // More time is spent near the stagnation point and in the detached
  // wake than in the faster streams crossing the windscreen.
  float travel=u+.069*smoothstep(0.,.19,u)-.11*smoothstep(.19,.61,u)+.06*smoothstep(.61,.94,u);
  if(band==0.){
    // Long streamlines in the skin stretch along the shell. Let the
    // membrane split at the crown and fray well before the camera.
    vec2 uv=vec2(travel*.48-clock*.21,vBand.y*.38);
    float wind=texture2D(uNoise,uv).r-.5;
    float v=edge+.068*wind+.019*sin(7.*u-3.*clock+edge*5.);
    float eddy=texture2D(uNoise,vec2(travel*.43-clock*.29,v*2.4)).r-.5;
    float wake=u-.18*wind-.17*eddy-.042*sin(39.*v-3.7*u);
    float strength=smoothstep(.0,.069,u)*(1.-smoothstep(.56,1.,wake));
    float shoulder=smoothstep(.11,.57,edge);
    float opening=1.-smoothstep(.13,.58,vSurface.z);
    float nose=1.-smoothstep(-.96,-.51,vSurface.z);
    strength*=mix((.44+.27*nose)*opening,1.,shoulder)*(1.-smoothstep(.88,1.,v));
    float rim=pow(clamp(vSurface.x,0.,1.),3.);
    float sheet=smoothstep(-.32,.32,wind+.69*eddy);
    // A feathered leading edge lets the air roll up above the bonnet
    // without outlining the grille. Ripples sweep into the two flanks.
    float curl=u+.074*wind+.049*eddy-.107*v*v;
    strength*=mix(1.,(.59+.41*sheet)*(.55+.45*smoothstep(.0,.139,curl)),nose);
    float stream=bell((v-.63)*11.)+.48*bell((v-.87)*18.);
    float glint=bell((v-.38)*48.)+.79*bell((v-.73)*67.);
    float front=(bell(vSurface.y*5.)+.26*bell(vSurface.y*1.76))*(1.-smoothstep(1.95,3.6,vFlux.y));
    // Thin pressure crests sweep along the canopy. Break them into
    // streaks as the incoming flow rolls over the shoulders.
    float train=fract(1.97*travel-clock*.87+.14*v*v+.083*wind)-.46;
    float wave=bell(18.*train)+.54*bell(48.*(train+.068));
    float lane=v+.041*eddy+.069*u*u+.022*sin(8.*u-5.*clock);
    float silk=bell(sin(29.*lane)*5.)*(1.-smoothstep(.18,.57,abs(train)));
    float shear=(.5+.5*sheet)*(1.+.38*kick);
    float light=.071+.075*sheet+.145*stream+.23*rim+.039*nose;
    float shine=.237*glint+.36*front+.2*rim*rim+.125*wave+.16*silk;
    shine+=.12*nose*bell((curl-.113)*36.)*(.45+.55*sheet);
    if(vFlux.w>.5) shine+=.27*glint+.14*stream;
    float gain=vBand.w*strength*shear;
    float alpha=gain*(.21+.11*rim);
    vec3 fog=color*light+pearl*shine;
    gl_FragColor=vec4(fog*gain,alpha);
    return;
  }

  float aa=max(.081,.48*fwidth(vBand.y));
  float core=bell(edge/aa)*(.081/aa);
  float veil=bell(edge*2.39);
  float fringe=bell(10.5*(edge-.43));
  if(band>5.){
    float chip=smoothstep(.04,.13,u)*(1.-smoothstep(.29,.86,u));
    float dotLight=smoothstep(.78,.82,u)*(1.-smoothstep(.89,.94,u));
    gl_FragColor=vec4(pearl*(core+.32*veil)*(chip+.72*dotLight)*vBand.w,0.);
    return;
  }
  if(band==5.){
    float w=fract(2.87*travel-1.56*clock+.12*sign(vBand.z));
    float pulse=bell((w-.43)*5.)+.33*bell((w-.72)*13.);
    float gain=smoothstep(.18,.49,u)*(1.-smoothstep(.63,.94,u));
    vec3 thread=color*(.24*veil+.071*fringe)+pearl*core*(.33+.37*pulse);
    gl_FragColor=vec4(thread*(.36+.69*pulse)*gain*vBand.w,0.);
    return;
  }
  if(band>2.){
    float fade=smoothstep(.014,.31,u)*(1.-smoothstep(.62,1.,u));
    float tick=fract(u*9.2-vFlux.y*.41);
    float broken=smoothstep(.03,.09,tick)*(1.-smoothstep(.55,.69,tick));
    float light=band==3.?1.:broken*.72;
    vec3 line=(.18*veil+.14*broken*fringe)*color+1.42*pearl*core;
    gl_FragColor=vec4(line*fade*light*vBand.w,0.);
    return;
  }
  float shift=sign(vBand.z)*.123+band*.21;
  float phase=fract(1.83*travel-clock+shift);
  float flow=1.-smoothstep(.0,.42,abs(phase-.52));
  float gain=smoothstep(.06,.31,u)*(1.-smoothstep(.52,1.,u));
  float broken=fract(4.62*travel-clock*1.66+shift);
  float cell=smoothstep(.03,.085,broken)*(1.-smoothstep(.49,.62,broken));
  float intensity=.42+.46*flow+.31*kick;
  if(band==2.) intensity*=.41+.37*cell;
  vec3 line=color*(.25*veil+.19*fringe*cell)+pearl*core*(.91+.48*flow);
  gl_FragColor=vec4(line*gain*intensity*vBand.w,0.);
}
