package in.raichi.client.training;

/** Owns a temporary camera choice only until the player or another mod changes it. */
public final class AutoPerspectivePolicy {
    private Object context;
    private String original,applied;
    private boolean suppressed;
    public String update(Object nextContext,String current,boolean requested,String target){
        if(context!=nextContext){String restore=release(current);context=nextContext;suppressed=false;return restore;}
        if(applied!=null&&!applied.equals(current)){original=applied=null;suppressed=true;}
        if(!requested){String restore=release(current);suppressed=false;return restore;}
        if(suppressed)return null;
        if(applied==null){original=current;applied=target;return target.equals(current)?null:target;}
        if(!applied.equals(target)){applied=target;return target.equals(current)?null:target;}
        return null;
    }
    private String release(String current){String result=applied!=null&&applied.equals(current)&&original!=null&&!original.equals(current)?original:null;original=applied=null;return result;}
    public boolean ownsCamera(){return applied!=null;}
}
