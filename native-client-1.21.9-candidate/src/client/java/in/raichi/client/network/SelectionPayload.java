package in.raichi.client.network;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;
import java.nio.charset.StandardCharsets;
/** Bounded protocol-1 WorldEdit CUI wire messages, implemented from the public protocol. */
public record SelectionPayload(String message) implements CustomPacketPayload {
    /** WorldEdit CUI protocol 3 includes the current polyhedron selection messages. */
    public static final int CURRENT_PROTOCOL_VERSION=3;
    public static final Type<SelectionPayload> TYPE=new Type<>(ResourceLocation.fromNamespaceAndPath("worldedit","cui"));
    public static final StreamCodec<RegistryFriendlyByteBuf,SelectionPayload> CODEC=StreamCodec.of((buf,value)->{
        byte[] data=value.message().getBytes(StandardCharsets.UTF_8);if(data.length<1||data.length>4096)throw new IllegalArgumentException("CUI message size");buf.writeBytes(data);
    },buf->{int size=buf.readableBytes();if(size<1||size>4096)throw new IllegalArgumentException("CUI message size");byte[] data=new byte[size];buf.readBytes(data);return new SelectionPayload(new String(data,StandardCharsets.UTF_8));});
    @Override public Type<? extends CustomPacketPayload> type(){return TYPE;}
}
