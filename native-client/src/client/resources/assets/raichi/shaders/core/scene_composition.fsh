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
    vec3 color=texture(Sampler0,vec2(texCoord0.x,1.0-texCoord0.y)).rgb;
    float angle=radians(float(HUE_DEGREES));
    vec3 axis=normalize(vec3(1.0));
    color=color*cos(angle)+cross(axis,color)*sin(angle)+axis*dot(axis,color)*(1.0-cos(angle));
    float luma=dot(color,vec3(0.2126,0.7152,0.0722));
    color=mix(vec3(luma),color,vertexColor.b*2.0);
    color=(color-0.5)*(vertexColor.g*2.0)+0.5;
    color*=vertexColor.r*2.0;
    fragColor=vec4(clamp(color,0.0,1.0),vertexColor.a)*ColorModulator;
}
