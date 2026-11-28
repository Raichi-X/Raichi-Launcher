package in.raichi.client.addon;

import java.util.*;

public final class AddonManifest {
    public int schema = 1;
    public String id = "";
    public String name = "";
    public String version = "1.0.0";
    public String type = "declarative";
    public List<String> permissions = new ArrayList<>();
    public List<String> commands = new ArrayList<>();
    public List<String> serverCapabilities = new ArrayList<>();
}
