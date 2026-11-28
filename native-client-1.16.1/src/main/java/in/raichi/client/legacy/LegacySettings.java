package in.raichi.client.legacy;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Properties;
import net.fabricmc.loader.api.FabricLoader;

final class LegacySettings {
    private static final boolean DEFAULT_FPS = true;
    private static final boolean DEFAULT_COORDINATES = false;
    private final Path file = FabricLoader.getInstance().getConfigDir().resolve("raichi-client-legacy-1161.properties");
    boolean showFps = DEFAULT_FPS;
    boolean showCoordinates = DEFAULT_COORDINATES;

    void load() {
        if (!Files.exists(file)) {
            return;
        }

        Properties properties = new Properties();
        try (InputStream input = Files.newInputStream(file)) {
            properties.load(input);
            showFps = readBoolean(properties, "showFps", DEFAULT_FPS);
            showCoordinates = readBoolean(properties, "showCoordinates", DEFAULT_COORDINATES);
        } catch (IOException | IllegalArgumentException e) {
            System.err.println("Raichi Client could not read settings: " + e.getMessage());
        }
    }

    boolean reset() {
        showFps = DEFAULT_FPS;
        showCoordinates = DEFAULT_COORDINATES;
        return save();
    }

    boolean save() {
        Properties properties = new Properties();
        properties.setProperty("showFps", Boolean.toString(showFps));
        properties.setProperty("showCoordinates", Boolean.toString(showCoordinates));

        Path temporary = null;
        try {
            Files.createDirectories(file.getParent());
            temporary = Files.createTempFile(file.getParent(), "raichi-client-legacy-1161", ".tmp");
            try (OutputStream output = Files.newOutputStream(temporary)) {
                properties.store(output, "Raichi Client HUD settings");
            }
            try {
                Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(temporary, file, StandardCopyOption.REPLACE_EXISTING);
            }
            return true;
        } catch (IOException e) {
            System.err.println("Raichi Client could not save settings: " + e.getMessage());
            return false;
        } finally {
            if (temporary != null) {
                try {
                    Files.deleteIfExists(temporary);
                } catch (IOException e) {
                    System.err.println("Raichi Client could not remove temporary settings: " + e.getMessage());
                }
            }
        }
    }

    private static boolean readBoolean(Properties properties, String key, boolean fallback) {
        String value = properties.getProperty(key);
        if ("true".equalsIgnoreCase(value)) {
            return true;
        }
        return "false".equalsIgnoreCase(value) ? false : fallback;
    }
}
