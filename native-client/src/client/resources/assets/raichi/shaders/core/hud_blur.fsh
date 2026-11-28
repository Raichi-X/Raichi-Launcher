#version 330

layout(std140) uniform DynamicTransforms {
    mat4 ModelViewMat;
    vec4 ColorModulator;
    vec3 ModelOffset;
    mat4 TextureMat;
};
uniform sampler2D Sampler0;
in vec2 texCoord0;
in vec4 vertexColor;
out vec4 fragColor;

void main() {
    vec2 uv=texCoord0;
#if FLIP_Y == 1
    uv.y=1.0-uv.y;
#endif
    vec2 d=vec2(float(BLUR_RADIUS))/vec2(textureSize(Sampler0,0));
    vec3 c=texture(Sampler0,uv).rgb*0.25;
    c+=(texture(Sampler0,uv+vec2(d.x,0)).rgb+texture(Sampler0,uv-vec2(d.x,0)).rgb
       +texture(Sampler0,uv+vec2(0,d.y)).rgb+texture(Sampler0,uv-vec2(0,d.y)).rgb)*0.125;
    c+=(texture(Sampler0,uv+d).rgb+texture(Sampler0,uv-d).rgb
       +texture(Sampler0,uv+vec2(d.x,-d.y)).rgb+texture(Sampler0,uv+vec2(-d.x,d.y)).rgb)*0.0625;
    fragColor=vec4(c,1.0)*vertexColor*ColorModulator;
}
