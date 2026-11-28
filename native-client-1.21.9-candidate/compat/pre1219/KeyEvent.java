package in.raichi.client.compat.input;

/** Value object carrying the exact primitive keyboard event of 1.21.6–8. */
public record KeyEvent(int key, int scancode, int modifiers) {}
