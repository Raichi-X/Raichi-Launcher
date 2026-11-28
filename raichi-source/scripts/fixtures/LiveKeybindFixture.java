package raichi.verification;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// This mod is compiled into a disposable game folder by the acceptance test.
// Both Minecraft versions use the same intermediary names for these methods.
@Mixin(targets = "net.minecraft.class_442", remap = false)
abstract class LiveKeybindFixture {
    @Unique
    private static boolean raichi$keybindChecked;

    @Inject(method = "method_25426", at = @At("TAIL"), remap = false)
    private void raichi$checkKeybind(CallbackInfo callback) throws Exception {
        if (raichi$keybindChecked) return;
        Class<?> clientClass = Class.forName("net.minecraft.class_310");
        Object client = clientClass.getMethod("method_1551").invoke(null);
        Path gameFolder = ((File) clientClass.getField("field_1697").get(client)).toPath();
        if (!Files.isRegularFile(gameFolder.resolve(".raichi-controls-fixture"), LinkOption.NOFOLLOW_LINKS)) return;
        String replacement = System.getProperty("raichi.test.forward");
        if (replacement == null || !replacement.matches("[a-z]")) return;
        raichi$keybindChecked = true;

        Object options = clientClass.getField("field_1690").get(client);
        Object forward = options.getClass().getField("field_1894").get(options);
        String loaded = (String) forward.getClass().getMethod("method_1428").invoke(forward);
        Class<?> inputUtil = Class.forName("net.minecraft.class_3675");
        Object newKey = inputUtil.getMethod("method_15981", String.class).invoke(null, "key.keyboard." + replacement);
        forward.getClass().getMethod("method_1422", newKey.getClass()).invoke(forward, newKey);
        options.getClass().getMethod("method_1640").invoke(options);
        String saved = (String) forward.getClass().getMethod("method_1428").invoke(forward);
        Files.write(gameFolder.resolve("raichi-controls-result.txt"),
            (loaded + "\n" + saved + "\n").getBytes(StandardCharsets.UTF_8), StandardOpenOption.CREATE_NEW);
        clientClass.getMethod("method_1592").invoke(client);
    }
}
