package in.raichi.client.ui;

import java.util.ArrayList;

/** Bounded, identity-based page history; revisiting Back/Forward never duplicates a page. */
public final class StudioNavigationHistory<T> {
    private final ArrayList<T> pages=new ArrayList<>();
    private final int limit;
    private int index=-1;
    public StudioNavigationHistory(int limit){this.limit=Math.max(2,limit);}
    public void clear(){pages.clear();index=-1;}
    public void visit(T page){
        if(page==null)return;
        for(int i=0;i<pages.size();i++)if(pages.get(i)==page){index=i;return;}
        while(pages.size()>index+1)pages.removeLast();
        pages.add(page);index=pages.size()-1;
        if(pages.size()>limit){pages.removeFirst();index--;}
    }
    public T back(){return index>0?pages.get(--index):null;}
    public T forward(){return index>=0&&index+1<pages.size()?pages.get(++index):null;}
    public T current(){return index<0?null:pages.get(index);}
    public int size(){return pages.size();}
}
