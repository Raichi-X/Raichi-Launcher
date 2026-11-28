package in.raichi.client.compat;

import net.fabricmc.loader.api.FabricLoader;
import java.util.*;

public final class CompatibilityGuardian {
    private String summary = "Not scanned";
    private int loadedMods;
    private int warnings;

    public void scan() {
        try {
            var mods = FabricLoader.getInstance().getAllMods();
            loadedMods = mods.size();
            warnings = 0;
            long raichiCopies = mods.stream().filter(m -> "raichi-client".equals(m.getMetadata().getId())).count();
            if (raichiCopies != 1) warnings++;
            summary = warnings == 0
                ? loadedMods + " mods detected • Raichi loaded once"
                : loadedMods + " mods loaded • " + warnings + " review item(s)";
        } catch (Exception ex) {
            warnings = 1;
            summary = "Compatibility scan unavailable";
        }
    }

    public String summary() { return summary; }
    public int loadedMods() { return loadedMods; }
    public int warnings() { return warnings; }
}
