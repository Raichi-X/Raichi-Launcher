#version 330
#moj_import <minecraft:fog.glsl>
#moj_import <minecraft:dynamictransforms.glsl>

uniform sampler2D Sampler0;
in float sphericalVertexDistance;
in float cylindricalVertexDistance;
in vec4 vertexColor;
in vec2 texCoord0;
out vec4 fragColor;

void main() {
    // A pixel covers multiple oversampled atlas texels at normal UI density.
    // Integrate that footprint; one bilinear lookup alone aliases thin strokes.
    vec2 dx=dFdx(texCoord0);
    vec2 dy=dFdy(texCoord0);
    // Four pixel-quadrant samples retain thin stems without filtering an
    // already filtered outline over a second, wide blur kernel.
    vec2 ox=dx*0.25,oy=dy*0.25;
    float coverage=(texture(Sampler0,texCoord0-ox-oy).r
                   +texture(Sampler0,texCoord0+ox-oy).r
                   +texture(Sampler0,texCoord0-ox+oy).r
                   +texture(Sampler0,texCoord0+ox+oy).r)*0.25;
    coverage=clamp((coverage-0.035)/0.93,0.0,1.0);
    vec4 color=vertexColor*ColorModulator;
    color.a*=coverage;
    if(color.a<0.003)discard;
    // Coverage belongs in alpha, rather than darkening RGB a second time.
    fragColor=apply_fog(color,sphericalVertexDistance,cylindricalVertexDistance,
        FogEnvironmentalStart,FogEnvironmentalEnd,FogRenderDistanceStart,FogRenderDistanceEnd,FogColor);
}
