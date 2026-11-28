package in.raichi.client.tools;

/** Pure native-toast geometry; no screen, files, audio or network access. */
public final class ToastLayout {
    public enum Anchor { TOP_RIGHT, TOP_LEFT, BOTTOM_RIGHT, BOTTOM_LEFT }
    public enum Motion { SIDE, FROM_TOP, FROM_BOTTOM }
    private ToastLayout(){}
    public static Anchor anchor(String value){try{return Anchor.valueOf(value);}catch(Exception ignored){return Anchor.TOP_RIGHT;}}
    public static Motion motion(String value){try{return Motion.valueOf(value);}catch(Exception ignored){return Motion.SIDE;}}
    public static int duration(double millis){return (int)Math.round(Double.isFinite(millis)?Math.clamp(millis,1,1200):600);}
    public static double multiplier(double value){return Double.isFinite(value)?Math.clamp(value,.25,4):1;}
    public static float portion(long elapsed,int millis,boolean showing,boolean smooth){
        double amount=Math.clamp(elapsed/(double)duration(millis),0,1);
        amount=smooth?amount*amount*(3-2*amount):amount*amount;
        return (float)(showing?amount:1-amount);
    }
    public static float x(Anchor anchor,int screenWidth,int width,float portion,int margin){
        float visible=Float.isFinite(portion)?Math.clamp(portion,0,1):0;
        int inset=Math.clamp(margin,0,32);
        return switch(anchor){case TOP_LEFT,BOTTOM_LEFT->-width+(width+inset)*visible;default->screenWidth-(width+inset)*visible;};
    }
    public static float y(Anchor anchor,int screenHeight,int height,int slot,int margin){
        int offset=Math.max(0,slot)*32+Math.clamp(margin,0,32);
        return switch(anchor){case BOTTOM_RIGHT,BOTTOM_LEFT->Math.max(0,screenHeight-height-offset);default->Math.min(Math.max(0,screenHeight-height),offset);};
    }
    public static float x(Anchor anchor,int screenWidth,int width,float portion,int margin,Motion motion){return x(anchor,screenWidth,width,motion==Motion.SIDE?portion:1,margin);}
    public static float y(Anchor anchor,int screenHeight,int height,int slot,int margin,float portion,Motion motion){
        float target=y(anchor,screenHeight,height,slot,margin);if(motion==Motion.SIDE)return target;
        float visible=Float.isFinite(portion)?Math.clamp(portion,0,1):0;
        float start=motion==Motion.FROM_TOP?-height:screenHeight;
        return start+(target-start)*visible;
    }
    /** Retain native slot ownership. A tall original toast can use its own full height. */
    public static int availableSlot(java.util.BitSet occupied,int required,int selectedSlots){
        if(required<1||required>5)return -1;
        int budget=Math.max(required,Math.clamp(selectedSlots,1,5));
        for(int start=0;start+required<=budget;start++)if(occupied.nextSetBit(start)<0||occupied.nextSetBit(start)>=start+required)return start;
        return -1;
    }
}
