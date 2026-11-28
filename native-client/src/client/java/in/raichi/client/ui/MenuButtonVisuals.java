package in.raichi.client.ui;

/** Shared menu hierarchy. Uses translation keys, so appearance survives language changes. */
public final class MenuButtonVisuals {
    public enum Kind { PRIMARY, SECONDARY, QUIET, EXIT }
    private MenuButtonVisuals() { }

    public static Kind kind(String key) {
        return switch (key == null ? "" : key) {
            case "menu.singleplayer", "menu.returnToGame", "gui.done", "selectWorld.select" -> Kind.PRIMARY;
            case "menu.multiplayer", "menu.online", "menu.options", "options.title",
                "modmenu.title", "modmenu.menuTitle", "modmenu.mods", "menu.mods" -> Kind.SECONDARY;
            case "menu.quit", "menu.returnToMenu", "menu.disconnect" -> Kind.EXIT;
            default -> Kind.QUIET;
        };
    }

    public static int surface(Kind kind, boolean enabled, double hover) {
        if(in.raichi.client.RaichiClient.presentationEnabled("native_theme")){var c=in.raichi.client.RaichiClient.CONFIG;int shade=c.nativeMenuShadeArgb|0xFF000000,accent=c.nativeMenuAccentArgb|0xFF000000;return enabled?StudioTheme.blend(shade,accent,(kind==Kind.PRIMARY?.25:.04)+hover*.15):StudioTheme.blend(shade,0xFF000000,.25);}
        if (in.raichi.client.RaichiClient.CONFIG.highContrast) {
            if (!enabled) return 0xFF25252B;
            return switch (kind) {
                case PRIMARY -> blend(0xFF4D2B91, 0xFF6840B8, hover);
                case EXIT -> blend(0xFF42191F, 0xFF66252F, hover);
                case SECONDARY, QUIET -> blend(0xFF111115, 0xFF27272E, hover);
            };
        }
        if (!enabled) return 0x70141C28;
        return switch (kind) {
            case PRIMARY -> blend(0xCF3D2B62, 0xE054387F, hover);
            case SECONDARY -> blend(0x941A1D29, 0xCE292838, hover);
            case EXIT -> blend(0x941A1D29, 0xCE3B2938, hover);
            case QUIET -> blend(0x90161923, 0xCA272735, hover);
        };
    }

    public static int stroke(Kind kind, boolean enabled, double hover) {
        if(in.raichi.client.RaichiClient.presentationEnabled("native_theme")){var c=in.raichi.client.RaichiClient.CONFIG;return StudioTheme.blend(c.nativeMenuShadeArgb|0xFF000000,c.nativeMenuAccentArgb|0xFF000000,enabled?.35+hover*.5:.2);}
        if (in.raichi.client.RaichiClient.CONFIG.highContrast) return enabled ? 0xFFFFFFFF : 0xFFD0D0D8;
        if (!enabled) return 0xFF2A3442;
        return switch (kind) {
            case PRIMARY -> blend(0xAE9982CA, 0xD4C7B9FF, hover);
            case SECONDARY -> blend(0x805B5668, 0xBA9A80C9, hover);
            case EXIT -> blend(0x805B5668, 0xBAC08696, hover);
            case QUIET -> blend(0x70524F61, 0xAA87799D, hover);
        };
    }

    public static int text(Kind kind, boolean enabled) {
        if (in.raichi.client.RaichiClient.CONFIG.highContrast) return enabled ? 0xFFFFFFFF : 0xFFD0D0D8;
        return !enabled ? 0xFF7B8696 : kind == Kind.EXIT ? 0xFFE6CED6 : 0xFFF6F7FC;
    }

    private static int blend(int from, int to, double amount) {
        return StudioTheme.blend(from,to,amount);
    }
}
