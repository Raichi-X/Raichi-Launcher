package in.raichi.client.network;

import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

import java.nio.charset.StandardCharsets;

/** A bounded skin relay from a server running RaichiSkinBridge to Raichi viewers. */
public record SkinBridgeUpdatePayload(String username, boolean slim, byte[] png) implements CustomPacketPayload {
    public static final int MAX_BYTES = 512 * 1024;
    public static final Type<SkinBridgeUpdatePayload> TYPE = new Type<>(ResourceLocation.fromNamespaceAndPath("raichi", "skin_update"));
    public static final StreamCodec<RegistryFriendlyByteBuf, SkinBridgeUpdatePayload> CODEC = StreamCodec.of((buf, value) -> {
        byte[] name = value.username().getBytes(StandardCharsets.UTF_8);
        byte[] image = value.png();
        if (!value.username().matches("[A-Za-z0-9_]{3,16}") || name.length > 16 || image == null || image.length < 24 || image.length > MAX_BYTES)
            throw new IllegalArgumentException("Skin relay payload is invalid");
        buf.writeByte(1);
        buf.writeVarInt(name.length);
        buf.writeBytes(name);
        buf.writeBoolean(value.slim());
        buf.writeVarInt(image.length);
        buf.writeBytes(image);
    }, buf -> {
        int protocol = buf.readUnsignedByte();
        int nameLength = buf.readVarInt();
        if (protocol != 1 || nameLength < 3 || nameLength > 16 || nameLength > buf.readableBytes())
            throw new IllegalArgumentException("Skin relay name is invalid");
        byte[] name = new byte[nameLength];
        buf.readBytes(name);
        String username = new String(name, StandardCharsets.UTF_8);
        if (!username.matches("[A-Za-z0-9_]{3,16}")) throw new IllegalArgumentException("Skin relay name is invalid");
        boolean slim = buf.readBoolean();
        int imageLength = buf.readVarInt();
        if (imageLength < 24 || imageLength > MAX_BYTES || imageLength != buf.readableBytes())
            throw new IllegalArgumentException("Skin relay image is invalid");
        byte[] image = new byte[imageLength];
        buf.readBytes(image);
        return new SkinBridgeUpdatePayload(username, slim, image);
    });
    @Override public Type<? extends CustomPacketPayload> type() { return TYPE; }
}
