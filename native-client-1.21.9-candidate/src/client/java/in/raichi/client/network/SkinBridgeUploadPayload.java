package in.raichi.client.network;

import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.client.Minecraft;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;

/** The player's own selected skin, sent only after the server confirms RaichiSkinBridge support. */
public record SkinBridgeUploadPayload(byte[] png, boolean slim) implements CustomPacketPayload {
    public static final int MAX_BYTES = 512 * 1024;
    public static final Type<SkinBridgeUploadPayload> TYPE = new Type<>(ResourceLocation.fromNamespaceAndPath("raichi", "skin_upload"));
    /** Read the launcher-selected global/server skin without requiring a network account. */
    public static SkinBridgeUploadPayload selected(Minecraft mc) {
        if (mc == null || mc.player == null) return null;
        Path folder = mc.gameDirectory.toPath().resolve("config").resolve("raichi-client");
        Path image = folder.resolve("local-skin.png"), metadata = folder.resolve("local-skin.json");
        try {
            if (!Files.isRegularFile(image) || !Files.isRegularFile(metadata) || Files.isSymbolicLink(image) || Files.isSymbolicLink(metadata)) return null;
            JsonObject config = JsonParser.parseString(Files.readString(metadata)).getAsJsonObject();
            if (!config.has("enabled") || !config.get("enabled").getAsBoolean()) return null;
            String target = config.has("target") ? config.get("target").getAsString() : "profile";
            if (target.equals("servers")) {
                Object current = mc.getClass().getMethod("getCurrentServer").invoke(mc);
                if (current == null || !config.has("serverAddresses") || !config.get("serverAddresses").isJsonArray()) return null;
                String address = String.valueOf(current.getClass().getField("ip").get(current)).trim().toLowerCase(java.util.Locale.ROOT);
                if (address.endsWith(":25565")) address = address.substring(0, address.length() - 6);
                boolean match = false;
                for (var item : config.getAsJsonArray("serverAddresses")) {
                    String candidate = item.getAsString().trim().toLowerCase(java.util.Locale.ROOT);
                    if (candidate.endsWith(":25565")) candidate = candidate.substring(0, candidate.length() - 6);
                    if (address.equals(candidate)) { match = true; break; }
                }
                if (!match) return null;
            } else if (!target.equals("global")) return null;
            long size = Files.size(image);
            if (size < 24 || size > MAX_BYTES) return null;
            byte[] png = Files.readAllBytes(image);
            byte[] signature = {(byte)137,80,78,71,13,10,26,10};
            for (int i = 0; i < signature.length; i++) if (png[i] != signature[i]) return null;
            ByteBuffer header = ByteBuffer.wrap(png).order(ByteOrder.BIG_ENDIAN);
            if (header.getInt(16) != 64 || header.getInt(20) != 64) return null;
            boolean slim = config.has("model") && config.get("model").getAsString().equalsIgnoreCase("slim");
            return new SkinBridgeUploadPayload(png, slim);
        } catch (Exception ignored) { return null; }
    }
    public static final StreamCodec<RegistryFriendlyByteBuf, SkinBridgeUploadPayload> CODEC = StreamCodec.of((buf, value) -> {
        byte[] png = value.png();
        if (png == null || png.length < 24 || png.length > MAX_BYTES) throw new IllegalArgumentException("Skin image size");
        buf.writeByte(1);
        buf.writeBoolean(value.slim());
        buf.writeVarInt(png.length);
        buf.writeBytes(png);
    }, buf -> {
        int protocol = buf.readUnsignedByte();
        boolean slim = buf.readBoolean();
        int size = buf.readVarInt();
        if (protocol != 1 || size < 24 || size > MAX_BYTES || size != buf.readableBytes()) throw new IllegalArgumentException("Skin upload payload is invalid");
        byte[] png = new byte[size];
        buf.readBytes(png);
        return new SkinBridgeUploadPayload(png, slim);
    });
    @Override public Type<? extends CustomPacketPayload> type() { return TYPE; }
}
