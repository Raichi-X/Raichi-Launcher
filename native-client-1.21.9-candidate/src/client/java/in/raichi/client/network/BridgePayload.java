package in.raichi.client.network;

import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.ByteBufCodecs;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;

public record BridgePayload(String json) implements CustomPacketPayload {
    public static final ResourceLocation ID = ResourceLocation.fromNamespaceAndPath("raichi", "bridge");
    public static final Type<BridgePayload> TYPE = new Type<>(ID);
    public static final StreamCodec<RegistryFriendlyByteBuf, BridgePayload> CODEC = StreamCodec.composite(
        ByteBufCodecs.STRING_UTF8, BridgePayload::json, BridgePayload::new
    );
    @Override public Type<? extends CustomPacketPayload> type() { return TYPE; }
}
