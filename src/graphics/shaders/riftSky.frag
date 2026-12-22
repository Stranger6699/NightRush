uniform sampler2D uScenes[4];
uniform float uDay;
uniform vec3 uFog;

vec3 glimpse(vec2 uv) {
  uv=clamp(uv,vec2(.005),vec2(.995));
  vec3 scene;
  if(vSite.z<.5) scene=texture2D(uScenes[0],uv).rgb;
  else if(vSite.z<1.5) scene=texture2D(uScenes[1],uv).rgb;
  else if(vSite.z<2.5) scene=texture2D(uScenes[2],uv).rgb;
  else scene=texture2D(uScenes[3],uv).rgb;
  return scene;
}

// An offshoot unzips from one bank. Only its tip moves, so the crack
// spreads as a continuous fracture rather than a flash along the whole line.
float forkLine(float x,float t,float seed,float side,float wave) {
  float at=(t-.11-.35*roll(seed))/.35;
  float h=clamp(at,0.,1.);
  float path=h*(.19+.11*chip(seed+h*6.))+.023*chip(seed+h*17.);
  float gap=abs(side*x-path);
  float grow=smoothstep(.03,.24,h)*(1.-smoothstep(.42+.32*wave,1.,h));
  return (1.-smoothstep(.0,.0036+fwidth(gap),gap))*grow;
}
void main() {
  float seed=vSite.x;
  float farLayer=vSite.w;
  vec3 ice=vec3(.044,1.06,1.71);
  vec3 purple=vec3(.69,.22,1.64);
  float haze=.83+.14*uDay-.18*farLayer;
  if(vGlass.x>.0) {
    float d=min(min(vPoint.x,vPoint.y),1.-vPoint.x-vPoint.y);
    float edge=1.-smoothstep(.0,.077+min(.25,fwidth(d)),d);
    vec3 tone=mix(ice,purple,vGlass.y);
    vec3 piece=glimpse(vView+vec2(.11,-.04)*vGlass.y);
    gl_FragColor=vec4(piece*.55+tone*(.1+.62*edge)*(.6+.57*vGlass.y),.84)*vSite.y*vGlass.x*haze;
    return;
  }
  float t=vPoint.y+.5;
  vec3 slit=fracture(t,seed,farLayer);
  float x=vPoint.x-slit.x;
  float bank=step(0.,x)*81.+seed;
  float reach=smoothstep(.005,.112,min(t,1.-t));
  float d=abs(x)-slit.y-reach*(.06*chip(bank+t*10.)+.025*chip(bank+t*26.)+.009*chip(bank+t*61.));
  float px=clamp(.57*fwidth(d),.00058,.012);
  float cut=1.-smoothstep(-px,px,d);
  float core=1.-smoothstep(.0,.0044+px,abs(d));
  float beam=exp(-abs(d)*69.);
  float glow=exp(-abs(d)*21.);
  float forks=forkLine(x-.66*slit.y,t,seed,1.,slit.z)+forkLine(x+.72*slit.y,1.-t,seed+7.,-1.,slit.z);
  forks*=smoothstep(.0,.04,d)*(1.-smoothstep(.31,.42,abs(vPoint.x)));
  float flare=pow(.5+.5*sin(seed+t*21.-uTime*3.1),5.);
  vec3 tint=mix(ice,purple,smoothstep(.08,.86,t+.13*chip(seed+4.*t)+.87*x));
  vec3 view=mix(glimpse(vView+vec2(sign(x),-.63)*beam*.051),uFog,.07+.14*farLayer);
  vec3 colour=view*cut*.91;
  colour+=tint*(beam*.41+glow*.15+forks*.86)*(.61+.65*slit.z+.23*flare);
  colour+=vec3(.83,1.04,1.17)*core*(.57+.48*slit.z+.39*flare);
  float alpha=max(.95*cut,glow*(.18+.36*uDay));
  gl_FragColor=vec4(colour,alpha)*reach*vSite.y*haze;
}
