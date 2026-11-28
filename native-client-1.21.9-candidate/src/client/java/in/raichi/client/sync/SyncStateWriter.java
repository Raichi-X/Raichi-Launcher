package in.raichi.client.sync;

import com.google.gson.*;
import net.fabricmc.loader.api.FabricLoader;
import java.nio.file.*;
import java.time.*;
import java.util.*;

public final class SyncStateWriter {
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Path PATH = FabricLoader.getInstance().getConfigDir().resolve("raichi").resolve("client-platform-state.json");

    public void write(String adapterId, int addonCount, int rejectedAddons, String compatibilitySummary) {
        try {
            Map<String, Object> safe = new LinkedHashMap<>();
            safe.put("schema", 1);
            safe.put("platformProtocol", 3);
            safe.put("generatedUtc", Instant.now().toString());
            safe.put("adapter", adapterId);
            safe.put("addonCount", addonCount);
            safe.put("rejectedAddons", rejectedAddons);
            safe.put("compatibility", compatibilitySummary);
            safe.put("containsCredentials", false);
            AsyncStateWriter.submit(PATH,safe);
        } catch (Exception ignored) { }
    }
}
