// The lens, its reflection and the light on the gutter share the same
// colours and spacing. Station and pixel width are both measured in metres.
vec3 barrierTint(float right) {
  vec3 a=uPrimary,b=uSecondary;
  if(uTheme==1.) {a=vec3(1.,.489,.118); b=vec3(.254,.89,1.);}
  if(uTheme==2.) {a=vec3(1.,.255,.135); b=vec3(.276,1.,.731);}
  if(uTheme==3.) {a=vec3(1.,.785,.535); b=vec3(.561,1.,.819);}
  if(uTheme==4.) {a=vec3(.293,.989,.76); b=vec3(1.,.529,.165);}
  return mix(a,b,right);
}

float barrierStation(float s) {
  // The road signs and mounting bolts sit at panel seams. Put the small
  // inset markers in the centre of a panel and the mountain ones on posts.
  float pitch=uTheme==3.?9.6:4.8;
  float offset=uTheme==4.?0.:2.4;
  return abs(mod(s-offset+pitch*.5,pitch)-pitch*.5);
}

float barrierLength() {
  return uTheme==0.?2.19:uTheme==2.?1.92:uTheme==1.?.31:uTheme==3.?.28:.16;
}
