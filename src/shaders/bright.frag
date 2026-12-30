#version 300 es
precision highp float; uniform sampler2D A; uniform vec2 R; out vec4 o;
void main(){vec3 c=texture(A,gl_FragCoord.xy/R).rgb;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.12,.7,l),1.);}
