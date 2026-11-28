package in.raichi.client.network;

import in.raichi.client.RaichiClient;
import in.raichi.client.cosmetic.Cosmetics;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayNetworking;
import net.fabricmc.fabric.api.networking.v1.PayloadTypeRegistry;
import net.minecraft.client.Minecraft;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.util.*;

/** Protocol-3 transport. The payload remains data-only and is validated again by SmartClientManager. */
public final class ServerBridgeTransport {
    private String sentForServer = "";
    private long retryAfter;
    private String activeServer = "";
    private String skinHelloNonce = "";
    private boolean skinHelloSent;
    private boolean skinBridgeReady;
    private String lastUploadedSkinRevision = "";
    private long nextSkinProbeAt;
    private long nextSkinUploadAt;

    public void initialize() {
        PayloadTypeRegistry.playC2S().register(HelloPayload.TYPE, HelloPayload.CODEC);
        PayloadTypeRegistry.playS2C().register(BridgePayload.TYPE, BridgePayload.CODEC);
        PayloadTypeRegistry.playC2S().register(SkinBridgeHelloPayload.TYPE, SkinBridgeHelloPayload.CODEC);
        PayloadTypeRegistry.playC2S().register(SkinBridgeUploadPayload.TYPE, SkinBridgeUploadPayload.CODEC);
        PayloadTypeRegistry.playS2C().register(SkinBridgeStatusPayload.TYPE, SkinBridgeStatusPayload.CODEC);
        PayloadTypeRegistry.playS2C().register(SkinBridgeUpdatePayload.TYPE, SkinBridgeUpdatePayload.CODEC);
        ClientPlayNetworking.registerGlobalReceiver(BridgePayload.TYPE, (payload, context) ->
            context.client().execute(() -> RaichiClient.SMART.acceptLiveBridge(payload.json()))
        );
        ClientPlayNetworking.registerGlobalReceiver(SkinBridgeStatusPayload.TYPE, (payload, context) ->
            context.client().execute(() -> acceptSkinStatus(payload.json()))
        );
        ClientPlayNetworking.registerGlobalReceiver(SkinBridgeUpdatePayload.TYPE, (payload, context) ->
            context.client().execute(() -> Cosmetics.acceptServerRelaySkin(
                context.client(), payload.username(), payload.slim(), payload.png()))
        );
    }

    public void tick(String serverKey) {
        if (serverKey == null || serverKey.equals("menu") || serverKey.equals("singleplayer") || serverKey.startsWith("singleplayer:")) {
            resetServerState();
            return;
        }
        if (!serverKey.equals(activeServer)) {
            resetServerState();
            activeServer = serverKey;
        }
        long now = System.currentTimeMillis();
        // Built-in transport is enabled for Raichi SMP. The generic SDK can extend this allow-list later.
        if (serverKey.equals(System.getProperty("raichi.serverBridgeHost", "")) && !serverKey.equals(sentForServer) && now >= retryAfter) {
            try {
                String hello = "{\"protocol\":3,\"client\":\"raichi-client\",\"adapter\":\"" + RaichiClient.PLATFORM.adapterId() + "\"}";
                ClientPlayNetworking.send(new HelloPayload(hello));
                sentForServer = serverKey;
            } catch (Exception ignored) { retryAfter = now + 5000L; }
        }
        // Registered server plugin channels are the capability signal. Ordinary servers
        // receive no packet; the skin PNG is sent only after the Raichi bridge replies.
        if (!skinHelloSent && ClientPlayNetworking.canSend(SkinBridgeHelloPayload.TYPE)) {
            try {
                skinHelloNonce = UUID.randomUUID().toString();
                String hello = "{\"protocol\":1,\"feature\":\"skin-sync\",\"nonce\":\"" + skinHelloNonce + "\"}";
                ClientPlayNetworking.send(new SkinBridgeHelloPayload(hello));
                skinHelloSent = true;
            } catch (Exception ignored) { skinHelloNonce = ""; }
        }
        if (skinBridgeReady && now >= nextSkinProbeAt) {
            nextSkinProbeAt = now + 1000L;
            syncSelectedSkin(now);
        }
    }

    private void resetServerState() {
        sentForServer = "";
        activeServer = "";
        skinHelloNonce = "";
        skinHelloSent = false;
        skinBridgeReady = false;
        lastUploadedSkinRevision = "";
        nextSkinProbeAt = 0L;
        nextSkinUploadAt = 0L;
        Cosmetics.clearServerRelaySkins(Minecraft.getInstance());
    }

    private void syncSelectedSkin(long now) {
        if (now < nextSkinUploadAt || activeServer.isEmpty()
            || !ClientPlayNetworking.canSend(SkinBridgeUploadPayload.TYPE)) return;
        var mc = Minecraft.getInstance();
        String revision = Cosmetics.selectedSkinRevision(mc);
        if (revision.isEmpty() || revision.equals(lastUploadedSkinRevision)) return;
        var selected = SkinBridgeUploadPayload.selected(mc);
        if (selected == null) return;
        try {
            ClientPlayNetworking.send(new SkinBridgeUploadPayload(selected.png(), selected.slim()));
            lastUploadedSkinRevision = revision;
            // Matches the server's default anti-spam window; edits are picked up automatically.
            nextSkinUploadAt = now + 16_000L;
        } catch (RuntimeException ignored) {
            nextSkinUploadAt = now + 3000L;
        }
    }

    private void acceptSkinStatus(String json) {
        if (skinHelloNonce.isEmpty() || activeServer.isEmpty()) return;
        try {
            JsonObject reply = JsonParser.parseString(json).getAsJsonObject();
            if (!reply.has("protocol") || reply.get("protocol").getAsInt() != 1
                || !reply.has("feature") || !reply.get("feature").getAsString().equals("skin-sync")
                || !reply.has("status")) return;
            String status = reply.get("status").getAsString();
            if (reply.has("nonce")) {
                if (!reply.get("nonce").getAsString().equals(skinHelloNonce) || !status.equals("ready")) return;
                skinBridgeReady = true;
                nextSkinProbeAt = 0L;
                syncSelectedSkin(System.currentTimeMillis());
            } else if (status.equals("rate-limited")) {
                nextSkinUploadAt = System.currentTimeMillis() + 16_000L;
            } else if (status.equals("unavailable")) {
                skinBridgeReady = false;
            }
        } catch (RuntimeException ignored) {
            // Servers without the Raichi bridge, malformed replies, and disabled skin
            // targets are treated as unsupported; joining the server remains unaffected.
        }
    }
}
