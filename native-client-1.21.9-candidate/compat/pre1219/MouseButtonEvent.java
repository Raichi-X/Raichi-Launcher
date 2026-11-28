package in.raichi.client.compat.input;

public record MouseButtonEvent(double x, double y, MouseButtonInfo buttonInfo) {
    public int button() { return buttonInfo.button(); }
    public int modifiers() { return buttonInfo.modifiers(); }
    public static MouseButtonEvent from(double x,double y,int button) {
        int modifiers=0;
        if(net.minecraft.client.gui.screens.Screen.hasShiftDown()) modifiers|=org.lwjgl.glfw.GLFW.GLFW_MOD_SHIFT;
        if(net.minecraft.client.gui.screens.Screen.hasControlDown()) modifiers|=org.lwjgl.glfw.GLFW.GLFW_MOD_CONTROL;
        if(net.minecraft.client.gui.screens.Screen.hasAltDown()) modifiers|=org.lwjgl.glfw.GLFW.GLFW_MOD_ALT;
        return new MouseButtonEvent(x,y,new MouseButtonInfo(button,modifiers));
    }
}
