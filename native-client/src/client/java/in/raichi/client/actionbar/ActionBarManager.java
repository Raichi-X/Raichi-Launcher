package in.raichi.client.actionbar;

import net.minecraft.network.chat.Component;

/** Captures vanilla action-bar messages so the HUD Studio can reposition them. */
public final class ActionBarManager {
    private Component message;
    private long expiresAt;
    private boolean tinted;

    public void capture(Component message, boolean tinted) {
        this.message = message;
        this.tinted = tinted;
        this.expiresAt = System.currentTimeMillis() + 3000L;
    }

    public String text() {
        if (message == null || System.currentTimeMillis() >= expiresAt) return "";
        return message.getString();
    }

    public boolean active() { return !text().isBlank(); }
    public boolean tinted() { return tinted; }
}
