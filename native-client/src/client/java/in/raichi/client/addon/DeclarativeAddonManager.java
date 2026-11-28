package in.raichi.client.addon;

import com.google.gson.*;
import net.fabricmc.loader.api.FabricLoader;
import java.nio.file.*;
import java.util.*;

/**
 * Step 3 addon boundary. This manager loads metadata only; it never ClassLoads addon
 * JARs and never exposes Minecraft session/account secrets.
 */
public final class DeclarativeAddonManager {
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Set<String> ALLOWED = Set.of(
        "hud.read", "hud.write", "profile.read", "server.read", "notifications",
        "clipboard.write", "screenshots.read", "filesystem.profile", "network.http", "microphone"
    );
    private static final List<String> FORBIDDEN_PREFIXES = List.of(
        "credential", "auth", "oauth", "token", "session.token", "microsoft.token",
        "account.secret", "launcher.secret", "process.execute", "shell.execute"
    );

    private final List<AddonManifest> loaded = new ArrayList<>();
    private final List<String> rejected = new ArrayList<>();

    public void reload() {
        loaded.clear();
        rejected.clear();
        Path dir = FabricLoader.getInstance().getConfigDir().resolve("raichi").resolve("addons");
        try {
            Files.createDirectories(dir);
            try (var stream = Files.list(dir)) {
                stream.filter(x -> x.getFileName().toString().endsWith(".json")).sorted().forEach(this::loadOne);
            }
        } catch (Exception ex) {
            rejected.add("Addon directory: " + ex.getClass().getSimpleName());
        }
    }

    private void loadOne(Path path) {
        try {
            AddonManifest manifest = GSON.fromJson(Files.readString(path), AddonManifest.class);
            String error = validate(manifest);
            if (error != null) rejected.add(path.getFileName() + ": " + error);
            else loaded.add(manifest);
        } catch (Exception ex) {
            rejected.add(path.getFileName() + ": invalid JSON");
        }
    }

    private static String validate(AddonManifest manifest) {
        if (manifest == null) return "empty manifest";
        if (manifest.schema != 1) return "unsupported schema";
        if (manifest.id == null || !manifest.id.matches("[a-z0-9._-]+")) return "invalid id";
        if (!"declarative".equalsIgnoreCase(manifest.type)) return "executable addons are disabled";
        if (manifest.permissions == null) manifest.permissions = new ArrayList<>();
        for (String permission : manifest.permissions) {
            String p = permission == null ? "" : permission.toLowerCase(Locale.ROOT);
            for (String prefix : FORBIDDEN_PREFIXES) if (p.equals(prefix) || p.startsWith(prefix + ".")) return "forbidden permission " + permission;
            if (!ALLOWED.contains(p)) return "unknown permission " + permission;
        }
        return null;
    }

    public int loadedCount() { return loaded.size(); }
    public int rejectedCount() { return rejected.size(); }
    public List<AddonManifest> loaded() { return List.copyOf(loaded); }
    public List<String> rejected() { return List.copyOf(rejected); }
}
