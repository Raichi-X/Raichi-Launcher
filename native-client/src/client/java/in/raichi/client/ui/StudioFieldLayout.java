package in.raichi.client.ui;

import java.util.function.ToIntFunction;

/** The text, caret, selection and pointer all use the same measured font. */
public final class StudioFieldLayout {
    public record View(int start,int end,int caretX) { }
    private StudioFieldLayout(){ }
    public static View view(String text,int previousStart,int cursor,int width,ToIntFunction<String> measure){
        cursor=Math.max(0,Math.min(text.length(),cursor));
        int start=Math.max(0,Math.min(cursor,previousStart)),limit=Math.max(1,width-2);
        if(start>0&&start<text.length()&&Character.isLowSurrogate(text.charAt(start)))start--;
        while(start<cursor&&measure.applyAsInt(text.substring(start,cursor))>limit)start=text.offsetByCodePoints(start,1);
        while(start>0){int next=text.offsetByCodePoints(start,-1);if(measure.applyAsInt(text.substring(next,cursor))>limit)break;start=next;}
        int end=start;
        while(end<text.length()){int next=text.offsetByCodePoints(end,1);if(measure.applyAsInt(text.substring(start,next))>limit)break;end=next;}
        return new View(start,end,measure.applyAsInt(text.substring(start,cursor)));
    }
    public static int clicked(String text,View view,double x,ToIntFunction<String> measure){
        int previous=view.start();double priorWidth=0;
        for(int i=view.start();i<view.end();){int next=text.offsetByCodePoints(i,1);double nextWidth=measure.applyAsInt(text.substring(view.start(),next));
            if(x<(priorWidth+nextWidth)/2)return previous;previous=next;priorWidth=nextWidth;i=next;}
        return previous;
    }
}
