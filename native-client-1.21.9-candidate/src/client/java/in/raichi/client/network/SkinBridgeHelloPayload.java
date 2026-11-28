package in.raichi.client.network;

import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

import java.nio.charset.StandardCharsets;

/** Bounded capability handshake for servers running RaichiSkinBridge. */
public record SkinBridgeHelloPayload(String json) implements CustomPacketPayload {
    public static final Type<SkinBridgeHelloPayload> TYPE = new Type<>(ResourceLocation.fromNamespaceAndPath("raichi", "skin_hello"));
    public static final StreamCodec<RegistryFriendlyByteBuf, SkinBridgeHelloPayload> CODEC = StreamCodec.of((buf, value) -> {
        byte[] bytes = value.json().getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 1 || bytes.length > 2048) throw new IllegalArgumentException("Skin bridge handshake size");
        buf.writeBytes(bytes);
    }, buf -> {
        int size = buf.readableBytes();
        if (size < 1 || size > 2048) throw new IllegalArgumentException("Skin bridge handshake size");
        byte[] bytes = new byte[size];
        buf.readBytes(bytes);
        return new SkinBridgeHelloPayload(new String(bytes, StandardCharsets.UTF_8));
    });
    @Override public Type<? extends CustomPacketPayload> type() { return TYPE; }
}
